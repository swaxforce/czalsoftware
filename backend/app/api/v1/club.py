"""Planlar (etkinlik/yol haritası) ve ekip panosu (görevler + konuşmalar) API."""
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user, require_admin, require_admin_or_yetkili
from app.db.session import get_db
from app.models.club import ClubPlan, MessageKind, Team, TeamMessage, TeamTask
from app.models.user import User
from app.schemas.club import (
    PlanCreate, PlanRead, PlanUpdate,
    TeamCreate, TeamMessageCreate, TeamMessageRead, TeamRead,
    TeamTaskCreate, TeamTaskRead, TeamTaskUpdate,
)

_STAFF_ROLES = ("admin", "senior")


# ── Planlar ───────────────────────────────────────────────────────────────
plans_router = APIRouter(prefix="/plans", tags=["Plans"])


@plans_router.get("", response_model=list[PlanRead])
async def list_plans(
    db: AsyncSession = Depends(get_db),
    upcoming: bool | None = Query(None, description="sadece planlanan/aktif olanlar"),
    _: User = Depends(get_current_active_user),
):
    """Kulüp planları — giriş yapmış üyeler görür (anonim erişim yok)."""
    query = select(ClubPlan).order_by(
        ClubPlan.start_date.desc().nullslast(), ClubPlan.id.desc()
    )
    if upcoming:
        query = query.where(ClubPlan.status != "DONE")
    result = await db.execute(query)
    return result.scalars().all()


@plans_router.post("", response_model=PlanRead, status_code=status.HTTP_201_CREATED)
async def create_plan(
    payload: PlanCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_yetkili),
):
    plan = ClubPlan(**payload.model_dump())
    db.add(plan)
    await db.commit()
    await db.refresh(plan)
    return plan


@plans_router.put("/{plan_id}", response_model=PlanRead)
async def update_plan(
    plan_id: int,
    payload: PlanUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_yetkili),
):
    plan = await db.get(ClubPlan, plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="Plan bulunamadı")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(plan, key, value)
    await db.commit()
    await db.refresh(plan)
    return plan


@plans_router.delete("/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_plan(
    plan_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),  # silme admin onaylı
):
    plan = await db.get(ClubPlan, plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="Plan bulunamadı")
    await db.delete(plan)
    await db.commit()


# ── Ekipler ───────────────────────────────────────────────────────────────
teams_router = APIRouter(prefix="/teams", tags=["Teams"])


async def _get_team_or_404(db: AsyncSession, team_id: int) -> Team:
    team = await db.get(Team, team_id)
    if team is None:
        raise HTTPException(status_code=404, detail="Ekip bulunamadı")
    return team


@teams_router.get("", response_model=list[TeamRead])
async def list_teams(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    result = await db.execute(select(Team).order_by(Team.name))
    return result.scalars().all()


@teams_router.post("", response_model=TeamRead, status_code=status.HTTP_201_CREATED)
async def create_team(
    payload: TeamCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_yetkili),
):
    exists = await db.execute(select(Team).where(Team.name == payload.name.strip()))
    if exists.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Bu isimde bir ekip zaten var")
    team = Team(name=payload.name.strip(), description=payload.description)
    db.add(team)
    await db.commit()
    await db.refresh(team)
    return team


@teams_router.get("/{team_id}", response_model=TeamRead)
async def get_team(
    team_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    return await _get_team_or_404(db, team_id)


@teams_router.delete("/{team_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_team(
    team_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),  # ekip silme tüm görev/mesajları götürür
):
    team = await _get_team_or_404(db, team_id)
    await db.delete(team)
    await db.commit()


# ── Görevler ──────────────────────────────────────────────────────────────
@teams_router.get("/{team_id}/tasks", response_model=list[TeamTaskRead])
async def list_tasks(
    team_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    await _get_team_or_404(db, team_id)
    result = await db.execute(
        select(TeamTask)
        .where(TeamTask.team_id == team_id)
        .order_by(TeamTask.due_date.asc().nullslast(), TeamTask.id.asc())
    )
    return result.scalars().all()


@teams_router.post(
    "/{team_id}/tasks", response_model=TeamTaskRead, status_code=status.HTTP_201_CREATED
)
async def create_task(
    team_id: int,
    payload: TeamTaskCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),  # görev verme staff yetkisi
):
    await _get_team_or_404(db, team_id)
    task = TeamTask(**payload.model_dump(), team_id=team_id, created_by=current_user.id)
    db.add(task)
    await db.commit()
    await db.refresh(task)
    return task


@teams_router.patch("/{team_id}/tasks/{task_id}", response_model=TeamTaskRead)
async def update_task(
    team_id: int,
    task_id: int,
    payload: TeamTaskUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """İlerleme/durum güncellemesi her üye tarafından yapılabilir.

    İlerleme değiştiğinde ekip akışına otomatik bir "paylaşım" mesajı düşer.
    """
    task = await db.get(TeamTask, task_id)
    if task is None or task.team_id != team_id:
        raise HTTPException(status_code=404, detail="Görev bulunamadı")
    data = payload.model_dump(exclude_unset=True)
    if current_user.role.value not in _STAFF_ROLES:
        # Üye yalnızca kendi atandığı görevin ilerleme/durumunu güncelleyebilir.
        if task.assignee_id is None or task.assignee_id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="Yalnızca bu göreve atanan üye ilerleme paylaşabilir",
            )
        # Sadece ilerleme/durum; atama, süre, başlık staff'e ait.
        for key in ("title", "description", "assignee_id", "due_date"):
            data.pop(key, None)
    old_progress = task.progress
    for key, value in data.items():
        setattr(task, key, value)
    if task.progress != old_progress and task.progress > 0:
        db.add(TeamMessage(
            team_id=team_id,
            user_id=current_user.id,
            content=f"📊 “{task.title}” görevinde %{task.progress} ilerleme paylaşıldı.",
            kind=MessageKind.MESSAGE,
        ))
    await db.commit()
    await db.refresh(task)
    return task


@teams_router.delete("/{team_id}/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_task(
    team_id: int,
    task_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    task = await db.get(TeamTask, task_id)
    if task is None or task.team_id != team_id:
        raise HTTPException(status_code=404, detail="Görev bulunamadı")
    await db.delete(task)
    await db.commit()


# ── Ekip mesajları (duyuru + konuşma) ─────────────────────────────────────
@teams_router.get("/{team_id}/messages", response_model=list[TeamMessageRead])
async def list_messages(
    team_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    await _get_team_or_404(db, team_id)
    result = await db.execute(
        select(TeamMessage)
        .where(TeamMessage.team_id == team_id)
        .order_by(TeamMessage.created_at.desc())
        .limit(100)
    )
    return list(reversed(result.scalars().all()))


@teams_router.post(
    "/{team_id}/messages", response_model=TeamMessageRead, status_code=status.HTTP_201_CREATED
)
async def create_message(
    team_id: int,
    payload: TeamMessageCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    await _get_team_or_404(db, team_id)
    if payload.kind is MessageKind.ANNOUNCEMENT and current_user.role.value not in _STAFF_ROLES:
        raise HTTPException(status_code=403, detail="Ekip duyurusu yalnızca yetkililer tarafından yapılır")
    message = TeamMessage(
        team_id=team_id,
        user_id=current_user.id,
        content=payload.content,
        kind=payload.kind,
    )
    db.add(message)
    await db.commit()
    await db.refresh(message)
    return message


@teams_router.delete("/messages/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_message(
    message_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    message = await db.get(TeamMessage, message_id)
    if message is None:
        raise HTTPException(status_code=404, detail="Mesaj bulunamadı")
    is_staff = current_user.role.value in _STAFF_ROLES
    if not is_staff and message.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bu mesajı silme yetkin yok")
    await db.delete(message)
    await db.commit()

