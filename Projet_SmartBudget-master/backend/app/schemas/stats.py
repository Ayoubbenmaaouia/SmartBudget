from pydantic import BaseModel

from app.schemas.transaction import CategoryOut, Money, TransactionOut, TransactionType


class CategoryTotal(BaseModel):
    category: CategoryOut
    total: Money
    #: share of the month total, 0..1
    share: float


class CategoryBreakdown(BaseModel):
    month: str
    type: TransactionType
    total: Money
    items: list[CategoryTotal]


class MonthTotals(BaseModel):
    month: str
    income: Money
    expense: Money
    balance: Money


class MonthlyTrend(BaseModel):
    months: list[MonthTotals]
    #: average monthly expense over the months that have data
    average_expense: Money


class UnusualExpenseOut(BaseModel):
    transaction: TransactionOut
    #: average of the past expenses of the same category (6 months)
    usual_amount: Money
    #: amount / usual_amount
    ratio: float


class CategorySpikeOut(BaseModel):
    category: CategoryOut
    total: Money
    #: average monthly total of the previous months
    usual_total: Money
    ratio: float


class Anomalies(BaseModel):
    month: str
    unusual_expenses: list[UnusualExpenseOut]
    category_spikes: list[CategorySpikeOut]
