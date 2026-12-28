"""US8: savings goals. Progress rules in app/services/savings.py."""

import datetime as dt
from decimal import Decimal

from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import case, func, select

from app.api.deps import CurrentUser, DbSession, current_month, month_range
from app.models.savings import SavingsContribution, SavingsGoal
from app.models.transaction import Transaction
from app.schemas.savings import ContributionIn, GoalDetail, GoalIn, GoalOut, GoalUpdate, SavingsOverview
from app.services.savings import progress

router = APIRouter(prefix="/savings", tags=["savings"])

CAPACITY_MONTHS = 3


def _get_owned(db: DbSession, user_id: int, goal_id: int) -> SavingsGoal:
    goal = db.get(SavingsGoal, goal_id)
    if goal is None or goal.user_id != user_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Objectif introuvable.")
    return goal


def _out(goal: SavingsGoal, detail: bool = False) -> GoalOut:
    p = progress(
        goal.target_amount, [c.amount for c in goal.contributions], goal.created_at.date(), goal.deadline, dt.date.today()
    )
    data = dict(
        id=goal.id, name=goal.name, icon=goal.icon, target_amount=goal.target_amount, deadline=goal.deadline,
        created_at=goal.created_at, saved=p.saved, remaining=p.remaining, ratio=p.ratio, status=p.status,
        months_left=p.months_left, monthly_needed=p.monthly_needed, expected_saved=p.expected_saved,
    )
    return GoalDetail(**data, contributions=goal.contributions) if detail else GoalOut(**data)


def _monthly_capacity(db: DbSession, user_id: int) -> Decimal:
    """Average income - expense of the last complete months that have transactions."""
    this_month_start, _ = month_range(current_month())
    start = (this_month_start - dt.timedelta(days=CAPACITY_MONTHS * 31)).replace(day=1)
    month_col = func.to_char(Transaction.date, "YYYY-MM")
    signed = case((Transaction.type == "income", Transaction.amount), else_=-Transaction.amount)
    balances = db.scalars(
        select(func.sum(signed))
        .where(Transaction.user_id == user_id, Transaction.date >= start, Transaction.date < this_month_start)
        .group_by(month_col)
    ).all()
    balances = balances[-CAPACITY_MONTHS:]
    if not balances:
        return Decimal(0)
    return (sum(balances, Decimal(0)) / len(balances)).quantize(Decimal("0.001"))


@router.get("", response_model=SavingsOverview)
def list_goals(user: CurrentUser, db: DbSession) -> SavingsOverview:
    goals = db.scalars(select(SavingsGoal).where(SavingsGoal.user_id == user.id).order_by(SavingsGoal.created_at)).all()
    out = [_out(g) for g in goals]
    # Goals still to reach first (closest deadline first), reached ones at the end
    out.sort(key=lambda g: (g.status == "reached", g.deadline or dt.date.max))
    return SavingsOverview(goals=out, total_saved=sum((g.saved for g in out), Decimal(0)), monthly_capacity=_monthly_capacity(db, user.id))


@router.post("", response_model=GoalDetail, status_code=status.HTTP_201_CREATED)
def create_goal(data: GoalIn, user: CurrentUser, db: DbSession) -> GoalOut:
    if data.deadline and data.deadline < dt.date.today():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "La date limite est déjà passée.")
    goal = SavingsGoal(user_id=user.id, **data.model_dump())
    db.add(goal)
    db.commit()
    db.refresh(goal)
    return _out(goal, detail=True)


@router.get("/{goal_id}", response_model=GoalDetail)
def get_goal(goal_id: int, user: CurrentUser, db: DbSession) -> GoalOut:
    return _out(_get_owned(db, user.id, goal_id), detail=True)


@router.patch("/{goal_id}", response_model=GoalDetail)
def update_goal(goal_id: int, data: GoalUpdate, user: CurrentUser, db: DbSession) -> GoalOut:
    goal = _get_owned(db, user.id, goal_id)
    for key, value in data.model_dump(exclude_unset=True).items():
        if key != "deadline" and value is None:
            continue  # name / icon / target can't be removed; deadline: null removes it
        setattr(goal, key, value)
    db.commit()
    db.refresh(goal)
    return _out(goal, detail=True)


@router.delete("/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_goal(goal_id: int, user: CurrentUser, db: DbSession) -> Response:
    db.delete(_get_owned(db, user.id, goal_id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{goal_id}/contributions", response_model=GoalDetail, status_code=status.HTTP_201_CREATED)
def add_contribution(goal_id: int, data: ContributionIn, user: CurrentUser, db: DbSession) -> GoalOut:
    """Put money aside (amount > 0) or take some back (amount < 0, at most what was saved)."""
    goal = _get_owned(db, user.id, goal_id)
    if data.amount == 0:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Le montant ne peut pas être nul.")
    saved = sum((c.amount for c in goal.contributions), Decimal(0))
    if saved + data.amount < 0:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, f"Vous ne pouvez pas retirer plus que l'épargne ({saved:.3f} DT).")
    date = data.date or dt.date.today()
    if date > dt.date.today():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "La date ne peut pas être dans le futur.")
    goal.contributions.append(SavingsContribution(amount=data.amount, date=date, note=data.note.strip()))
    db.commit()
    db.refresh(goal)
    return _out(goal, detail=True)


@router.delete("/{goal_id}/contributions/{contribution_id}", response_model=GoalDetail)
def delete_contribution(goal_id: int, contribution_id: int, user: CurrentUser, db: DbSession) -> GoalOut:
    goal = _get_owned(db, user.id, goal_id)
    contribution = next((c for c in goal.contributions if c.id == contribution_id), None)
    if contribution is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Versement introuvable.")
    saved = sum((c.amount for c in goal.contributions), Decimal(0))
    if saved - contribution.amount < 0:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Supprimez d'abord le retrait qui suit ce versement.")
    goal.contributions.remove(contribution)
    db.commit()
    db.refresh(goal)
    return _out(goal, detail=True)
