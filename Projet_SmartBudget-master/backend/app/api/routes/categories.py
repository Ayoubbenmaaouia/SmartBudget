from fastapi import APIRouter
from sqlalchemy import select

from app.api.deps import CurrentUser, DbSession
from app.models.category import Category
from app.schemas.transaction import CategoryOut, TransactionType

router = APIRouter(prefix="/categories", tags=["categories"])


@router.get("", response_model=list[CategoryOut])
def list_categories(_: CurrentUser, db: DbSession, type: TransactionType | None = None) -> list[Category]:
    query = select(Category).order_by(Category.type, Category.id)
    if type:
        query = query.where(Category.type == type)
    return list(db.scalars(query))
