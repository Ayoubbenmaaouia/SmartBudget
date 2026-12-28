import datetime as dt
from decimal import Decimal

from app.services.anomalies import Expense, category_spikes, detect, unusual_expenses

RESTO, FOOD = 2, 1


def make(rows):
    """rows: (category, amount, 'YYYY-MM-DD')"""
    return [Expense(i, c, Decimal(str(a)), dt.date.fromisoformat(d)) for i, (c, a, d) in enumerate(rows, 1)]


HABITS = [(RESTO, 18, "2026-09-03"), (RESTO, 22, "2026-09-20"), (RESTO, 15, "2026-10-05"), (RESTO, 25, "2026-10-18")]


def test_big_expense_is_unusual():
    expenses = make(HABITS + [(RESTO, 120, "2026-11-10")])
    [found] = unusual_expenses(expenses, "2026-11")
    assert found.expense_id == 5
    assert found.usual_amount == Decimal("20.000")
    assert found.ratio == 6.0


def test_normal_expense_is_not_unusual():
    expenses = make(HABITS + [(RESTO, 28, "2026-11-10")])
    assert unusual_expenses(expenses, "2026-11") == []


def test_not_enough_history_no_alert():
    expenses = make(HABITS[:3] + [(RESTO, 120, "2026-11-10")])
    assert unusual_expenses(expenses, "2026-11") == []


def test_other_category_history_is_ignored():
    # Big grocery shopping is not compared with small restaurant bills
    expenses = make(HABITS + [(FOOD, 120, "2026-11-10")])
    assert unusual_expenses(expenses, "2026-11") == []


def test_identical_past_amounts():
    # Standard deviation 0: the ratio alone decides
    expenses = make([(RESTO, 10, f"2026-10-0{d}") for d in range(1, 5)] + [(RESTO, 16, "2026-11-02"), (RESTO, 12, "2026-11-03")])
    assert [u.expense_id for u in unusual_expenses(expenses, "2026-11")] == [5]


def test_only_selected_month_reported():
    expenses = make(HABITS + [(RESTO, 120, "2026-11-10")])
    assert unusual_expenses(expenses, "2026-10") == []


def test_category_spike():
    rows = [(RESTO, 50, "2026-08-10"), (RESTO, 60, "2026-09-10"), (RESTO, 40, "2026-10-10"), (RESTO, 130, "2026-11-10")]
    [spike] = category_spikes(make(rows), "2026-11")
    assert spike.category_id == RESTO
    assert spike.usual_total == Decimal("50.000")
    assert spike.ratio == 2.6


def test_small_spike_ignored():
    # 4 DT -> 10 DT is +150 % but only 6 DT: not worth an alert
    rows = [(RESTO, 4, "2026-09-10"), (RESTO, 4, "2026-10-10"), (RESTO, 10, "2026-11-10")]
    assert category_spikes(make(rows), "2026-11") == []


def test_new_user_no_spike():
    rows = [(RESTO, 40, "2026-10-10"), (RESTO, 200, "2026-11-10")]
    assert category_spikes(make(rows), "2026-11") == []


def test_months_without_category_count_as_zero():
    # Restaurants only in one of the 2 previous active months: average 25, not 50
    rows = [(RESTO, 50, "2026-09-10"), (FOOD, 100, "2026-10-10"), (RESTO, 60, "2026-11-10")]
    [spike] = category_spikes(make(rows), "2026-11")
    assert spike.usual_total == Decimal("25.000")


def test_one_big_expense_is_one_alert():
    # Without it, the 120 DT meal would also make Restaurants a +260 % spike
    unusual, spikes = detect(make(HABITS + [(RESTO, 120, "2026-11-10")]), "2026-11")
    assert [u.expense_id for u in unusual] == [5]
    assert spikes == []


def test_spike_made_of_many_normal_expenses_still_reported():
    rows = HABITS + [(RESTO, 24, f"2026-11-{d:02d}") for d in (2, 5, 9, 12, 16, 20)]
    unusual, [spike] = detect(make(rows), "2026-11")
    assert unusual == []
    assert spike.total == Decimal("144")
