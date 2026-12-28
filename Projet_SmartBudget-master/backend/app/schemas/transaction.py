import datetime as dt
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer

TransactionType = Literal["income", "expense"]

# Sent to the client as a JSON number (Pydantic would otherwise send Decimal as a string).
Money = Annotated[Decimal, PlainSerializer(float, return_type=float)]
AmountIn = Annotated[Decimal, Field(gt=0, le=Decimal("999999999"), max_digits=12, decimal_places=3)]


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    type: TransactionType
    icon: str
    color: str


class TransactionCreate(BaseModel):
    type: TransactionType
    amount: AmountIn
    category_id: int
    date: dt.date
    description: str = Field(default="", max_length=255)


class TransactionUpdate(BaseModel):
    type: TransactionType | None = None
    amount: AmountIn | None = None
    category_id: int | None = None
    date: dt.date | None = None
    description: str | None = Field(default=None, max_length=255)


class TransactionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    type: TransactionType
    amount: Money
    description: str
    date: dt.date
    category: CategoryOut
    created_at: dt.datetime


class MonthSummary(BaseModel):
    month: str
    income: Money
    expense: Money
    balance: Money
