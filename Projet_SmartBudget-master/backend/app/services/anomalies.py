"""US7: detection of unusual expenses. Pure functions, no database: easy to test and to explain.

Two kinds of alerts, both compared with the user's *own* habits (never a global average):

1. Unusual expense: one expense much bigger than the usual expenses of the same category over the
   previous 6 months. Rule (z-score): amount >= mean + 2 standard deviations AND amount >= 1.5 x mean,
   with at least 4 past expenses in the category (below that, "usual" means nothing).
   E.g. Restaurants usually 15-25 DT, then 120 DT: flagged. A 30 DT meal: not flagged.

2. Category spike: the month's total of a category much higher than its average over the previous
   3 months: total >= 1.5 x average AND at least 20 DT more (so 3 DT -> 6 DT is not an alert).
   Only months in which the user recorded expenses count (a new user has no "usual" month yet).
   The unusual expenses of (1) are left out of the month total: one big expense is one alert, not two.
"""

import datetime as dt
import statistics
from collections import defaultdict
from dataclasses import dataclass
from decimal import Decimal

HISTORY_DAYS = 180
MIN_HISTORY = 4
Z_THRESHOLD = 2.0
MIN_RATIO = 1.5

SPIKE_MONTHS = 3
MIN_SPIKE_MONTHS = 2
SPIKE_RATIO = 1.5
SPIKE_MIN_DIFF = Decimal("20")


@dataclass(frozen=True)
class Expense:
    id: int
    category_id: int
    amount: Decimal
    date: dt.date


@dataclass(frozen=True)
class UnusualExpense:
    expense_id: int
    usual_amount: Decimal  # mean of the past expenses of the category
    ratio: float  # amount / usual amount


@dataclass(frozen=True)
class CategorySpike:
    category_id: int
    total: Decimal
    usual_total: Decimal  # average monthly total of the previous months
    ratio: float


def _month_key(day: dt.date) -> str:
    return f"{day:%Y-%m}"


def _shift_month(month: str, delta: int) -> str:
    year, mon = map(int, month.split("-"))
    index = year * 12 + (mon - 1) + delta
    return f"{index // 12:04d}-{index % 12 + 1:02d}"


def unusual_expenses(expenses: list[Expense], month: str) -> list[UnusualExpense]:
    """Expenses of `month` that are unusual; `expenses` must include the 6 months before it."""
    by_category: dict[int, list[Expense]] = defaultdict(list)
    for e in expenses:
        by_category[e.category_id].append(e)

    found = []
    for e in expenses:
        if _month_key(e.date) != month:
            continue
        since = e.date - dt.timedelta(days=HISTORY_DAYS)
        # The past of this expense: same category, before it (same day: recorded before it)
        past = [
            float(p.amount)
            for p in by_category[e.category_id]
            if p.id != e.id and since <= p.date <= e.date and (p.date < e.date or p.id < e.id)
        ]
        if len(past) < MIN_HISTORY:
            continue
        mean = statistics.fmean(past)
        std = statistics.pstdev(past)
        amount = float(e.amount)
        if amount >= mean * MIN_RATIO and (std == 0 or (amount - mean) / std >= Z_THRESHOLD):
            found.append(UnusualExpense(e.id, Decimal(str(round(mean, 3))), round(amount / mean, 2)))
    return sorted(found, key=lambda u: u.ratio, reverse=True)


def category_spikes(expenses: list[Expense], month: str, exclude: frozenset[int] = frozenset()) -> list[CategorySpike]:
    """Categories whose total in `month` is far above their average of the previous 3 months.
    exclude: ids of expenses already reported as unusual."""
    totals: dict[tuple[str, int], Decimal] = defaultdict(Decimal)
    active_months: set[str] = set()
    for e in expenses:
        key = _month_key(e.date)
        active_months.add(key)
        if e.id not in exclude:
            totals[(key, e.category_id)] += e.amount

    previous = [m for m in (_shift_month(month, -i) for i in range(1, SPIKE_MONTHS + 1)) if m in active_months]
    if len(previous) < MIN_SPIKE_MONTHS:
        return []

    found = []
    for (key, category_id), total in list(totals.items()):
        if key != month:
            continue
        usual = sum((totals.get((m, category_id), Decimal(0)) for m in previous), Decimal(0)) / len(previous)
        if usual > 0 and total >= usual * Decimal(str(SPIKE_RATIO)) and total - usual >= SPIKE_MIN_DIFF:
            found.append(CategorySpike(category_id, total, usual.quantize(Decimal("0.001")), round(float(total / usual), 2)))
    return sorted(found, key=lambda s: s.ratio, reverse=True)


def detect(expenses: list[Expense], month: str) -> tuple[list[UnusualExpense], list[CategorySpike]]:
    unusual = unusual_expenses(expenses, month)
    return unusual, category_spikes(expenses, month, exclude=frozenset(u.expense_id for u in unusual))
