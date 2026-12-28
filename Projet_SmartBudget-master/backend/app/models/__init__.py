# Import every model here so Alembic autogenerate can see it.
from app.models.budget import Budget  # noqa: F401
from app.models.category import Category  # noqa: F401
from app.models.transaction import Transaction  # noqa: F401
from app.models.user import User  # noqa: F401
from app.models.savings import SavingsContribution, SavingsGoal  # noqa: F401
