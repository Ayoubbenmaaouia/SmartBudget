import datetime as dt
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.transaction import AmountIn, Money
from app.services.savings import GoalStatus

# A contribution can be negative (money taken back), never 0
ContributionAmount = Annotated[Decimal, Field(ge=Decimal("-999999999"), le=Decimal("999999999"), max_digits=12, decimal_places=3)]


class GoalIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    icon: str = Field(default="🎯", min_length=1, max_length=16)
    target_amount: AmountIn
    deadline: dt.date | None = None


class GoalUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    icon: str | None = Field(default=None, min_length=1, max_length=16)
    target_amount: AmountIn | None = None
    deadline: dt.date | None = None


class ContributionIn(BaseModel):
    #: > 0 = money put aside, < 0 = money taken back
    amount: ContributionAmount
    date: dt.date | None = None  # today by default
    note: str = Field(default="", max_length=120)


class ContributionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    amount: Money
    date: dt.date
    note: str


class GoalOut(BaseModel):
    id: int
    name: str
    icon: str
    target_amount: Money
    deadline: dt.date | None
    created_at: dt.datetime
    saved: Money
    remaining: Money
    #: saved / target, 0..1 (can exceed 1)
    ratio: float
    status: GoalStatus
    months_left: int | None
    #: to put aside each month to reach the goal on time
    monthly_needed: Money | None
    expected_saved: Money | None


class GoalDetail(GoalOut):
    contributions: list[ContributionOut]


class SavingsOverview(BaseModel):
    goals: list[GoalOut]
    total_saved: Money
    #: average income - expense of the last 3 complete months: what the user can put aside per month
    monthly_capacity: Money
