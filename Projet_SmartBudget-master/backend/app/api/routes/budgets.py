from decimal import Decimal

from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import func, select

from app.api.deps import CurrentUser, DbSession, MonthParam, current_month, month_range
from app.models.budget import Budget
from app.models.category import Category
from app.models.transaction import Transaction
from app.schemas.budget import BudgetIn, BudgetItem, BudgetOverview, BudgetStatus
from app.schemas.transaction import CategoryOut

router = APIRouter(prefix="/budgets", tags=["budgets"])

WARNING_RATIO = 0.8


def _status(ratio: float) -> BudgetStatus:
    if ratio > 1:
        return "exceeded"
    return "warning" if ratio >= WARNING_RATIO else "ok"


def _expense_category(db: DbSession, category_id: int) -> Category:
    category = db.get(Category, category_id)
    if category is None or category.type != "expense":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Catégorie de dépense introuvable.")
    return category


@router.get("", response_model=BudgetOverview)
def budget_overview(user: CurrentUser, db: DbSession, month: MonthParam = None) -> BudgetOverview:
    """Planned vs actual spending per category for a month."""
    month = month or current_month()
    start, end = month_range(month)

    spent_by_category: dict[int, Decimal] = dict(
        db.execute(
            select(Transaction.category_id, func.sum(Transaction.amount))
            .where(
                Transaction.user_id == user.id,
                Transaction.type == "expense",
                Transaction.date >= start,
                Transaction.date < end,
            )
            .group_by(Transaction.category_id)
        ).all()
    )
    budgets = db.scalars(select(Budget).where(Budget.user_id == user.id).order_by(Budget.category_id)).all()

    items = []
    for b in budgets:
        spent = spent_by_category.pop(b.category_id, Decimal(0))
        ratio = float(spent / b.amount)
        items.append(
            BudgetItem(
                category=CategoryOut.model_validate(b.category),
                amount=b.amount,
                spent=spent,
                remaining=b.amount - spent,
                ratio=round(ratio, 4),
                status=_status(ratio),
            )
        )
    # Most consumed budgets first
    items.sort(key=lambda i: i.ratio, reverse=True)

    return BudgetOverview(
        month=month,
        total_budget=sum((b.amount for b in budgets), Decimal(0)),
        total_spent=sum((i.spent for i in items), Decimal(0)),
        unbudgeted_spent=sum(spent_by_category.values(), Decimal(0)),
        items=items,
    )


@router.put("/{category_id}", response_model=BudgetItem)
def set_budget(category_id: int, data: BudgetIn, user: CurrentUser, db: DbSession, month: MonthParam = None):
    """Create or update the monthly budget of a category."""
    category = _expense_category(db, category_id)
    budget = db.scalar(select(Budget).where(Budget.user_id == user.id, Budget.category_id == category_id))
    if budget is None:
        budget = Budget(user_id=user.id, category_id=category_id, amount=data.amount)
        db.add(budget)
    else:
        budget.amount = data.amount
    db.commit()

    start, end = month_range(month or current_month())
    spent = db.scalar(
        select(func.coalesce(func.sum(Transaction.amount), 0)).where(
            Transaction.user_id == user.id,
            Transaction.category_id == category_id,
            Transaction.type == "expense",
            Transaction.date >= start,
            Transaction.date < end,
        )
    )
    spent = Decimal(spent)
    ratio = float(spent / budget.amount)
    return BudgetItem(
        category=CategoryOut.model_validate(category),
        amount=budget.amount,
        spent=spent,
        remaining=budget.amount - spent,
        ratio=round(ratio, 4),
        status=_status(ratio),
    )


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_budget(category_id: int, user: CurrentUser, db: DbSession) -> Response:
    budget = db.scalar(select(Budget).where(Budget.user_id == user.id, Budget.category_id == category_id))
    if budget is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Aucun budget pour cette catégorie.")
    db.delete(budget)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
