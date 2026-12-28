from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Category(Base):
    """Shared categories (managed by the admin, US10). `type` is 'income' or 'expense'."""

    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(60))
    type: Mapped[str] = mapped_column(String(10), index=True)
    icon: Mapped[str] = mapped_column(String(16))  # emoji, works on every platform
    color: Mapped[str] = mapped_column(String(9))  # hex
