import datetime as dt
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import func, select

from app.api.deps import CurrentUser, DbSession, MonthParam, current_month, month_range
from app.models.category import Category
from app.models.transaction import Transaction
from app.schemas.stats import (
    Anomalies,
    CategoryBreakdown,
    CategorySpikeOut,
    CategoryTotal,
    MonthlyTrend,
    MonthTotals,
    UnusualExpenseOut,
)
from app.services import anomalies
from app.schemas.transaction import CategoryOut, TransactionOut, TransactionType

router = APIRouter(prefix="/stats", tags=["stats"])


def _shift_month(month: str, delta: int) -> str:
    year, mon = map(int, month.split("-"))
    index = year * 12 + (mon - 1) + delta
    return f"{index // 12:04d}-{index % 12 + 1:02d}"


@router.get("/by-category", response_model=CategoryBreakdown)
def by_category(
    user: CurrentUser, db: DbSession, month: MonthParam = None, type: TransactionType = "expense"
) -> CategoryBreakdown:
    """Where the money goes: totals per category for a month, biggest first."""
    month = month or current_month()
    start, end = month_range(month)
    total_col = func.sum(Transaction.amount).label("total")
    rows = db.execute(
        select(Category, total_col)
        .join(Transaction, Transaction.category_id == Category.id)
        .where(
            Transaction.user_id == user.id,
            Transaction.type == type,
            Transaction.date >= start,
            Transaction.date < end,
        )
        .group_by(Category.id)
        .order_by(total_col.desc())
    ).all()

    grand_total = sum((total for _, total in rows), Decimal(0))
    return CategoryBreakdown(
        month=month,
        type=type,
        total=grand_total,
        items=[
            CategoryTotal(
                category=CategoryOut.model_validate(category),
                total=total,
                share=round(float(total / grand_total), 4),
            )
            for category, total in rows
        ],
    )


@router.get("/monthly", response_model=MonthlyTrend)
def monthly(
    user: CurrentUser,
    db: DbSession,
    month: MonthParam = None,
    months: Annotated[int, Query(ge=1, le=24)] = 6,
) -> MonthlyTrend:
    """Income / expense of the last `months` months, ending with `month` (oldest first)."""
    last = month or current_month()
    first = _shift_month(last, -(months - 1))
    start, _ = month_range(first)
    _, end = month_range(last)

    month_col = func.to_char(Transaction.date, "YYYY-MM").label("month")
    rows = db.execute(
        select(month_col, Transaction.type, func.sum(Transaction.amount))
        .where(Transaction.user_id == user.id, Transaction.date >= start, Transaction.date < end)
        .group_by(month_col, Transaction.type)
    ).all()
    totals = {(m, t): amount for m, t, amount in rows}

    result = []
    for i in range(months):
        key = _shift_month(first, i)
        income = totals.get((key, "income"), Decimal(0))
        expense = totals.get((key, "expense"), Decimal(0))
        result.append(MonthTotals(month=key, income=income, expense=expense, balance=income - expense))

    with_data = [m.expense for m in result if m.expense or m.income]
    average = sum(with_data, Decimal(0)) / len(with_data) if with_data else Decimal(0)
    return MonthlyTrend(months=result, average_expense=average.quantize(Decimal("0.001")))


@router.get("/anomalies", response_model=Anomalies)
def detect_anomalies(user: CurrentUser, db: DbSession, month: MonthParam = None) -> Anomalies:
    """US7: unusual expenses and category spikes of a month, compared with the user's own habits
    (rules and thresholds in app/services/anomalies.py)."""
    month = month or current_month()
    start, end = month_range(month)
    since = min(start - dt.timedelta(days=anomalies.HISTORY_DAYS), month_range(_shift_month(month, -anomalies.SPIKE_MONTHS))[0])
    rows = db.scalars(
        select(Transaction)
        .where(Transaction.user_id == user.id, Transaction.type == "expense", Transaction.date >= since, Transaction.date < end)
        .order_by(Transaction.date, Transaction.id)
    ).all()
    expenses = [anomalies.Expense(t.id, t.category_id, t.amount, t.date) for t in rows]
    by_id = {t.id: t for t in rows}
    categories = {t.category_id: t.category for t in rows}
    unusual, spikes = anomalies.detect(expenses, month)
    return Anomalies(
        month=month,
        unusual_expenses=[
            UnusualExpenseOut(transaction=TransactionOut.model_validate(by_id[u.expense_id]), usual_amount=u.usual_amount, ratio=u.ratio)
            for u in unusual
        ],
        category_spikes=[
            CategorySpikeOut(category=CategoryOut.model_validate(categories[s.category_id]), total=s.total, usual_total=s.usual_total, ratio=s.ratio)
            for s in spikes
        ],
    )
