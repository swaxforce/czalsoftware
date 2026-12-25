"""Planlar (etkinlik/yol haritası) ve ekip panosu (görevler + konuşmalar) API."""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_active_user, require_admin, require_admin_or_yetkili
from app.api.v1.chat import _is_staff, _require_team_access
from app.db.session import get_db
from app.models.chat import TeamMember
from app.models.club import ClubPlan, MessageKind, Team, TeamMessage, TeamTask
from app.models.user import User
from app.schemas.club import (
    PlanCreate, PlanRead, PlanUpdate,
    TeamCreate, TeamMemberCreate, TeamMemberRead,
    TeamMessageCreate, TeamMessageRead, TeamMessageUpdate, TeamMessagePin, TeamRead, TeamUpdate,
    TeamTaskCreate, TeamTaskRead, TeamTaskUpdate,
)

_STAFF_ROLES = ("admin", "senior")


def _member_read(m: TeamMember) -> TeamMemberRead:
    """TeamMember -> API çıktısı (üye adı düzleştirilerek)."""
    return TeamMemberRead(
        id=m.id,
        team_id=m.team_id,
        user_id=m.user_id,
        user_name=(m.user.full_name or m.user.username) if m.user else "Üye",
        user_role=m.user.role.value if m.user else "junior",
        member_role=m.member_role,
        added_at=m.created_at,
    )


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
    current_user: User = Depends(get_current_active_user),
):
    """Tüm ekipler; her biri için kullanıcının üyelik/erişim durumuyla.

    Üye olmayan ekip de LİSTELENİR (yoksa "hangi ekipler var" bilgisi
    kaybolur) ama `can_access=false` döner; mesaj/görev istekleri 403 alır.
    """
    from app.models.chat import TeamMember as _TM

    benim = set(
        (await db.execute(
            select(_TM.team_id).where(_TM.user_id == current_user.id)
        )).scalars().all()
    )
    staff = _is_staff(current_user)

    sonuc = []
    for team in (await db.execute(select(Team).order_by(Team.name))).scalars().all():
        uye_sayisi = (
            await db.execute(
                select(func.count(_TM.id)).where(_TM.team_id == team.id)
            )
        ).scalar_one()
        sonuc.append(TeamRead(
            id=team.id, name=team.name, description=team.description,
            created_at=team.created_at,
            is_member=team.id in benim,
            member_count=uye_sayisi,
            can_access=staff or team.id in benim,
        ))
    return sonuc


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


@teams_router.patch("/{team_id}", response_model=TeamRead)
async def update_team(
    team_id: int,
    payload: TeamUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_yetkili),
):
    """Ekip adını/açıklamasını günceller (admin/senior).

    Eksikti: ekip kurulabiliyor ve silinebiliyordu ama ADI DEĞİŞTİRİLEMİYORDU
    (yetki denetiminde "PUT /teams/{team_id}: BULUNAMADI" olarak yakalandı).
    """
    team = await _get_team_or_404(db, team_id)
    veri = payload.model_dump(exclude_unset=True)
    if not veri.get("name") and "name" in veri:
        raise HTTPException(status_code=400, detail="Ekip adı boş olamaz")
    for anahtar, deger in veri.items():
        setattr(team, anahtar, deger)
    await db.commit()
    await db.refresh(team)
    return TeamRead(
        id=team.id, name=team.name, description=team.description,
        created_at=team.created_at,
    )


@teams_router.delete("/{team_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_team(
    team_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),  # ekip silme tüm görev/mesajları götürür
):
    """Ekibi ve bağlı görev/mesaj/üyelik kayıtlarını sil.

    Neden düzeltildi: `db.delete(team)` tek başına çalışınca bağlı satırlar
    (team_members, team_tasks, team_messages) FK kısıtlamasına takılıyor ve
    ekip silinemiyordu. Artık önce bağlı satırlar temizlenir; yine de bir
    şey takılırsa kullanıcı "İç sunucu hatası" yerine ne yapması gerektiğini
    gören bir mesaj alır.
    """
    team = await _get_team_or_404(db, team_id)

    await db.execute(delete(TeamMember).where(TeamMember.team_id == team_id))
    await db.execute(delete(TeamTask).where(TeamTask.team_id == team_id))
    await db.execute(delete(TeamMessage).where(TeamMessage.team_id == team_id))
    try:
        await db.delete(team)
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=409,
            detail=(
                "Ekip silinemedi: ekibe bağlı kayıtlar var. "
                "Önce ekip üyelerini çıkarıp görevleri silin, sonra tekrar deneyin."
            ),
        ) from exc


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


@teams_router.get("/tasks/all", response_model=list[dict])
async def list_all_tasks(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    """TÜM ekiplerin görevleri tek düz listede (yönetim paneli için).

    Neden? Görevler normalde `/teams/{team_id}/tasks` altında ekip başına
    dağınık duruyordu; panelden "hepsini gör, düzenle, sil" mümkün değildi.
    `team_id` ve `team_name` döndürülüyor ki panel hangi görevin hangi ekipte
    olduğunu gösterebilsin.
    """
    result = await db.execute(
        select(TeamTask, Team.name)
        .join(Team, Team.id == TeamTask.team_id)
        .order_by(TeamTask.id.desc())
    )
    return [
        {
            "id": task.id,
            "team_id": task.team_id,
            "team_name": team_name,
            "title": task.title,
            "description": task.description,
            "status": task.status.value if hasattr(task.status, "value") else task.status,
            "assignee_id": task.assignee_id,
            "due_date": task.due_date.isoformat() if task.due_date else None,
            "created_at": task.created_at.isoformat(),
        }
        for task, team_name in result.all()
    ]


# ── Ekip üyeliği ───────────────────────────────────────────────────────────
@teams_router.get("/{team_id}/members", response_model=list[TeamMemberRead])
async def list_team_members(
    team_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Ekip üyelerini listeler. Üye olmayanlar 403 alır (bilgi sızdırmaz)."""
    await _require_team_access(db, team_id, current_user)
    rows = (
        await db.execute(
            select(TeamMember)
            .options(selectinload(TeamMember.user))
            .where(TeamMember.team_id == team_id)
            .order_by(TeamMember.created_at)
        )
    ).scalars().all()
    return [_member_read(m) for m in rows]


@teams_router.post(
    "/{team_id}/members",
    response_model=TeamMemberRead,
    status_code=status.HTTP_201_CREATED,
)
async def add_team_member(
    team_id: int,
    payload: TeamMemberCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    """Ekip üyesi ekler. Yalnızca admin/senior."""
    await _get_team_or_404(db, team_id)
    target = await db.get(User, payload.user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    var = (
        await db.execute(
            select(TeamMember).where(
                TeamMember.team_id == team_id,
                TeamMember.user_id == payload.user_id,
            )
        )
    ).scalar_one_or_none()
    if var is not None:
        raise HTTPException(status_code=400, detail="Bu kişi zaten ekipte")

    member = TeamMember(
        team_id=team_id,
        user_id=payload.user_id,
        member_role=payload.member_role,
        added_by_id=current_user.id,
    )
    db.add(member)
    await db.commit()
    await db.refresh(member)
    # expire_on_commit=False; lazy-load (MissingGreenlet) oluşmasın diye kullanıcıyı elle bağla.
    member.user = target
    return _member_read(member)


@teams_router.delete(
    "/{team_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT
)
async def remove_team_member(
    team_id: int,
    user_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    """Ekipten çıkarır. Yalnızca admin/senior."""
    await _get_team_or_404(db, team_id)
    member = (
        await db.execute(
            select(TeamMember).where(
                TeamMember.team_id == team_id, TeamMember.user_id == user_id
            )
        )
    ).scalar_one_or_none()
    if member is None:
        raise HTTPException(status_code=404, detail="Bu kişi ekipte değil")
    await db.delete(member)
    await db.commit()


# ── Ekip mesajları (duyuru + konuşma) ─────────────────────────────────────
@teams_router.get("/{team_id}/messages", response_model=list[TeamMessageRead])
async def list_messages(
    team_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    await _get_team_or_404(db, team_id)
    await _purge_old_team_messages(db, team_id)
    result = await db.execute(
        select(TeamMessage)
        .where(TeamMessage.team_id == team_id)
        .order_by(TeamMessage.created_at.desc())
        .limit(100)
    )
    out: list[TeamMessageRead] = []
    for m in reversed(result.scalars().all()):
        out.append(_team_message_read(m))
    return out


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
    return _team_message_read(message)


def _team_message_read(m: TeamMessage) -> TeamMessageRead:
    now = datetime.now(timezone.utc)
    pinned_until = m.pinned_until
    if pinned_until is not None and pinned_until.tzinfo is None:
        pinned_until = pinned_until.replace(tzinfo=timezone.utc)
    pinned = pinned_until is not None and pinned_until > now
    return TeamMessageRead(
        id=m.id,
        team_id=m.team_id,
        user_id=m.user_id,
        content=m.content,
        kind=m.kind,
        created_at=m.created_at,
        pinned=pinned,
        pinned_until=pinned_until,
        edited=m.edited_at is not None,
    )


async def _purge_old_team_messages(db: AsyncSession, team_id: int) -> None:
    """Bir haftadan eski ekip mesajlarını sil; sabit (pinned) olanlar korunur."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=7)
    await db.execute(
        delete(TeamMessage).where(
            TeamMessage.team_id == team_id,
            TeamMessage.created_at < cutoff,
            (TeamMessage.pinned_until.is_(None)) | (TeamMessage.pinned_until <= datetime.now(timezone.utc)),
        )
    )
    await db.commit()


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


@teams_router.patch("/messages/{message_id}", response_model=TeamMessageRead)
async def update_message(
    message_id: int,
    payload: TeamMessageUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Ekip mesajını düzenle: yazan kişi veya staff. Haftalık temizlikte sabit olmayanlar silinir."""
    message = await db.get(TeamMessage, message_id)
    if message is None:
        raise HTTPException(status_code=404, detail="Mesaj bulunamadı")
    is_staff = current_user.role.value in _STAFF_ROLES
    if not is_staff and message.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bu mesajı düzenleme yetkin yok")
    message.content = payload.content
    message.edited_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(message)
    return _team_message_read(message)


@teams_router.post("/messages/{message_id}/pin", response_model=TeamMessageRead)
async def pin_team_message(
    message_id: int,
    payload: TeamMessagePin,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Ekip mesajını sabitle: 2 hafta / 1 ay / 2 ay veya elle tarih. Staff veya yazan kişi."""
    message = await db.get(TeamMessage, message_id)
    if message is None:
        raise HTTPException(status_code=404, detail="Mesaj bulunamadı")
    is_staff = current_user.role.value in _STAFF_ROLES
    if not is_staff and message.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bu mesajı sabitleme yetkin yok")
    now = datetime.now(timezone.utc)
    if payload.days is None and not payload.pinned_until:
        message.pinned_until = None
    elif payload.pinned_until:
        try:
            dt = datetime.fromisoformat(payload.pinned_until.replace("Z", "+00:00"))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="Geçersiz tarih biçimi") from exc
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        if dt <= now:
            raise HTTPException(status_code=400, detail="Sabitleme tarihi gelecekte olmalı")
        message.pinned_until = dt
    else:
        message.pinned_until = now + timedelta(days=int(payload.days or 14))
    await db.commit()
    await db.refresh(message)
    return _team_message_read(message)

