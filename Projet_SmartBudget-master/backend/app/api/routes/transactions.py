from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Response, status
from sqlalchemy import Select, func, select

from app.api.deps import CurrentUser, DbSession, MonthParam, current_month, month_range
from app.models.category import Category
from app.models.transaction import Transaction
from app.schemas.transaction import (
    MonthSummary,
    TransactionCreate,
    TransactionOut,
    TransactionType,
    TransactionUpdate,
)

router = APIRouter(prefix="/transactions", tags=["transactions"])

def _filter_month(query: Select, month: str | None) -> Select:
    if month:
        start, end = month_range(month)
        query = query.where(Transaction.date >= start, Transaction.date < end)
    return query


def _get_owned(db: DbSession, user_id: int, transaction_id: int) -> Transaction:
    tx = db.get(Transaction, transaction_id)
    # 404 (not 403) so we don't reveal other users' ids
    if tx is None or tx.user_id != user_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Transaction introuvable.")
    return tx


def _check_category(db: DbSession, category_id: int, tx_type: str) -> None:
    category = db.get(Category, category_id)
    if category is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Catégorie inconnue.")
    if category.type != tx_type:
        label = "revenu" if tx_type == "income" else "dépense"
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"Cette catégorie ne correspond pas à un(e) {label}.")


@router.get("", response_model=list[TransactionOut])
def list_transactions(
    user: CurrentUser,
    db: DbSession,
    month: MonthParam = None,
    type: TransactionType | None = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 200,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[Transaction]:
    query = select(Transaction).where(Transaction.user_id == user.id)
    query = _filter_month(query, month)
    if type:
        query = query.where(Transaction.type == type)
    query = query.order_by(Transaction.date.desc(), Transaction.id.desc()).limit(limit).offset(offset)
    return list(db.scalars(query))


@router.get("/summary", response_model=MonthSummary)
def month_summary(user: CurrentUser, db: DbSession, month: MonthParam = None) -> MonthSummary:
    month = month or current_month()
    query = select(Transaction.type, func.coalesce(func.sum(Transaction.amount), 0)).where(
        Transaction.user_id == user.id
    )
    totals = dict(db.execute(_filter_month(query, month).group_by(Transaction.type)).all())
    income = Decimal(totals.get("income", 0))
    expense = Decimal(totals.get("expense", 0))
    return MonthSummary(month=month, income=income, expense=expense, balance=income - expense)


@router.post("", response_model=TransactionOut, status_code=status.HTTP_201_CREATED)
def create_transaction(data: TransactionCreate, user: CurrentUser, db: DbSession) -> Transaction:
    _check_category(db, data.category_id, data.type)
    tx = Transaction(user_id=user.id, **data.model_dump())
    db.add(tx)
    db.commit()
    db.refresh(tx)
    return tx


@router.get("/{transaction_id}", response_model=TransactionOut)
def get_transaction(transaction_id: int, user: CurrentUser, db: DbSession) -> Transaction:
    return _get_owned(db, user.id, transaction_id)


@router.patch("/{transaction_id}", response_model=TransactionOut)
def update_transaction(transaction_id: int, data: TransactionUpdate, user: CurrentUser, db: DbSession) -> Transaction:
    tx = _get_owned(db, user.id, transaction_id)
    changes = data.model_dump(exclude_unset=True, exclude_none=True)
    if "type" in changes or "category_id" in changes:
        _check_category(db, changes.get("category_id", tx.category_id), changes.get("type", tx.type))
    for field, value in changes.items():
        setattr(tx, field, value)
    db.commit()
    db.refresh(tx)
    return tx


@router.delete("/{transaction_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transaction(transaction_id: int, user: CurrentUser, db: DbSession) -> Response:
    tx = _get_owned(db, user.id, transaction_id)
    db.delete(tx)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
