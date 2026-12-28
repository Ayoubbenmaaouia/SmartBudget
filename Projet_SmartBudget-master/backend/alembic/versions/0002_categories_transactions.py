"""categories and transactions (US2, US3)

Revision ID: 0002
Revises: 0001
Create Date: 2026-10-17
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: Union[str, None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

DEFAULT_CATEGORIES = [
    # expenses
    ("Alimentation", "expense", "🛒", "#3FC99A"),
    ("Restaurants", "expense", "🍽️", "#FF8A4C"),
    ("Transport", "expense", "🚌", "#4C9AFF"),
    ("Logement", "expense", "🏠", "#8E6CEF"),
    ("Factures", "expense", "💡", "#FFC83D"),
    ("Santé", "expense", "💊", "#E5484D"),
    ("Shopping", "expense", "🛍️", "#F06BA8"),
    ("Loisirs", "expense", "🎮", "#2EC4B6"),
    ("Éducation", "expense", "📚", "#5B6BBF"),
    ("Autre", "expense", "📦", "#8B8D98"),
    # incomes
    ("Salaire", "income", "💼", "#3FC99A"),
    ("Bourse", "income", "🎓", "#4C9AFF"),
    ("Freelance", "income", "💻", "#8E6CEF"),
    ("Cadeau", "income", "🎁", "#F06BA8"),
    ("Autre revenu", "income", "💰", "#FFC83D"),
]


def upgrade() -> None:
    categories = op.create_table(
        "categories",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column("type", sa.String(10), nullable=False),
        sa.Column("icon", sa.String(16), nullable=False),
        sa.Column("color", sa.String(9), nullable=False),
    )
    op.create_index("ix_categories_type", "categories", ["type"])

    op.create_table(
        "transactions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("category_id", sa.Integer(), sa.ForeignKey("categories.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("type", sa.String(10), nullable=False),
        sa.Column("amount", sa.Numeric(12, 3), nullable=False),
        sa.Column("description", sa.String(255), nullable=False, server_default=""),
        sa.Column("date", sa.Date(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("amount > 0", name="ck_transactions_amount_positive"),
        sa.CheckConstraint("type IN ('income', 'expense')", name="ck_transactions_type"),
    )
    op.create_index("ix_transactions_user_date", "transactions", ["user_id", "date"])

    op.bulk_insert(
        categories,
        [{"name": n, "type": t, "icon": i, "color": c} for n, t, i, c in DEFAULT_CATEGORIES],
    )


def downgrade() -> None:
    op.drop_index("ix_transactions_user_date", table_name="transactions")
    op.drop_table("transactions")
    op.drop_index("ix_categories_type", table_name="categories")
    op.drop_table("categories")
