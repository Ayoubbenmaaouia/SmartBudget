"""Rule-based extraction from OCR text: amounts (TND), total, date, merchant line.

These rules never call the network: they are the fallback when the LLM is unavailable
and the reference used to *verify* what the LLM answers.
"""

import datetime as dt
import re
import unicodedata
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation

MAX_AMOUNT = Decimal("100000")
MIN_DATE = dt.date(2000, 1, 1)  # a receipt above 100 000 DT is almost surely an OCR error

# "1 250,000" (space thousands) | "1.250,000" / "12,500" / "87.000" / "87".
# A number touching a letter or "/" is a code or a quantity (MF 0012345/A, 250G, X6, 1.5L), not a price.
_AMOUNT_RE = re.compile(
    r"(?<![\w.,/])(\d{1,3}(?:[  ]\d{3})+(?:[.,]\d{1,3})?|\d+(?:[.,]\d+)*)(?![\w/]|[.,]\d)"
)
_CURRENCY_GLUE = re.compile(r"(\d)(DT|TND|D)\b", re.IGNORECASE)
# Lines holding identifiers, never prices
_ID_LINE = re.compile(r"\b(MF|M\.F|MATRICULE|TEL|FAX|RC|RIB|CODE)\b")

# "TOTAL" as OCR really reads it: "TO TAL", "T0TAL", "TOTA1"...
_TOTAL = r"T\s?[O0]\s?T\s?A\s?[L1I]"
# Lines that hold the amount to pay, best first. Accents are stripped before matching.
_TOTAL_KEYWORDS: list[tuple[re.Pattern[str], int]] = [
    (re.compile(r"\bNET\s*A\s*PAYER\b"), 100),
    (re.compile(rf"\b{_TOTAL}\s*(?:[A4]\s*PAYER|TTC)\b"), 90),
    (re.compile(rf"\bMONTANT\s*(?:TTC|{_TOTAL}|A\s*PAYER)\b"), 85),
    (re.compile(r"\bA\s*PAYER\b"), 80),
    (re.compile(rf"\b{_TOTAL}\s*(?:REGLEMENT|PAIEMENT|PAYE)\b"), 60),  # what was paid: usually equals the total
    (re.compile(rf"(?<!SOUS[- ])\b{_TOTAL}\b"), 70),
    (re.compile(r"\bMONTANT\b"), 50),
]
# Lines whose amount is NOT the total (tax, change, discount, paid cash...). Only applied to weak
# keywords: "17 ARTICLES TOTAL A PAYER 48,04" is the total despite the word ARTICLES.
STRONG_KEYWORD = 80
_EXCLUDE_TOTAL = re.compile(r"\b(TVA|RENDU|MONNAIE|REMISE|ESPECES?|CASH|CARTE|CB|TIMBRE|HT|SOUS[- ]?TOTAL|ARTICLES?|QTE)\b")

_DATE_PATTERNS = [
    (re.compile(r"\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})\b"), "dmy"),
    (re.compile(r"\b(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})\b"), "ymd"),
    (re.compile(r"\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2})\b"), "dmy2"),
]

_NOT_MERCHANT = re.compile(
    r"\b(TICKET|BIENVENUE|MERCI|TEL|FAX|MF|M\.F|MATRICULE|FACTURE|CAISSE|CAISSIER|DATE|HEURE|RC|ADRESSE|WWW|HTTP)\b"
)


def strip_accents(text: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c) != "Mn")


def normalize_line(line: str) -> str:
    return strip_accents(line).upper()


def parse_amount(token: str) -> Decimal | None:
    """'1,580' -> 1.580 ; '1 250,000' -> 1250.000 ; '1.250,500' -> 1250.500 ; '87' -> 87.

    In Tunisia prices have 3 decimals (millimes), so a single separator is always the
    decimal separator: '1,580' is 1.580 DT, never 1580 DT.
    """
    s = token.strip().replace(" ", " ")
    if " " in s:  # space = thousands separator
        s = s.replace(" ", "")
    seps = [i for i, c in enumerate(s) if c in ".,"]
    if seps:
        last = seps[-1]
        integer = re.sub(r"[.,]", "", s[:last])
        decimals = s[last + 1 :]
        if not decimals or len(decimals) > 3:
            return None
        s = f"{integer}.{decimals}"
    try:
        value = Decimal(s)
    except InvalidOperation:
        return None
    if value <= 0 or value > MAX_AMOUNT:
        return None
    return value.quantize(Decimal("0.001"))


def find_amounts(line: str, decimals_only: bool = False) -> list[Decimal]:
    """Prices on a line. decimals_only: keep '8,750' but not '87' (receipts print millimes)."""
    if _ID_LINE.search(normalize_line(line)):
        return []
    # Ignore dates and times so "12/11/2026" or "14:32" don't look like prices
    cleaned = re.sub(r"\d{1,4}[/\-]\d{1,2}[/\-]\d{2,4}|\d{1,2}:\d{2}(?::\d{2})?", " ", line)
    cleaned = _CURRENCY_GLUE.sub(r"\1 \2", cleaned)
    cleaned = re.sub(r"(\d)\s*([.,])\s*(\d)", r"\1\2\3", cleaned)  # OCR spacing: "44 . 50" -> "44.50"
    amounts = []
    for match in _AMOUNT_RE.finditer(cleaned):
        token = match.group(1)
        if decimals_only and not re.search(r"[.,]\d{1,3}$", token):
            continue
        value = parse_amount(token)
        if value is not None:
            amounts.append(value)
    return amounts


# Digits OCR confuses, especially on dot-matrix printers ("2" read as "7" in 2025 -> 2075)
_DIGIT_CONFUSIONS = {
    "0": "689", "1": "74", "2": "7", "3": "85", "4": "1", "5": "63", "6": "508", "7": "21", "8": "036", "9": "0",
}
DATE_QUALITY_RANK = {"exacte": 3, "corrigée": 2, "courte": 1}


def _correct_year(year: int, month: int, day: int, today: dt.date) -> dt.date | None:
    """Future year (impossible) -> the most recent plausible year one OCR digit confusion away."""
    digits = str(year)
    candidates = []
    for i, digit in enumerate(digits):
        for replacement in _DIGIT_CONFUSIONS.get(digit, ""):
            try:
                candidate = dt.date(int(digits[:i] + replacement + digits[i + 1 :]), month, day)
            except ValueError:
                continue
            if is_plausible_date(candidate, today):
                candidates.append(candidate)
    return max(candidates, default=None)


def find_date_detail(text: str, today: dt.date | None = None) -> tuple[dt.date | None, str | None]:
    """(date, quality): "exacte" (4-digit year as printed), "corrigée" (impossible year fixed by
    digit confusion), "courte" (2-digit year, often an OCR truncation: "09/07/05" for 09/07/2025)."""
    today = today or dt.date.today()
    found: list[tuple[dt.date, str]] = []
    for pattern, kind in _DATE_PATTERNS:
        for m in pattern.finditer(text):
            a, b, c = (int(x) for x in m.groups())
            if kind == "dmy":
                day, month, year = a, b, c
            elif kind == "ymd":
                year, month, day = a, b, c
            else:
                day, month, year = a, b, 2000 + c
            try:
                value = dt.date(year, month, day)
            except ValueError:
                continue
            if is_plausible_date(value, today):
                found.append((value, "courte" if kind == "dmy2" else "exacte"))
            elif kind != "dmy2" and value > today:
                corrected = _correct_year(year, month, day, today)
                if corrected:
                    found.append((corrected, "corrigée"))
    if not found:
        return None, None
    return max(found, key=lambda f: DATE_QUALITY_RANK[f[1]])  # first one of the best quality


def find_date(text: str, today: dt.date | None = None) -> dt.date | None:
    return find_date_detail(text, today)[0]


def is_plausible_date(value: dt.date, today: dt.date | None = None) -> bool:
    today = today or dt.date.today()
    # Not in the future (+1 day of tolerance for time zones). Old receipts are accepted (with a
    # warning in the pipeline): an OCR misread like 2047 is rejected, a real 2017 receipt is not.
    return MIN_DATE <= value <= today + dt.timedelta(days=1)


def find_merchant_line(lines: list[str]) -> str | None:
    """First line of the header that looks like a shop name."""
    for line in lines[:8]:
        norm = normalize_line(line)
        letters = sum(c.isalpha() for c in norm)
        if letters < 3 or letters < len(norm.replace(" ", "")) * 0.6:
            continue
        if _NOT_MERCHANT.search(norm):
            continue
        return line.strip()
    return None


@dataclass
class RuleResult:
    total: Decimal | None = None
    total_line: str | None = None  # set only when the total was read next to a keyword (TOTAL, NET A PAYER...)
    date: dt.date | None = None
    date_quality: str | None = None  # "exacte" | "corrigée" | "courte", see find_date_detail
    merchant: str | None = None
    all_amounts: list[Decimal] = field(default_factory=list)
    max_item: Decimal | None = None  # biggest price printed above the total
    # A total can't be smaller than one of the items above it: if it is, a digit was lost (1640 -> 160)
    total_consistent: bool = True


def find_total(lines: list[str]) -> tuple[Decimal | None, str | None, int | None]:
    """(total, the line it was read on, its index)."""
    # (priority, has millimes, amount, line index, line)
    best: tuple[int, bool, Decimal, int, str] | None = None
    for i, line in enumerate(lines):
        norm = normalize_line(line)
        excluded = bool(_EXCLUDE_TOTAL.search(norm))
        for pattern, priority in _TOTAL_KEYWORDS:
            if not pattern.search(norm):
                continue
            if excluded and priority < STRONG_KEYWORD:
                break
            source = line
            amounts = find_amounts(line)
            if not amounts and i + 1 < len(lines):  # "TOTAL" on one line, the amount below
                source, amounts = lines[i + 1], find_amounts(lines[i + 1])
            if amounts:
                # A truncated read ("44" instead of "44.50") loses to an amount with decimals
                has_decimals = bool(find_amounts(source, decimals_only=True))
                candidate = (priority, has_decimals, amounts[-1], i, line.strip())
                # Higher priority wins; then decimals; then the largest amount (a grand total is
                # >= its section subtotals: "Total Alimentaire", "Total Non Alimentaire"...);
                # then the lowest line (totals are at the bottom)
                if best is None or candidate[:4] > best[:4]:
                    best = candidate
            break
    if best:
        return best[2], best[4], best[3]
    return None, None, None


def extract(text: str, today: dt.date | None = None) -> RuleResult:
    lines = [line for line in text.splitlines() if line.strip()]
    total, total_line, total_index = find_total(lines)
    # Prices with millimes only: the reference set for the fallback and for checking the LLM
    all_amounts = [a for line in lines for a in find_amounts(line, decimals_only=True)]
    if total is None and all_amounts:
        # No "TOTAL" keyword readable: the biggest amount is usually the total
        total, total_line = max(all_amounts), None
    # Items = prices above the keyword total, on lines that are not tax / discount / payment lines
    items = [
        a
        for line in lines[: total_index or 0]
        if not _EXCLUDE_TOTAL.search(normalize_line(line))
        for a in find_amounts(line, decimals_only=True)
    ]
    max_item = max(items, default=None)
    date, date_quality = find_date_detail(text, today)
    return RuleResult(
        max_item=max_item,
        total_consistent=total is None or max_item is None or total >= max_item,
        total=total,
        total_line=total_line,
        date=date,
        date_quality=date_quality,
        merchant=find_merchant_line(lines),
        all_amounts=all_amounts,
    )
