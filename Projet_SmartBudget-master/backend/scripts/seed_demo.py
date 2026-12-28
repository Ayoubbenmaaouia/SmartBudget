"""Demo account with 6 months of realistic data, to test / present the dashboard, budgets and US7 alerts.

    docker compose exec api python -m scripts.seed_demo

Idempotent: the demo account is deleted and recreated each time (with dates relative to today).
The current month is built to trigger every kind of alert:
- unusual expenses: a 185 DT dinner (Restaurants usually ~20 DT) and a 240 DT garage bill;
- category spike: Shopping made of several normal purchases (no single one is unusual);
- budgets: Restaurants exceeded, Alimentation close to the limit, Transport OK.
Savings goals (US8): one on track, one late, one reached.
"""

import datetime as dt
import random
from decimal import Decimal

from sqlalchemy import delete, select

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.budget import Budget
from app.models.category import Category
from app.models.savings import SavingsContribution, SavingsGoal
from app.models.transaction import Transaction
from app.models.user import User
from app.services import anomalies

EMAIL = "demo@smartbudget.tn"
PASSWORD = "Demo1234!"
FULL_NAME = "Demo SmartBudget"
PAST_MONTHS = 5

# Regular habits: (category, [descriptions], times per month, min DT, max DT)
HABITS = [
    ("Alimentation", ["Carrefour", "Monoprix", "Aziza", "Magasin Général", "Boulangerie"], 6, 18, 75),
    ("Restaurants", ["Café", "Baguette & Baguette", "KFC", "Pizza Hut", "Restaurant"], 6, 8, 28),
    ("Transport", ["Agil", "Taxi / VTC", "Transtu"], 4, 5, 70),
    ("Santé", ["Pharmacie"], 1, 12, 40),
    ("Loisirs", ["Pathé", "Salle de sport"], 1, 20, 30),
]
# Fixed every month: (category, description, day, amount)
FIXED = [
    ("Logement", "Loyer", 2, 650),
    ("Factures", "STEG", 12, 74.5),
    ("Factures", "Ooredoo", 5, 35),
    ("Factures", "Topnet", 8, 45),
]
SHOPPING_PAST = [("Zara", 89), ("DeFacto", 55), ("Kiabi", 64), ("Mytek", 70), ("Batam", 48)]

# Current month: the "story" shown on the dashboard
CURRENT_SPECIAL = [
    ("Restaurants", "Dîner anniversaire - Dar El Jeld", 185),
    ("Transport", "Garage - vidange et pneus", 240),
    ("Shopping", "Zara", 95),
    ("Shopping", "DeFacto", 78),
    ("Shopping", "Kiabi", 69),
    ("Shopping", "Mytek", 62),
]
# (icon, name, target, deadline in months from today or None, created N months ago, [(months ago, amount, note)])
GOALS = [
    ("💻", "Ordinateur portable", 2500, 7, 4, [(4, 300, "Premier versement"), (3, 250, ""), (2, 300, ""), (1, 250, ""), (0, 200, "")]),
    ("🏖️", "Voyage d'été", 1800, 8, 3, [(3, 150, ""), (1, 100, ""), (0, -50, "Imprévu")]),
    ("🛟", "Fonds d'urgence", 1000, None, 5, [(5, 400, ""), (4, 300, ""), (2, 300, "Objectif atteint !")]),
]
BUDGETS = {"Restaurants": 150, "Alimentation": 220, "Transport": 400, "Loisirs": 80, "Shopping": 200}


def month_start(today: dt.date, delta: int) -> dt.date:
    index = today.year * 12 + today.month - 1 + delta
    return dt.date(index // 12, index % 12 + 1, 1)


def month_days(start: dt.date, today: dt.date) -> int:
    """Days available in the month (up to today for the current month)."""
    next_month = month_start(start, 1)
    last = min(next_month - dt.timedelta(days=1), today)
    return last.day


def main() -> None:
    rng = random.Random(2026)
    today = dt.date.today()
    with SessionLocal() as db:
        categories = {c.name: c.id for c in db.scalars(select(Category))}
        db.execute(delete(User).where(User.email == EMAIL))  # cascade: transactions, budgets
        user = User(email=EMAIL, full_name=FULL_NAME, password_hash=hash_password(PASSWORD))
        db.add(user)
        db.flush()

        rows: list[Transaction] = []

        def add(kind: str, category: str, description: str, day: dt.date, amount: float) -> None:
            rows.append(Transaction(
                user_id=user.id, type=kind, category_id=categories[category], description=description,
                date=day, amount=Decimal(str(amount)).quantize(Decimal("0.001")),
            ))

        for delta in range(-PAST_MONTHS, 1):
            start = month_start(today, delta)
            days = month_days(start, today)
            current = delta == 0

            def day(n: int) -> dt.date:
                return start.replace(day=min(n, days))

            add("income", "Salaire", "Salaire", day(1), 1850)
            if delta % 2 == 0:
                add("income", "Freelance", "Projet freelance", day(15), rng.choice([250, 300, 400]))
            for category, description, n, amount in FIXED:
                if n <= days:
                    add("expense", category, description, day(n), amount)
            for category, descriptions, times, low, high in HABITS:
                # Current month: fewer purchases so far (and Alimentation close to its budget)
                count = times if not current else max(1, round(times * days / 30))
                for _ in range(count):
                    amount = round(rng.uniform(low, high), 3)
                    add("expense", category, rng.choice(descriptions), day(rng.randint(1, days)), amount)
            if not current and delta % 2 == 0:
                name, amount = SHOPPING_PAST[-delta % len(SHOPPING_PAST)]
                add("expense", "Shopping", name, day(rng.randint(1, days)), amount)
            if current:
                for i, (category, description, amount) in enumerate(CURRENT_SPECIAL):
                    add("expense", category, description, day(days - 1 - i), amount)

        db.add_all(rows)
        db.add_all(Budget(user_id=user.id, category_id=categories[c], amount=Decimal(a)) for c, a in BUDGETS.items())
        for icon, name, target, deadline_months, created_months, contributions in GOALS:
            created = month_start(today, -created_months).replace(day=min(today.day, 28))
            goal = SavingsGoal(
                user_id=user.id, icon=icon, name=name, target_amount=Decimal(target),
                deadline=month_start(today, deadline_months + 1) - dt.timedelta(days=1) if deadline_months else None,
                created_at=dt.datetime.combine(created, dt.time(12), dt.timezone.utc),
            )
            for ago, amount, note in contributions:
                when = month_start(today, -ago).replace(day=min(today.day, 28)) if ago else today
                goal.contributions.append(SavingsContribution(amount=Decimal(amount), date=when, note=note))
            db.add(goal)
        db.commit()

        # Show what the dashboard will display
        expenses = [anomalies.Expense(t.id, t.category_id, t.amount, t.date) for t in rows if t.type == "expense"]
        names = {v: k for k, v in categories.items()}
        unusual, spikes = anomalies.detect(expenses, f"{today:%Y-%m}")
        by_id = {t.id: t for t in rows}
        print(f"Compte démo : {EMAIL} / {PASSWORD} ({len(rows)} transactions sur {PAST_MONTHS + 1} mois)")
        for u in unusual:
            t = by_id[u.expense_id]
            print(f"  ⚠️  inhabituelle : {t.amount} DT {names[t.category_id]} ({t.description}), {u.ratio}x la moyenne {u.usual_amount}")
        for s in spikes:
            print(f"  📈 pic : {names[s.category_id]} {s.total} DT, moyenne {s.usual_total} DT/mois (x{s.ratio})")


if __name__ == "__main__":
    main()
