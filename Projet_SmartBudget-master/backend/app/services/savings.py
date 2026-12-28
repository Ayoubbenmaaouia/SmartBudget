"""US8: progress of a savings goal. Pure function, no database: easy to test and to explain.

- saved = sum of the contributions (withdrawals are negative), ratio = saved / target.
- With a deadline: monthly_needed = what is left / months left (at least 1).
- Status: "reached" (saved >= target), "no_deadline", "overdue" (deadline passed, not reached),
  "on_track" if the saved amount is at least what a regular pace would give today
  (target x time elapsed since the goal was created / total time), else "late".
"""

import datetime as dt
import math
from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

GoalStatus = Literal["reached", "on_track", "late", "overdue", "no_deadline"]
DAYS_PER_MONTH = 30.4375


@dataclass(frozen=True)
class Progress:
    saved: Decimal
    remaining: Decimal
    ratio: float
    status: GoalStatus
    months_left: int | None
    monthly_needed: Decimal | None
    expected_saved: Decimal | None  # what a regular pace would have saved by today


def progress(target: Decimal, contributions: list[Decimal], created: dt.date, deadline: dt.date | None, today: dt.date) -> Progress:
    saved = sum(contributions, Decimal(0))
    remaining = max(target - saved, Decimal(0))
    ratio = round(float(saved / target), 4)
    if deadline is None:
        status: GoalStatus = "reached" if remaining == 0 else "no_deadline"
        return Progress(saved, remaining, ratio, status, None, None, None)

    months_left = max(1, math.ceil((deadline - today).days / DAYS_PER_MONTH)) if deadline >= today else 0
    total_days = max((deadline - created).days, 1)
    elapsed = min(max((today - created).days, 0), total_days)
    expected = (target * Decimal(elapsed) / Decimal(total_days)).quantize(Decimal("0.001"))
    monthly_needed = (remaining / months_left).quantize(Decimal("0.001")) if months_left else None

    if remaining == 0:
        status = "reached"
    elif deadline < today:
        status = "overdue"
    else:
        status = "on_track" if saved >= expected else "late"
    return Progress(saved, remaining, ratio, status, months_left, monthly_needed, expected)
