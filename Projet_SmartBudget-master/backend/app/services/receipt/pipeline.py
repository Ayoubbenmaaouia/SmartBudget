"""Receipt -> draft expense. Combines the rules, the retrieval (RAG) and the LLM, and verifies them.

The OCR reads the photo several ways (ocr.py); each reading goes through the rules and the
retrieval, all of them go to the LLM, and the fields are decided by vote.

    OCR texts ┬─> rules (parser.py) ─────────────────────────────┐
              ├─> retrieval (retrieval.py) ─┬────────────────────┤
              │                             └─> LLM (llm.py) ────┤
              └──────────────────────────────────────────────────┴─> verification -> draft

Decision rules (each field records which source won, shown to the user and in the report):
- amount: the total read next to a keyword (TOTAL, NET A PAYER) by the most readings wins; on a
  tie, the LLM's total breaks it. The LLM alone decides only if no reading found a keyword, and
  only with an amount printed on the receipt (it once read "1,580" as 1580 DT).
- date: the date most readings agree on, else the LLM one if plausible, else today.
- category: the best strong match (the user's history has a small boost, so a correction of
  the same shop wins: learning from corrections), then the LLM, then a weaker match, then "Autre".
"""

import datetime as dt
from collections import Counter
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from decimal import Decimal

from app.services.receipt import llm as llm_module
from app.services.receipt.parser import DATE_QUALITY_RANK, extract, is_plausible_date, parse_amount
from app.services.receipt.retrieval import Match, Retriever

STRONG_HISTORY = 0.6
STRONG_DICTIONARY = 0.75
WEAK_MATCH = 0.45
FALLBACK_CATEGORY = "Autre"
DEFAULT_DESCRIPTION = "Ticket de caisse"  # never learned from (see routes/scan.py)

# All readings go to the LLM: the best one may miss the header (shop name) that another one has.
LLM_READINGS = 4
MIN_IMAGE_WIDTH = 1000  # below this, characters are too small for Tesseract (~10 px instead of 20-30)

LlmFn = Callable[[list[str], list[str], list[Match]], dict | None]


@dataclass
class Draft:
    amount: Decimal | None
    date: dt.date
    category_id: int
    category_name: str
    description: str
    sources: dict[str, str]
    matches: list[Match]
    llm_used: bool
    confidence: float
    warnings: list[str] = field(default_factory=list)
    llm_answer: dict = field(default_factory=dict)  # raw, for debugging


def _llm_amount(answer: dict, printed: list[Decimal]) -> Decimal | None:
    raw = answer.get("total")
    if raw is None:
        return None
    value = parse_amount(str(raw))
    return value if value is not None and value in printed else None


def _llm_date(answer: dict, today: dt.date) -> dt.date | None:
    try:
        value = dt.date.fromisoformat(str(answer.get("date")))
    except ValueError:
        return None
    return value if is_plausible_date(value, today) else None


def _vote(values: list, preferred=None):
    """Most frequent value; on a tie, `preferred` if it is among the leaders, else the first seen
    (readings are ordered by OCR confidence)."""
    if not values:
        return None
    counts = Counter(values)
    top = max(counts.values())
    leaders = [v for v in values if counts[v] == top]
    return preferred if preferred in leaders else leaders[0]


def _search_all(retriever: Retriever, readings: list[list[str]]) -> list[Match]:
    """Retrieval on every reading; a shop name may be readable in only one of them."""
    best: dict[tuple[str, str, str], Match] = {}
    for lines in readings:
        for m in retriever.search(lines):
            key = (m.label, m.category, m.source)
            if key not in best or m.score > best[key].score:
                best[key] = m
    return sorted(best.values(), key=lambda m: m.score, reverse=True)


def analyze(
    ocr_text: str,
    categories: dict[str, int],
    history: list[tuple[str, str]] | None = None,
    ocr_confidence: float = 100.0,
    llm_fn: LlmFn | None = llm_module.analyze_receipt,
    today: dt.date | None = None,
    alternatives: Sequence[str] = (),
    image_width: int | None = None,
) -> Draft:
    """ocr_text: the most confident reading; alternatives: the other readings of the same photo.
    categories: expense category name -> id. history: (description, category name)."""
    today = today or dt.date.today()
    texts = list(dict.fromkeys(t for t in [ocr_text, *alternatives] if t.strip()))  # dedupe, keep order
    readings = [[line for line in t.splitlines() if line.strip()] for t in texts]
    all_rules = [extract(t, today) for t in texts]
    rules = all_rules[0] if all_rules else extract("", today)
    printed = {a for r in all_rules for a in r.all_amounts} | {r.total for r in all_rules if r.total_line}
    matches = _search_all(Retriever(history), readings)
    answer = (llm_fn(texts[:LLM_READINGS], list(categories), matches) if llm_fn and texts else None) or {}
    sources: dict[str, str] = {}
    warnings: list[str] = []

    # Amount: vote among the totals read next to a keyword; the LLM breaks ties.
    llm_amount = _llm_amount(answer, list(printed))
    # Readings whose total is >= every item above it are trusted first (a lost digit gives 160 for 1640)
    with_keyword = [r for r in all_rules if r.total_line is not None]
    consistent = [r for r in with_keyword if r.total_consistent]
    keyword_totals = [r.total for r in (consistent or with_keyword)]
    total_inconsistent = bool(with_keyword) and not consistent
    if keyword_totals:
        amount = _vote(keyword_totals, preferred=llm_amount)
        sources["amount"] = "ia+vérifié" if llm_amount == amount else "règles"
    elif llm_amount is not None:
        amount, sources["amount"] = llm_amount, "ia"
    elif rules.total is not None:
        amount, sources["amount"] = rules.total, "règles"
    else:
        amount, sources["amount"] = None, "aucune"
        warnings.append("Montant non détecté : saisissez-le.")
    if total_inconsistent:
        biggest = max(r.max_item for r in with_keyword if r.max_item is not None)
        warnings.append(
            f"Le total lu ({amount:.2f}) est inférieur à un article ({biggest:.2f}) : "
            "un chiffre a probablement été mal lu, vérifiez le total."
        )
    if answer.get("total") is not None and amount is not None and llm_amount != amount:
        warnings.append("L'IA propose un autre montant que celui lu sur le ticket : vérifiez le total.")

    # Date: vote among the readings of the best quality only (a full printed year beats a
    # corrected one, which beats a 2-digit year: "09/07/05" is often a truncated 09/07/2025)
    dated = [r for r in all_rules if r.date]
    best_quality = max((DATE_QUALITY_RANK[r.date_quality] for r in dated), default=0)
    date = _vote([r.date for r in dated if DATE_QUALITY_RANK[r.date_quality] == best_quality])
    sources["date"] = "ticket"
    if date is not None and best_quality == DATE_QUALITY_RANK["corrigée"]:
        warnings.append(f"Année corrigée (erreur de lecture probable) : {date:%d/%m/%Y}, vérifiez la date.")
    if date is None:
        date = _llm_date(answer, today)
        sources["date"] = "ia"
    if date is None:
        date, sources["date"] = today, "aujourd'hui"
        warnings.append("Date non lue : la date du jour est proposée.")
    elif date < today - dt.timedelta(days=365) and best_quality != DATE_QUALITY_RANK["corrigée"]:
        warnings.append(f"Ticket daté du {date:%d/%m/%Y} : vérifiez la date.")

    # Category
    # Matches are sorted by score and history has a small boost: a correction of the same shop
    # wins, while a generic past item ("Café") never beats the shop name read in the header.
    known = [m for m in matches if m.category in categories]
    strong = next(
        (m for m in known if m.score >= (STRONG_HISTORY if m.source == "historique" else STRONG_DICTIONARY)), None
    )
    llm_category = answer.get("category") if answer.get("category") in categories else None
    weak_hit = next((m for m in known if m.score >= WEAK_MATCH), None)
    chosen: Match | None = None
    if strong:
        chosen, category, sources["category"] = strong, strong.category, strong.source
    elif llm_category:
        category, sources["category"] = llm_category, "ia"
    elif weak_hit:
        chosen, category, sources["category"] = weak_hit, weak_hit.category, weak_hit.source
    else:
        category, sources["category"] = FALLBACK_CATEGORY, "défaut"
    if category not in categories:  # "Autre" was renamed / deleted by the admin
        category = next(iter(categories))

    # Description (merchant name): what the history will learn from once saved
    merchant = chosen.label if chosen else None
    if merchant is None and isinstance(answer.get("merchant"), str) and answer["merchant"].strip():
        merchant = answer["merchant"].strip()
    merchant = merchant or rules.merchant or DEFAULT_DESCRIPTION
    sources["description"] = "correspondance" if chosen else ("ia" if answer.get("merchant") else "règles")

    # Overall confidence: what the user should double-check
    score = ocr_confidence / 100 * 0.4
    score += 0.3 if sources["amount"] in ("ia+vérifié", "règles") and keyword_totals else (0.15 if amount else 0)
    score += 0.15 if sources["date"] == "ticket" else 0
    score += 0.15 if sources["category"] in ("historique", "dictionnaire") else (0.1 if sources["category"] == "ia" else 0)
    if total_inconsistent:
        score -= 0.3
    if image_width is not None and image_width < MIN_IMAGE_WIDTH:
        score -= 0.15
        warnings.append(
            f"Photo de faible résolution ({image_width} px de large) : prenez la photo avec l'appareil "
            "photo pour une lecture fiable."
        )
    elif ocr_confidence < 50:
        warnings.append("Photo peu lisible : vérifiez bien les champs.")

    return Draft(
        amount=amount,
        date=date,
        category_id=categories[category],
        category_name=category,
        description=merchant[:255],
        sources=sources,
        matches=matches[:3],
        llm_used=bool(answer),
        confidence=round(min(max(score, 0.0), 1.0), 2),
        warnings=warnings,
        llm_answer=answer,
    )
