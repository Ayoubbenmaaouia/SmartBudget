"""US11: receipt scan (photo -> draft expense) and US6: category suggestion for a free text."""

import datetime as dt
import json
import logging
from dataclasses import asdict
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, UploadFile, status
from sqlalchemy import select

from app.api.deps import CurrentUser, DbSession
from app.core.config import settings
from app.models.category import Category
from app.models.transaction import Transaction
from app.schemas.scan import ScanDraft, ScanMatch, ScanResult, SuggestIn, SuggestOut
from app.services.receipt import ocr, pipeline
from app.services.receipt.retrieval import Retriever

router = APIRouter(prefix="/transactions", tags=["scan"])
log = logging.getLogger(__name__)

HISTORY_SIZE = 500


def _expense_categories(db: DbSession) -> dict[str, Category]:
    categories = {c.name: c for c in db.scalars(select(Category).where(Category.type == "expense").order_by(Category.id))}
    if not categories:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Aucune catégorie de dépense configurée.")
    return categories


def _history(db: DbSession, user_id: int) -> list[tuple[str, str]]:
    """The user's recent expenses (description, category name): the personal part of the RAG."""
    rows = db.execute(
        select(Transaction.description, Category.name)
        .join(Category, Transaction.category_id == Category.id)
        .where(Transaction.user_id == user_id, Transaction.type == "expense", Transaction.description.notin_(["", pipeline.DEFAULT_DESCRIPTION]))
        .order_by(Transaction.date.desc(), Transaction.id.desc())
        .limit(HISTORY_SIZE)
    ).all()
    return [(description, name) for description, name in rows]


def _save_debug(data: bytes, result: ocr.OcrResult, draft: pipeline.Draft) -> None:
    """Dev only (SCAN_DEBUG_DIR): keep what the server saw, to debug a wrong scan."""
    try:
        folder = Path(settings.scan_debug_dir) / dt.datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "photo.jpg").write_bytes(data)
        for i, reading in enumerate(result.variants, 1):
            (folder / f"reading-{i}-conf{reading.confidence:.0f}.txt").write_text(reading.text, encoding="utf-8")
        summary = asdict(draft) | {"llm_answer": draft.llm_answer}
        (folder / "result.json").write_text(json.dumps(summary, default=str, ensure_ascii=False, indent=2), encoding="utf-8")
    except OSError as exc:
        log.warning("Could not save scan debug files: %s", exc)


@router.post("/scan", response_model=ScanResult)
def scan_receipt(user: CurrentUser, db: DbSession, file: UploadFile = File(...)) -> ScanResult:
    """Reads a receipt photo and returns a *draft* expense to confirm (nothing is saved)."""
    if file.content_type and not file.content_type.startswith("image/"):
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Envoyez une photo JPEG ou PNG.")
    max_bytes = settings.scan_max_upload_mb * 1024 * 1024
    data = file.file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, f"Photo trop lourde (max {settings.scan_max_upload_mb} Mo).")

    try:
        result = ocr.read_receipt(data)
    except ocr.InvalidImage as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc))
    if not result.text.strip():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Aucun texte lisible : reprenez la photo bien à plat et éclairée.")

    categories = _expense_categories(db)
    draft = pipeline.analyze(
        result.text,
        {name: c.id for name, c in categories.items()},
        history=_history(db, user.id),
        ocr_confidence=result.confidence,
        alternatives=[v.text for v in result.variants[1:]],
        image_width=result.image_width,
    )
    if settings.scan_debug_dir:
        _save_debug(data, result, draft)
    return ScanResult(
        draft=ScanDraft(amount=draft.amount, category_id=draft.category_id, date=draft.date, description=draft.description),
        category=categories[draft.category_name],
        sources=draft.sources,
        confidence=draft.confidence,
        ocr_confidence=result.confidence,
        llm_used=draft.llm_used,
        warnings=draft.warnings,
        matches=[ScanMatch(**{**asdict(m), "score": min(m.score, 1.0)}) for m in draft.matches],
        raw_text=result.text,
    )


@router.post("/suggest-category", response_model=SuggestOut)
def suggest_category(data: SuggestIn, user: CurrentUser, db: DbSession) -> SuggestOut:
    """Category for a description typed by hand (US6). Local retrieval only: fast enough to call while typing."""
    categories = _expense_categories(db)
    match = Retriever(_history(db, user.id), keywords=True).suggest(data.description)
    if match is None or match.category not in categories:
        return SuggestOut(category=None, source=None, score=None, matched=None)
    return SuggestOut(category=categories[match.category], source=match.source, score=min(match.score, 1.0), matched=match.label)
