import datetime as dt

from pydantic import BaseModel, Field

from app.schemas.transaction import CategoryOut, Money, TransactionType


class ScanMatch(BaseModel):
    label: str
    category: str
    source: str  # "dictionnaire" | "historique"
    score: float
    matched_line: str


class ScanDraft(BaseModel):
    """Same fields as TransactionCreate, so the app can pre-fill its form; nothing is saved yet."""

    type: TransactionType = "expense"
    amount: Money | None
    category_id: int
    date: dt.date
    description: str


class ScanResult(BaseModel):
    draft: ScanDraft
    category: CategoryOut
    sources: dict[str, str]  # field -> "ia+vérifié" | "ia" | "règles" | "ticket" | "historique" | ...
    confidence: float  # 0..1, overall
    ocr_confidence: float  # 0..100
    llm_used: bool
    warnings: list[str]
    matches: list[ScanMatch]
    raw_text: str


class SuggestIn(BaseModel):
    description: str = Field(min_length=2, max_length=255)


class SuggestOut(BaseModel):
    category: CategoryOut | None
    source: str | None
    score: float | None
    matched: str | None
