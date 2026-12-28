"""Retrieval step of the RAG: find which known merchants / past transactions the receipt looks like.

Two sources of knowledge are indexed together:
- "dictionnaire": the Tunisian merchants of `merchants.py`;
- "historique": the user's own past expenses (description -> category the user chose).
  When the user corrects a scanned category and saves it, the transaction joins the history,
  so the next receipt from the same shop gets the corrected category: the app learns from
  its corrections without any retraining.

TF-IDF on character n-grams (scikit-learn) is robust to OCR typos ("CARREF0UR", "MONOPR1X").
"""

import re
from dataclasses import dataclass

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.services.receipt.merchants import KEYWORDS, MERCHANTS
from app.services.receipt.parser import find_amounts, strip_accents

HISTORY_BOOST = 1.1  # the user's own choices beat the generic dictionary
BODY_LINE_PENALTY = 0.7  # shop names are in the header: an item line ("CAFE 250G") alone is never a strong match
HEADER_LINES = 6  # at most; the header also ends at the first line with a price

# Receipt vocabulary, present on every ticket: removed before matching
# (otherwise "TOTAL TTC" would look like the TotalEnergies station).
RECEIPT_STOPWORDS = {
    "total", "ttc", "ht", "tva", "net", "a", "payer", "montant", "sous", "especes", "espece", "rendu",
    "monnaie", "remise", "carte", "cb", "ticket", "caisse", "caissier", "merci", "visite", "bienvenue",
    "tel", "fax", "mf", "date", "heure", "qte", "prix", "dt", "tnd", "x",
}


@dataclass(frozen=True)
class Document:
    text: str  # what is matched (alias or past description)
    label: str  # what is shown / used as description
    category: str  # category name
    source: str  # "dictionnaire" | "historique"


@dataclass(frozen=True)
class Match:
    label: str
    category: str
    source: str
    score: float  # 0..1 (may slightly exceed 1 for boosted history)
    matched_line: str


def _clean(text: str) -> str:
    return " ".join(strip_accents(text).lower().replace("&", " & ").split())


def _clean_line(line: str) -> str:
    """OCR line -> words worth matching (no receipt vocabulary, no pure numbers)."""
    words = re.sub(r"[-_/|:;'\"`]", " ", _clean(line)).split()
    return " ".join(w for w in words if w not in RECEIPT_STOPWORDS and any(c.isalpha() for c in w))


class Retriever:
    def __init__(self, history: list[tuple[str, str]] | None = None, keywords: bool = False):
        """history: (description, category name) of the user's past expenses.
        keywords: also index everyday words (KEYWORDS): for a typed description, not a receipt."""
        entries = MERCHANTS + (KEYWORDS if keywords else [])
        docs = [Document(_clean(alias), name, category, "dictionnaire") for name, aliases, category in entries for alias in aliases]
        seen: set[tuple[str, str]] = set()
        for description, category in history or []:
            key = (_clean(description), category)
            if len(key[0]) >= 3 and key not in seen:
                seen.add(key)
                docs.append(Document(key[0], description.strip(), category, "historique"))
        self.docs = docs
        self.vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True)
        self.matrix = self.vectorizer.fit_transform([d.text for d in docs])

    def search(self, lines: list[str], k: int = 5, min_score: float = 0.3) -> list[Match]:
        """Best documents for a receipt, comparing each OCR line to each document."""
        queries = [(i, line, _clean_line(line)) for i, line in enumerate(lines)]
        queries = [q for q in queries if len(q[2]) >= 2]
        if not queries:
            return []
        sims = cosine_similarity(self.vectorizer.transform([q[2] for q in queries]), self.matrix)
        first_price = next((i for i, line in enumerate(lines) if find_amounts(line, decimals_only=True)), len(lines))
        header_end = min(HEADER_LINES, first_price)

        best: dict[tuple[str, str, str], Match] = {}
        for row, (index, line, _) in enumerate(queries):
            position = 1.0 if index < header_end or len(lines) == 1 else BODY_LINE_PENALTY
            for col in sims[row].nonzero()[0]:
                doc = self.docs[col]
                score = float(sims[row, col]) * position * (HISTORY_BOOST if doc.source == "historique" else 1.0)
                key = (doc.label, doc.category, doc.source)
                if score >= min_score and (key not in best or score > best[key].score):
                    best[key] = Match(doc.label, doc.category, doc.source, round(score, 3), line.strip())
        return sorted(best.values(), key=lambda m: m.score, reverse=True)[:k]

    def suggest(self, text: str) -> Match | None:
        """Category for a single free text (manual entry, voice). Used by US6."""
        matches = self.search([text], k=1, min_score=0.35)
        return matches[0] if matches else None
