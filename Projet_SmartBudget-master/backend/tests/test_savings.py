import datetime as dt
from decimal import Decimal

from app.services.savings import progress

D = Decimal
CREATED, DEADLINE = dt.date(2026, 1, 1), dt.date(2026, 12, 31)


def test_on_track():
    # Halfway through the year with more than half saved
    p = progress(D(1200), [D(400), D(300)], CREATED, DEADLINE, dt.date(2026, 7, 2))
    assert p.status == "on_track"
    assert p.saved == D(700) and p.remaining == D(500)
    assert p.months_left == 6
    assert p.monthly_needed == D("83.333")


def test_late():
    p = progress(D(1200), [D(200)], CREATED, DEADLINE, dt.date(2026, 7, 2))
    assert p.status == "late"
    assert p.expected_saved > p.saved


def test_withdrawal_counts():
    p = progress(D(1000), [D(600), D(-200)], CREATED, None, dt.date(2026, 3, 1))
    assert p.saved == D(400)
    assert p.ratio == 0.4
    assert p.status == "no_deadline" and p.monthly_needed is None


def test_reached_even_after_deadline():
    p = progress(D(500), [D(300), D(250)], CREATED, dt.date(2026, 3, 1), dt.date(2026, 6, 1))
    assert p.status == "reached"
    assert p.remaining == 0
    assert p.ratio == 1.1


def test_overdue():
    p = progress(D(500), [D(100)], CREATED, dt.date(2026, 3, 1), dt.date(2026, 6, 1))
    assert p.status == "overdue"
    assert p.months_left == 0 and p.monthly_needed is None


def test_last_month_needs_everything():
    p = progress(D(900), [D(300)], CREATED, DEADLINE, dt.date(2026, 12, 20))
    assert p.months_left == 1
    assert p.monthly_needed == D(600)
