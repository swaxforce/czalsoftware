"""Kısa ömürlü sohbet, ödünç talepleri, bakım geçmişi ve pano istatistikleri."""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user, require_admin, require_admin_or_yetkili
from app.db.session import get_db
from app.models.audit_log import AuditLog
from app.models.category import Category
from app.models.chat import ChatMessage, LoanRequest, LoanStatus, MaintenanceLog
from app.models.equipment_assignment import EquipmentAssignment
from app.models.item import Item, ItemStatus
from app.models.stock_movement import StockMovement
from app.models.user import User
from app.schemas.chat import (
    ChatMessageCreate, ChatMessageRead, ChatRoomRead, LoanDecision,
    LoanRequestCreate, LoanRequestRead, MaintenanceCreate, MaintenanceRead,
)

# Sohbet haftalık döngüde: mesajlar her PAZARTESİ 00:00'da (UTC) silinir.
# Neden 7 günlük kayan pencere değil: kayan pencere "her mesajın kendi
# 7. gününde" ölür, yani kullanıcı her gün farklı bir mesajın kaybolduğunu
# görür ve sayaç anlamını yitirir. Haftalık sıfırlamada tüm sohbet tek
# anda, Pazartesi sabahı temizlenir; arayüzdeki geri sayım da o ana
# kadar işaret eder.
CHAT_WEEK_START_WEEKDAY = 0  # 0 = Pazartesi
CHAT_MAX_MESSAGES = 300

router = APIRouter(tags=["Club chat, loans, maintenance"])


def week_start(now: datetime | None = None) -> datetime:
    """Bu haftanın Pazartesi 00:00'ı (UTC) — sohbetin sıfırlandığı an.

    Pazartesi 00:00'dan hemen sonrası dahil: yani mesaj en fazla
    7 gün yaşar (geçen Pazartesi'den bu Pazartesi'ye kadar).
    """
    now = now or datetime.now(timezone.utc)
    start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    return start - timedelta(days=(start.weekday() - CHAT_WEEK_START_WEEKDAY) % 7)


def next_week_start(now: datetime | None = None) -> datetime:
    """Sıradaki Pazartesi 00:00'ı (UTC) — geri sayımın hedefi."""
    return week_start(now) + timedelta(days=7)


async def _purge_expired(db: AsyncSession, now: datetime | None = None) -> None:
    """Bu haftanın başından eski mesajları siler (her istekte temizlik)."""
    await db.execute(
        delete(ChatMessage).where(ChatMessage.created_at < week_start(now))
    )


async def _team_member_ids(db: AsyncSession, team_id: int) -> set[int]:
    """Ekip gorevlisi + gorev alanlar + mesaj yazanlar = ekip uyesi sayilir."""
    from app.models.club import TeamMessage, TeamTask

    assignees = await db.execute(select(TeamTask.assignee_id).where(TeamTask.team_id == team_id))
    speakers = await db.execute(select(TeamMessage.user_id).where(TeamMessage.team_id == team_id))
    ids = {t for t in assignees.scalars().all() if t is not None}
    ids |= {u for u in speakers.scalars().all() if u is not None}
    return ids


def _as_utc(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _loan_read(r: LoanRequest) -> LoanRequestRead:
    return LoanRequestRead(
        id=r.id, item_id=r.item_id,
        item_name=r.item.name if r.item else f"Ürün #{r.item_id}",
        user_id=r.user_id,
        user_name=(r.user.full_name or r.user.username) if r.user else "Üye",
        quantity=r.quantity, reason=r.reason, status=r.status,
        assignment_id=r.assignment_id, decided_by_id=r.decided_by_id,
        decision_note=r.decision_note, created_at=r.created_at, decided_at=r.decided_at,
    )


@router.get("/chat/rooms", response_model=list[ChatRoomRead])
async def list_chat_rooms(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Görülebilir sohbet odaları: kulüp geneli + ekipler."""
    from app.models.club import Team

    await _purge_expired(db)
    await db.commit()
    club_count = (
        await db.execute(select(func.count(ChatMessage.id)).where(ChatMessage.team_id.is_(None)))
    ).scalar_one()
    club_last = (
        await db.execute(
            select(func.max(ChatMessage.created_at)).where(ChatMessage.team_id.is_(None))
        )
    ).scalar_one()
    members = (
        await db.execute(select(func.count(User.id)).where(User.active == True))  # noqa: E712
    ).scalar_one()
    rooms = [ChatRoomRead(
        team_id=None, name="🌐 Kulüp Geneli", member_count=members,
        message_count=club_count, last_message_at=club_last,
    )]
    teams = (await db.execute(select(Team).order_by(Team.name))).scalars().all()
    for team in teams:
        count = (
            await db.execute(
                select(func.count(ChatMessage.id)).where(ChatMessage.team_id == team.id)
            )
        ).scalar_one()
        last = (
            await db.execute(
                select(func.max(ChatMessage.created_at)).where(ChatMessage.team_id == team.id)
            )
        ).scalar_one()
        member_ids = await _team_member_ids(db, team.id)
        rooms.append(ChatRoomRead(
            team_id=team.id, name=f"👥 {team.name}", member_count=len(member_ids) + 1,
            message_count=count, last_message_at=last,
        ))
    return rooms


@router.get("/chat/messages", response_model=list[ChatMessageRead])
async def list_chat_messages(
    team_id: int | None = Query(None, description="boşsa kulüp geneli"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Son mesajlar (eskiden yeniye). Haftalık pencere uygulanır (Pazartesi silinir)."""
    await _purge_expired(db)
    await db.commit()
    query = select(ChatMessage).order_by(ChatMessage.created_at.desc()).limit(CHAT_MAX_MESSAGES)
    query = query.where(
        ChatMessage.team_id.is_(None) if team_id is None else ChatMessage.team_id == team_id
    )
    rows = list((await db.execute(query)).scalars().all())
    rows.reverse()
    now = datetime.now(timezone.utc)
    # Geri sayım hedefi sıradaki Pazartesi — tüm mesajlar aynı anda ölür,
    # bu yüzden tek bir hedef hesaplanıp her mesaja atanır.
    reset_at = next_week_start(now)
    return [
        ChatMessageRead(
            id=m.id, user_id=m.user_id,
            user_name=(m.user.full_name or m.user.username) if m.user else "Üye",
            user_role=m.user.role.value if m.user else "junior",
            content=m.content, scope=m.scope, team_id=m.team_id,
            created_at=_as_utc(m.created_at),
            expires_in=max(0, int((reset_at - now).total_seconds())),
        )
        for m in rows
    ]



@router.post("/chat/messages", response_model=ChatMessageRead, status_code=status.HTTP_201_CREATED)
async def send_chat_message(
    payload: ChatMessageCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Mesaj gönderir; ekip sohbeti yalnız o ekibin üyelerine açıktır."""
    if payload.team_id is not None:
        allowed = await _team_member_ids(db, payload.team_id)
        if current_user.role.value not in ("admin", "senior") and current_user.id not in allowed:
            raise HTTPException(status_code=403, detail="Bu ekibin sohbetine erişimin yok")
    message = ChatMessage(
        team_id=payload.team_id, user_id=current_user.id, content=payload.content.strip(),
    )
    db.add(message)
    await db.commit()
    await db.refresh(message)
    return ChatMessageRead(
        id=message.id, user_id=current_user.id,
        user_name=current_user.full_name or current_user.username,
        user_role=current_user.role.value, content=message.content,
        scope=message.scope, team_id=message.team_id,
        created_at=_as_utc(message.created_at),
        expires_in=max(0, int((next_week_start() - datetime.now(timezone.utc)).total_seconds())),
    )


@router.delete("/chat/messages", status_code=status.HTTP_204_NO_CONTENT)
async def clear_chat(
    team_id: int | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    """Sohbeti temizler (admin). Haftalık pencere zaten Pazartesi otomatik siliyor."""
    if team_id is None:
        await db.execute(delete(ChatMessage).where(ChatMessage.team_id.is_(None)))
    else:
        await db.execute(delete(ChatMessage).where(ChatMessage.team_id == team_id))
    await db.commit()


# ── Ödünç talepleri ────────────────────────────────────────────────────────
@router.get("/loans", response_model=list[LoanRequestRead])
async def list_loan_requests(
    status_filter: LoanStatus | None = Query(None, alias="status"),
    mine: bool = Query(False, description="true: yalnızca kendi taleplerim"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Staff tüm talepleri görür; diğerleri yalnızca kendi talebini."""
    query = select(LoanRequest).order_by(LoanRequest.created_at.desc()).limit(200)
    if status_filter is not None:
        query = query.where(LoanRequest.status == status_filter)
    if mine or current_user.role.value not in ("admin", "senior"):
        query = query.where(LoanRequest.user_id == current_user.id)
    return [_loan_read(r) for r in (await db.execute(query)).scalars().all()]


@router.post("/loans", response_model=LoanRequestRead, status_code=status.HTTP_201_CREATED)
async def create_loan_request(
    payload: LoanRequestCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Üye ödünç ister; aynı ürün için bekleyen talebi varsa tekrar açılmaz."""
    item = await db.get(Item, payload.item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Ürün bulunamadı")
    if item.status in (ItemStatus.MAINTENANCE, ItemStatus.RETIRED):
        raise HTTPException(status_code=400, detail="Bu ürün şu an ödünç alınamaz")
    if item.quantity < payload.quantity:
        raise HTTPException(status_code=400, detail="Yeterli stok yok")
    existing = (await db.execute(
        select(LoanRequest).where(
            LoanRequest.item_id == payload.item_id,
            LoanRequest.user_id == current_user.id,
            LoanRequest.status == LoanStatus.PENDING,
        )
    )).scalars().first()
    if existing is not None:
        raise HTTPException(status_code=400, detail="Bu ürün için zaten bekleyen bir talebin var")
    request = LoanRequest(
        item_id=payload.item_id, user_id=current_user.id,
        quantity=payload.quantity, reason=payload.reason,
    )
    db.add(request)
    await db.commit()
    await db.refresh(request)
    return _loan_read(request)



@router.post("/loans/{loan_id}/approve", response_model=LoanRequestRead)
async def approve_loan(
    loan_id: int,
    payload: LoanDecision | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    """Talebi onayla: stok düşer ve zimmet kaydı oluşur."""
    request = await db.get(LoanRequest, loan_id)
    if request is None:
        raise HTTPException(status_code=404, detail="Talep bulunamadı")
    if request.status != LoanStatus.PENDING:
        raise HTTPException(status_code=400, detail="Bu talep zaten sonuçlanmış")
    item = (await db.execute(
        select(Item).where(Item.id == request.item_id).with_for_update()
    )).scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Ürün bulunamadı")
    if item.quantity < request.quantity:
        raise HTTPException(status_code=400, detail="Yeterli stok yok")
    if item.status in (ItemStatus.MAINTENANCE, ItemStatus.RETIRED):
        raise HTTPException(status_code=400, detail="Ürün bakımda veya kullanım dışı")
    item.quantity -= request.quantity
    item.status = ItemStatus.IN_USE if item.quantity == 0 else ItemStatus.AVAILABLE
    assignment = EquipmentAssignment(
        item_id=item.id, user_id=request.user_id, assigned_by_id=current_user.id,
        quantity=request.quantity, notes=f"Ödünç talebi #{request.id}",
    )
    db.add(assignment)
    await db.flush()
    request.status = LoanStatus.APPROVED
    request.assignment_id = assignment.id
    request.decided_by_id = current_user.id
    request.decision_note = payload.note if payload else None
    request.decided_at = datetime.now(timezone.utc)
    db.add(AuditLog(
        user_id=current_user.id, action="loan.approved", entity_type="loan_request",
        entity_id=request.id,
        details={"item_id": item.id, "user_id": request.user_id, "quantity": request.quantity},
    ))
    await db.commit()
    await db.refresh(request)
    return _loan_read(request)


@router.post("/loans/{loan_id}/reject", response_model=LoanRequestRead)
async def reject_loan(
    loan_id: int,
    payload: LoanDecision | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    """Talebi reddet; stok ve zimmet değişmez."""
    request = await db.get(LoanRequest, loan_id)
    if request is None:
        raise HTTPException(status_code=404, detail="Talep bulunamadı")
    if request.status != LoanStatus.PENDING:
        raise HTTPException(status_code=400, detail="Bu talep zaten sonuçlanmış")
    request.status = LoanStatus.REJECTED
    request.decided_by_id = current_user.id
    request.decision_note = payload.note if payload else None
    request.decided_at = datetime.now(timezone.utc)
    db.add(AuditLog(
        user_id=current_user.id, action="loan.rejected", entity_type="loan_request",
        entity_id=request.id, details={"item_id": request.item_id, "user_id": request.user_id},
    ))
    await db.commit()
    await db.refresh(request)
    return _loan_read(request)


@router.post("/loans/{loan_id}/cancel", response_model=LoanRequestRead)
async def cancel_loan(
    loan_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Talebi sahibi kendi iptal eder (onaylanmışsa iptal edilemez)."""
    request = await db.get(LoanRequest, loan_id)
    if request is None:
        raise HTTPException(status_code=404, detail="Talep bulunamadı")
    if request.user_id != current_user.id and current_user.role.value not in ("admin", "senior"):
        raise HTTPException(status_code=403, detail="Bu talebi iptal edemezsin")
    if request.status != LoanStatus.PENDING:
        raise HTTPException(status_code=400, detail="Yalnızca bekleyen talepler iptal edilebilir")
    request.status = LoanStatus.CANCELLED
    request.decided_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(request)
    return _loan_read(request)



# ── Bakım / arıza geçmişi ──────────────────────────────────────────────────
@router.get("/maintenance", response_model=list[MaintenanceRead])
async def list_maintenance(
    item_id: int | None = Query(None, ge=1),
    only_open: bool = Query(False, description="true: sadece çözülmemişler"),
    due_soon: bool = Query(False, description="true: hatırlatıcısı yaklaşanlar"),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    """Arıza/bakım geçmişi. Her rol görebilir (şeffaflık)."""
    query = select(MaintenanceLog).order_by(MaintenanceLog.created_at.desc()).limit(200)
    if item_id is not None:
        query = query.where(MaintenanceLog.item_id == item_id)
    if only_open:
        query = query.where(MaintenanceLog.resolved.is_(False))
    if due_soon:
        soon = datetime.now(timezone.utc) + timedelta(days=30)
        query = query.where(
            MaintenanceLog.next_service_at.is_not(None),
            MaintenanceLog.next_service_at <= soon,
        )
    rows = (await db.execute(query)).scalars().all()
    return [
        MaintenanceRead(
            id=r.id, item_id=r.item_id, item_name=r.item.name if r.item else f"Ürün #{r.item_id}",
            kind=r.kind, description=r.description, cost=r.cost, resolved=r.resolved,
            resolved_at=r.resolved_at, next_service_at=r.next_service_at,
            created_by_id=r.created_by_id,
            created_by_name=(r.created_by.full_name or r.created_by.username) if r.created_by else None,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.post("/maintenance", response_model=MaintenanceRead, status_code=status.HTTP_201_CREATED)
async def create_maintenance(
    payload: MaintenanceCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    """Arıza kaydı açar. Çözülmediyse ürün "bakımda" durumuna alınır."""
    item = await db.get(Item, payload.item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Ürün bulunamadı")
    due = payload.next_service_at or payload.due_date
    next_service = None
    if due:
        next_service = datetime.fromisoformat(due.replace("Z", "+00:00"))
        if next_service.tzinfo is None:
            next_service = next_service.replace(tzinfo=timezone.utc)
    log = MaintenanceLog(
        item_id=item.id, kind=payload.kind, description=payload.description,
        cost=payload.cost, resolved=payload.resolved, created_by_id=current_user.id,
        next_service_at=next_service,
    )
    if not log.resolved and item.status != ItemStatus.RETIRED:
        item.status = ItemStatus.MAINTENANCE
    db.add(log)
    db.add(AuditLog(
        user_id=current_user.id, action="maintenance.created", entity_type="item",
        entity_id=item.id, details={"kind": log.kind.value, "resolved": log.resolved},
    ))
    await db.commit()
    await db.refresh(log)
    return MaintenanceRead(
        id=log.id, item_id=item.id, item_name=item.name, kind=log.kind,
        description=log.description, cost=log.cost, resolved=log.resolved,
        next_service_at=log.next_service_at, created_by_id=current_user.id,
        created_by_name=current_user.full_name or current_user.username,
        created_at=log.created_at,
    )


@router.post("/maintenance/{log_id}/resolve", response_model=MaintenanceRead)
async def resolve_maintenance(
    log_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    """Bakımı kapat: başka açık kayıt yoksa ürün tekrar kullanıma hazır olur."""
    log = await db.get(MaintenanceLog, log_id)
    if log is None:
        raise HTTPException(status_code=404, detail="Bakım kaydı bulunamadı")
    if log.resolved:
        raise HTTPException(status_code=400, detail="Bu kayıt zaten çözülmüş")
    log.resolved = True
    log.resolved_at = datetime.now(timezone.utc)
    item = await db.get(Item, log.item_id)
    if item is not None and item.status == ItemStatus.MAINTENANCE:
        other_open = (await db.execute(
            select(func.count(MaintenanceLog.id)).where(
                MaintenanceLog.item_id == item.id,
                MaintenanceLog.resolved.is_(False),
                MaintenanceLog.id != log.id,
            )
        )).scalar_one()
        if not other_open:
            item.status = ItemStatus.AVAILABLE if item.quantity > 0 else ItemStatus.IN_USE
    db.add(AuditLog(
        user_id=current_user.id, action="maintenance.resolved", entity_type="item",
        entity_id=log.item_id, details={"log_id": log.id},
    ))
    await db.commit()
    await db.refresh(log)
    return MaintenanceRead(
        id=log.id, item_id=log.item_id,
        item_name=log.item.name if log.item else f"Ürün #{log.item_id}",
        kind=log.kind, description=log.description, cost=log.cost, resolved=True,
        resolved_at=log.resolved_at, next_service_at=log.next_service_at,
        created_by_id=log.created_by_id, created_at=log.created_at,
    )



# ── Pano istatistikleri ────────────────────────────────────────────────────
@router.get("/stats/overview")
async def dashboard_stats(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    """Genel görünüm grafiği için özet veriler (tüm roller açık)."""

    async def count_of(stmt) -> int:
        return int((await db.execute(stmt)).scalar_one() or 0)

    totals = {
        "items": await count_of(
            select(func.count(Item.id)).where(Item.status != ItemStatus.RETIRED)
        ),
        "quantity": await count_of(select(func.coalesce(func.sum(Item.quantity), 0))),
        "active_loans": await count_of(
            select(func.count(EquipmentAssignment.id))
            .where(EquipmentAssignment.returned_at.is_(None))
        ),
        "members": await count_of(
            select(func.count(User.id)).where(User.active == True)  # noqa: E712
        ),
        "pending_loans": await count_of(
            select(func.count(LoanRequest.id)).where(LoanRequest.status == LoanStatus.PENDING)
        ),
        "open_maintenance": await count_of(
            select(func.count(MaintenanceLog.id)).where(MaintenanceLog.resolved.is_(False))
        ),
        "low_stock": await count_of(
            select(func.count(Item.id)).where(Item.quantity <= Item.min_quantity)
        ),
    }

    # Kategori dağılımı (en çok adet üstte)
    cat_rows = (await db.execute(
        select(Category.name, func.coalesce(func.sum(Item.quantity), 0), func.count(Item.id))
        .join(Item, Item.category_id == Category.id, isouter=True)
        .group_by(Category.name)
        .order_by(func.coalesce(func.sum(Item.quantity), 0).desc())
    )).all()
    by_category = [
        {"name": r[0] or "Kategorisiz", "quantity": int(r[1] or 0), "items": int(r[2] or 0)}
        for r in cat_rows
    ]

    # En çok zimmetlenen ürünler
    top_rows = (await db.execute(
        select(Item.name, func.count(EquipmentAssignment.id))
        .join(EquipmentAssignment, EquipmentAssignment.item_id == Item.id)
        .group_by(Item.name)
        .order_by(func.count(EquipmentAssignment.id).desc())
        .limit(6)
    )).all()
    most_assigned = [{"name": r[0], "count": int(r[1])} for r in top_rows]

    # Aylık stok hareketleri (son 6 ay)
    #
    # NOT: strftime() YALNIZCA SQLite'ta vardır; canlı veritabanı PostgreSQL
    # olduğu için burada dialect'e göre fonksiyon seçiliyor. Daha önce burada
    # strftime sabit yazılıydı ve canlıda şu hata patlıyordu:
    #   function strftime(character varying, timestamp) does not exist
    # (SQLite'a özgü bir fonksiyon olduğu için testler geçiyor, canlı patlıyordu.)
    dialect = db.bind.dialect.name if db.bind is not None else ""
    month_expr = (
        func.to_char(StockMovement.timestamp, "YYYY-MM")
        if dialect == "postgresql"
        else func.strftime("%Y-%m", StockMovement.timestamp)
    )
    # Önce YENİŞTEN ESKİYE sırala + 6 al, sonra ters çevir: aksi halde
    # artan sıralama + LIMIT 6 en ESKİ 6 ayı getirirdi ("son 6 ay" değil).
    month_rows_desc = (await db.execute(
        select(
            month_expr.label("month"),
            func.count(StockMovement.id),
        ).group_by(month_expr).order_by(month_expr.desc()).limit(6)
    )).all()
    monthly_movements = [
        {"month": r[0], "count": int(r[1])} for r in reversed(month_rows_desc) if r[0]
    ]

    return {
        "totals": totals,
        "by_category": by_category,
        "most_assigned": most_assigned,
        "monthly_movements": monthly_movements,
    }

