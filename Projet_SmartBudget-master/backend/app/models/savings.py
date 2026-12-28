import datetime as dt
from decimal import Decimal

from sqlalchemy import Date, DateTime, ForeignKey, Numeric, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class SavingsGoal(Base):
    """A savings goal of a user (US8): e.g. "Ordinateur portable", 2 500 DT before June."""

    __tablename__ = "savings_goals"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    icon: Mapped[str] = mapped_column(String(16), default="🎯")
    target_amount: Mapped[Decimal] = mapped_column(Numeric(12, 3))
    deadline: Mapped[dt.date | None] = mapped_column(Date, nullable=True)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    contributions: Mapped[list["SavingsContribution"]] = relationship(
        back_populates="goal", cascade="all, delete-orphan", order_by="desc(SavingsContribution.date), desc(SavingsContribution.id)"
    )


class SavingsContribution(Base):
    """Money put aside for a goal (amount > 0) or taken back from it (amount < 0)."""

    __tablename__ = "savings_contributions"

    id: Mapped[int] = mapped_column(primary_key=True)
    goal_id: Mapped[int] = mapped_column(ForeignKey("savings_goals.id", ondelete="CASCADE"), index=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 3))
    date: Mapped[dt.date] = mapped_column(Date)
    note: Mapped[str] = mapped_column(String(120), default="")

    goal: Mapped[SavingsGoal] = relationship(back_populates="contributions")
