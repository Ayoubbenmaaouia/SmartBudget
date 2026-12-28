from typing import Literal

from pydantic import BaseModel

from app.schemas.transaction import AmountIn, CategoryOut, Money

BudgetStatus = Literal["ok", "warning", "exceeded"]


class BudgetIn(BaseModel):
    amount: AmountIn


class BudgetItem(BaseModel):
    category: CategoryOut
    amount: Money
    spent: Money
    remaining: Money
    #: spent / amount, e.g. 0.85 (can exceed 1)
    ratio: float
    status: BudgetStatus


class BudgetOverview(BaseModel):
    month: str
    total_budget: Money
    total_spent: Money
    #: spending in categories that have no budget
    unbudgeted_spent: Money
    items: list[BudgetItem]
