"""Kısa ömürlü sohbet, ödünç talepleri, bakım geçmişi ve pano istatistikleri."""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import joinedload
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user, require_admin, require_admin_or_yetkili
from app.db.session import get_db
from app.models.audit_log import AuditLog
from app.models.category import Category
from app.models.chat import (
    ChatMessage, LoanRequest, LoanStatus, MaintenanceLog, TeamMember,
)
from app.models.private_message import PrivateMessage
from app.models.equipment_assignment import EquipmentAssignment
from app.models.item import Item, ItemStatus
from app.models.stock_movement import StockMovement
from app.models.user import User
from app.schemas.chat import (
    ChatMessageCreate, ChatMessagePin, ChatMessageRead, ChatMessageUpdate,
    ChatRoomRead, LoanDecision, LoanRequestCreate, LoanRequestRead,
    MaintenanceCreate, MaintenanceRead,
    PrivateConversationRead, PrivateMessageCreate, PrivateMessageRead,
)

# Sohbet haftalık döngüde: mesajlar her PAZARTESİ 00:00'da (UTC) silinir.
# Neden 7 günlük kayan pencere değil: kayan pencere "her mesajın kendi
# 7. gününde" ölür, yani kullanıcı her gün farklı bir mesajın kaybolduğunu
# görür ve sayaç anlamını yitirir. Haftalık sıfırlamada tüm sohbet tek
# anda, Pazartesi sabahı temizlenir; arayüzdeki geri sayım da o ana
# kadar işaret eder.
CHAT_WEEK_START_WEEKDAY = 0  # 0 = Pazartesi
CHAT_MAX_MESSAGES = 300

# ── Özel sohbet (DM) depolama sınırı ────────────────────────────────────
# Neon ücretsiz planın depolama payı sınırlı; kişiler arası konuşma
# HAFTALIK SİLİNMEDİĞİ için sınırsız büyüyebilir. Sınır: diyaloğun en fazla
# bu kadar mesajı tutulur; aşılan EN ESKİ mesajlar silinir (en yeniler
# kalır). Arayüz, sayı eşiğe yaklaşınca üstte uyarı şeridi gösterir ve
# kullanıcı isterse diyaloğu baştan temizleyebilir (`DELETE .../private/{id}`).
PRIVATE_DIALOG_LIMIT = 200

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
    """Bu haftanın başından eski mesajları siler (her istekte temizlik).

    ÖNEMLİ: Sabitlenmiş mesajlar (pinned_until) silinmez. Sabitleme
    tarihi geçmişse artık normal mesaj gibi davranır ve bir sonraki
    temizlikte uçar. Böylece "duyuru" 2 hafta/1 ay/2 ay tutulabilir,
    süresi dolunca kendiliğinden temizlenir.
    """
    now = now or datetime.now(timezone.utc)
    simdi = now if now.tzinfo else now.replace(tzinfo=timezone.utc)
    await db.execute(
        delete(ChatMessage).where(
            ChatMessage.created_at < week_start(simdi),
            # Sabitli mesajlar korunur.
            (ChatMessage.pinned_until.is_(None)) | (ChatMessage.pinned_until <= simdi),
        )
    )


async def _team_member_ids(db: AsyncSession, team_id: int) -> set[int]:
    """Ekip ÜYELERİNİN id listesi (artık dolaylı hesaplanmıyor).

    ÖNCEKİ DAVRANIŞ GÜVENLİK AÇIĞIYDI: üyelik "kim görev aldı / kim
    mesaj yazdı" diye çözülüyordu. Böylece (a) ekipte olmayan biri
    sohbete bir kez yazarak kendini üye yapabiliyor, (b) ekip üyeleri
    kim oldukları belli olmadığı için 'üyelik' her seferinde değişiyor,
    (c) "yalnızca o ekipteki kişiler görsün" kuralı hiçbir zaman
    garanti edilemiyordu. Artık üyelik `team_members` tablosunda AÇIKÇA
    tutulur.
    """
    from app.models.chat import TeamMember

    rows = await db.execute(
        select(TeamMember.user_id).where(TeamMember.team_id == team_id)
    )
    return {r for r in rows.scalars().all() if r is not None}


def _is_staff(user: User) -> bool:
    return user.role.value in ("admin", "senior")


def _owns_message(message: ChatMessage, viewer: User) -> bool:
    """Bu mesajı gören kişi kurucu (`is_owner`) mı?

    Kurucu koruması: kimse kurucunun mesajını düzenleyemez, silemez veya
    sabitleyemez — hatta BAŞKA BİR ADMIN bile. Kullanıcı yönetiminde aynı
    kural zaten var (`auth.py`: "Kurucu hesabı başka bir yönetici tarafından
    değiştirilemez"); sohbette ise `can_modify = staff` olduğu için bu boşluk
    vardı. Kurucunun kendi mesajı yine kendi tarafından yönetilebilir.
    """
    author = message.user
    return bool(author is not None and getattr(author, "is_owner", False))


def _may_touch_message(message: ChatMessage, viewer: User) -> bool:
    """Mesajı düzenleme/silme/sabitleme yetkisi (staff VEYA yazan kişi)."""
    if _owns_message(message, viewer):
        # Kurucunun mesajına yalnızca kurucu dokunabilir.
        return message.user_id == viewer.id
    return _is_staff(viewer) or message.user_id == viewer.id


async def _require_team_access(
    db: AsyncSession, team_id: int, user: User
) -> set[int]:
    """Ekip sohbetine/panosuna erişimi doğrular; erişim yoksa 403 fırlatır.

    Kural: ekibin ÜYESİ veya staff (admin/senior) olmak gerekir.
    """
    from app.models.club import Team

    if await db.get(Team, team_id) is None:
        raise HTTPException(status_code=404, detail="Ekip bulunamadı")
    members = await _team_member_ids(db, team_id)
    if _is_staff(user) or user.id in members:
        return members
    raise HTTPException(
        status_code=403, detail="Bu ekibin sohbetine erişimin yok"
    )


def _message_read(
    m: ChatMessage,
    now: datetime,
    reset_at: datetime,
    viewer: User,
    viewer_is_staff: bool,
) -> ChatMessageRead:
    """ChatMessage -> API ciktisi.

    `can_modify` / `can_pin` SUNUCUDA hesaplanir: arayuz dugmeleri
    yetkisiz durumda hic gosterilmez (yalnizca gizlemek yerine sunucu
    karar verir).
    """
    # NOT: SQLite `pinned_until`'i tz-siz doner. Dogrudan `now` ile
    # karsilastirinak "can't compare offset-naive and offset-aware" hatasi
    # aliriz; `_as_utc` ile her ikisini de UTC'ye ceviriyoruz.
    raw_pin = _as_utc(m.pinned_until) if m.pinned_until else None
    pinned = raw_pin is not None and raw_pin > now
    # Düzenleme/silme/sabitleme düğmeleri SUNUCUDA hesaplanır. Kurucunun
    # mesajı için `can_modify=False` gelir: arayüz düğmeleri hiç çizmez
    # (gizlemekle yetinmek yerine yetkiyi sunucu karar verir).
    may_touch = _may_touch_message(m, viewer)
    return ChatMessageRead(
        id=m.id,
        user_id=m.user_id,
        user_name=(m.user.full_name or m.user.username) if m.user else "Üye",
        user_role=m.user.role.value if m.user else "junior",
        content=m.content,
        scope=m.scope,
        team_id=m.team_id,
        created_at=_as_utc(m.created_at),
        expires_in=max(0, int((reset_at - now).total_seconds())),
        pinned=pinned,
        pinned_until=raw_pin,
        edited=m.edited_at is not None,
        can_modify=may_touch,
        can_pin=may_touch,
    )


def _as_utc(value: datetime) -> datetime:
    """Naive datetime'ı UTC kabul eder.

    SQLite ve PostgreSQL arasında fark var: SQLite `created_at`'i
    tz'siz döner. Karşılaştırma/arithmetic yapmadan önce hepsini
    tz-aware yapıyoruz, aksi halde "can't compare offset-naive and
    offset-aware" hatası alıyoruz.
    """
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
    """Görülebilir sohbet odaları: kulüp geneli + ekipler.

    Ekip odası, kullanıcı o ekibin ÜYESİ değilse `can_access=false` olarak
    listelenir (arayüz "ekibe katıl" düğmesi gösterir) ve mesaj sayısı
    sıfır görünür. Böylece "yalnızca o ekipteki kişiler görsün" kuralı
    hem arayüzde hem de veri düzeyinde uygulanır.
    """
    from app.models.chat import TeamMember
    from app.models.club import Team

    await _purge_expired(db)
    await db.commit()
    simdi = datetime.now(timezone.utc)

    club_count = (
        await db.execute(select(func.count(ChatMessage.id)).where(ChatMessage.team_id.is_(None)))
    ).scalar_one()
    club_last = (
        await db.execute(
            select(func.max(ChatMessage.created_at)).where(ChatMessage.team_id.is_(None))
        )
    ).scalar_one()
    club_pinned = (
        await db.execute(
            select(func.count(ChatMessage.id)).where(
                ChatMessage.team_id.is_(None),
                ChatMessage.pinned_until.isnot(None),
                ChatMessage.pinned_until > simdi,
            )
        )
    ).scalar_one()
    uye_sayisi = (
        await db.execute(select(func.count(User.id)).where(User.active == True))  # noqa: E712
    ).scalar_one()

    rooms = [ChatRoomRead(
        team_id=None, name="🌐 Kulüp Geneli", member_count=uye_sayisi,
        message_count=club_count, pinned_count=club_pinned, last_message_at=club_last,
        can_access=True, is_member=False,
    )]

    benim = set(
        (await db.execute(
            select(TeamMember.team_id).where(TeamMember.user_id == current_user.id)
        )).scalars().all()
    )
    staff = _is_staff(current_user)

    for team in (await db.execute(select(Team).order_by(Team.name))).scalars().all():
        uye_ids = await _team_member_ids(db, team.id)
        erisim = staff or current_user.id in uye_ids
        count = last = pinned = 0
        if erisim:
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
            pinned = (
                await db.execute(
                    select(func.count(ChatMessage.id)).where(
                        ChatMessage.team_id == team.id,
                        ChatMessage.pinned_until.isnot(None),
                        ChatMessage.pinned_until > simdi,
                    )
                )
            ).scalar_one()
        rooms.append(ChatRoomRead(
            team_id=team.id, name=f"👥 {team.name}",
            member_count=len(uye_ids),
            message_count=count, pinned_count=pinned, last_message_at=last,
            can_access=erisim, is_member=current_user.id in uye_ids,
        ))
    return rooms


@router.get("/chat/messages", response_model=list[ChatMessageRead])
async def list_chat_messages(
    team_id: int | None = Query(None, description="boşsa kulüp geneli"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Son mesajlar (eskiden yeniye).

    Ekip sohbeti yalnızca üye/staff'a açıktır; üye olmayan istek 403 alır.
    Sabit mesajlar en üstte, kronolojik sırayla listelenir.
    """
    await _purge_expired(db)
    await db.commit()

    if team_id is not None:
        await _require_team_access(db, team_id, current_user)

    now = datetime.now(timezone.utc)
    # Geri sayım hedefi sıradaki Pazartesi — tüm mesajlar aynı anda ölür,
    # bu yüzden tek hedef hesaplanıp her mesaja atanır.
    reset_at = next_week_start(now)

    query = select(ChatMessage).where(
        ChatMessage.team_id.is_(None) if team_id is None
        else ChatMessage.team_id == team_id
    )
    rows = list((await db.execute(query)).scalars().all())
    staff = _is_staff(current_user)

    def sabit_mi(m: ChatMessage) -> bool:
        # SQLite `pinned_until`'i tz-siz döner; karşılaştırmadan önce UTC.
        return (_as_utc(m.pinned_until) if m.pinned_until else None) is not None \
            and _as_utc(m.pinned_until) > now

    sabitler = sorted(
        (m for m in rows if sabit_mi(m)), key=lambda m: m.pinned_until or now
    )
    normaller = sorted(
        (m for m in rows if not sabit_mi(m)), key=lambda m: m.created_at
    )
    sirali = (sabitler + normaller)[-CHAT_MAX_MESSAGES:]
    return [_message_read(m, now, reset_at, current_user, staff) for m in sirali]


@router.post("/chat/messages", response_model=ChatMessageRead, status_code=status.HTTP_201_CREATED)
async def send_chat_message(
    payload: ChatMessageCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Mesaj gönderir; ekip sohbeti yalnız o ekibin üyelerine açıktır."""
    if payload.team_id is not None:
        await _require_team_access(db, payload.team_id, current_user)

    message = ChatMessage(
        team_id=payload.team_id,
        user_id=current_user.id,
        content=payload.content.strip(),
    )
    db.add(message)
    await db.commit()
    await db.refresh(message)
    now = datetime.now(timezone.utc)
    return _message_read(
        message, now, next_week_start(now), current_user, _is_staff(current_user)
    )


@router.patch("/chat/messages/{message_id}", response_model=ChatMessageRead)
async def edit_chat_message(
    message_id: int,
    payload: ChatMessageUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Mesajı düzenler. Yazan kişi veya staff düzenleyebilir.

    "Yanlış mesaj attım" düzeltmesi için gerekli: içerik değişir, "düzenlendi"
    rozeti gösterilir.

    KURUCU KORUMASI: kurucunun mesajına yalnızca kurucu dokunabilir; başka
    bir admin/senior 403 alır (kullanıcı yönetimindeki owner kuralıyla aynı).
    """
    message = await db.get(ChatMessage, message_id)
    if message is None:
        raise HTTPException(status_code=404, detail="Mesaj bulunamadı")
    if not _may_touch_message(message, current_user):
        raise HTTPException(status_code=403, detail="Bu mesajı düzenleme yetkin yok")

    yeni = payload.content.strip()
    if not yeni:
        raise HTTPException(status_code=400, detail="Mesaj boş olamaz")
    message.content = yeni
    message.edited_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(message)
    now = datetime.now(timezone.utc)
    return _message_read(
        message, now, next_week_start(now), current_user, _is_staff(current_user)
    )


@router.post("/chat/messages/{message_id}/pin", response_model=ChatMessageRead)
async def pin_chat_message(
    message_id: int,
    payload: ChatMessagePin,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Mesajı belirtilen tarihe kadar sabitler (veya sabitlemeyi kaldırır).

    Yetki: yazan kişi veya staff. Sabitlenen mesaj haftalık temizlikten
    korunur. `days` (2 hafta / 1 ay / 2 ay) veya elle `pinned_until`.
    Kurucunun mesajını başkası sabitleyemez (owner koruması).
    """
    message = await db.get(ChatMessage, message_id)
    if message is None:
        raise HTTPException(status_code=404, detail="Mesaj bulunamadı")
    if not _may_touch_message(message, current_user):
        raise HTTPException(status_code=403, detail="Bu mesajı sabitleme yetkin yok")

    if payload.days is None and payload.pinned_until is None:
        message.pinned_until = None
        message.pinned_by_id = None
    elif payload.pinned_until:
        try:
            hedef = datetime.fromisoformat(payload.pinned_until.replace("Z", "+00:00"))
        except ValueError as exc:
            raise HTTPException(
                status_code=400, detail="Geçersiz tarih (ISO 8601 bekleniyor)"
            ) from exc
        if hedef.tzinfo is None:
            hedef = hedef.replace(tzinfo=timezone.utc)
        if hedef <= datetime.now(timezone.utc):
            raise HTTPException(
                status_code=400, detail="Sabitleme tarihi gelecekte olmalı"
            )
        message.pinned_until = hedef
        message.pinned_by_id = current_user.id
    else:
        message.pinned_until = (
            datetime.now(timezone.utc) + timedelta(days=payload.days)
        )
        message.pinned_by_id = current_user.id

    await db.commit()
    await db.refresh(message)
    now = datetime.now(timezone.utc)
    return _message_read(
        message, now, next_week_start(now), current_user, _is_staff(current_user)
    )


@router.delete("/chat/messages/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_chat_message(
    message_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Tek mesajı siler (yanlış mesaj düzeltmesi).

    Yetki: yazan kişi kendi mesajını, staff her mesajı silebilir.

    KURUCU KORUMASI: kurucunun mesajı yalnızca kurucu tarafından silinebilir.
    """
    message = await db.get(ChatMessage, message_id)
    if message is None:
        raise HTTPException(status_code=404, detail="Mesaj bulunamadı")
    if not _may_touch_message(message, current_user):
        raise HTTPException(status_code=403, detail="Bu mesajı silme yetkin yok")
    await db.delete(message)
    await db.commit()


@router.delete("/chat/messages", status_code=status.HTTP_204_NO_CONTENT)
async def clear_chat(
    team_id: int | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    """Sohbeti topluca temizler (admin).

    SABİTLİ MESAJLAR SİLİNMEZ — sabitlemenin anlamı budur. Bir duyuruyu
    toplu temizlikten korumak isterseniz önce sabitini kaldırmanız yeter.

    KURUCU KORUMASI: kurucunun (`is_owner`) mesajları toplu temizlikte de
    korunur — "kimse benim hiçbirşeyimi değiştiremesin" kuralının istisnasız
    uygulanması. Kurucu kendi toplu temizliğini yaparsa onun mesajları da
    normal akışta silinir (sabitlenmemişse).
    """
    simdi = datetime.now(timezone.utc)
    korunur = (
        ChatMessage.pinned_until.isnot(None) & (ChatMessage.pinned_until > simdi)
    )
    # Kurucu yazan mesajlar, temizleyen kurucu değilse korunur.
    if not current_user.is_owner:
        kurucu_ids = select(User.id).where(User.is_owner == True)  # noqa: E712
        korunur = korunur | ChatMessage.user_id.in_(kurucu_ids)
    if team_id is None:
        await db.execute(
            delete(ChatMessage).where(ChatMessage.team_id.is_(None), ~korunur)
        )
    else:
        await db.execute(
            delete(ChatMessage).where(ChatMessage.team_id == team_id, ~korunur)
        )
    await db.commit()


# ── Özel sohbet (kişiler arası DM) ──────────────────────────────────────
# Kural: yalnizca GONDEREN ve ALICI gorur (staff dahil kimse degil).
# Kulup sohbetinin haftalik supurgesi BURAYA DOKUNMAZ: ozel mesaj
# gecmisidir, silinmez.
def _private_read(m, viewer: User) -> PrivateMessageRead:
    """PrivateMessage -> API ciktisi (is_mine ve gonderen bilgisi hesaplanir)."""
    sender = m.sender
    return PrivateMessageRead(
        id=m.id,
        sender_id=m.sender_id,
        recipient_id=m.recipient_id,
        content=m.content,
        created_at=_as_utc(m.created_at),
        read_at=_as_utc(m.read_at) if m.read_at else None,
        is_mine=m.sender_id == viewer.id,
        sender_name=(sender.full_name or sender.username) if sender else "Üye",
        sender_role=sender.role.value if sender else "junior",
    )


async def _get_dialog_partner(db: AsyncSession, other_user_id: int, current_user: User) -> User:
    """Konuşma karşısındaki kullanıcıyı bulur; yoksa 404, kendiyse 400."""
    if other_user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Kendinle mesajlaşamazsın")
    other = await db.get(User, other_user_id)
    if other is None or not other.active:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    return other


async def _trim_private_dialog(db: AsyncSession, a: int, b: int) -> int:
    """İki kişi arasındaki diyaloğu `PRIVATE_DIALOG_LIMIT` içinde tutar.

    Aşarsa EN ESKİ mesajlar silinir (yeni kayıp yaşanmaz). Özel sohbette
    sabitleme YOKTUR; dolayısıyla bu süpürme hiçbir "kalıcı" kaydı vurmaz.

    Dönüş: silinen mesaj sayısı (log/tests için).
    """
    ids = (
        await db.execute(
            select(PrivateMessage.id)
            .where(
                ((PrivateMessage.sender_id == a) & (PrivateMessage.recipient_id == b))
                | ((PrivateMessage.sender_id == b) & (PrivateMessage.recipient_id == a))
            )
            .order_by(PrivateMessage.created_at.asc(), PrivateMessage.id.asc())
        )
    ).scalars().all()
    fazla = len(ids) - PRIVATE_DIALOG_LIMIT
    if fazla <= 0:
        return 0
    await db.execute(
        delete(PrivateMessage).where(PrivateMessage.id.in_(list(ids[:fazla])))
    )
    return fazla


@router.get("/chat/private/conversations", response_model=list[PrivateConversationRead])
async def list_private_conversations(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Kişilerle mevcut konuşmalar (son mesaj + okunmamış sayısı).

    Hic mesajlasmamis kisiler bu ucta gorunmez; arayuz onlar icin
    `/auth/directory` (uye dizini) listesini kullanir.
    """
    rows = (
        await db.execute(
            select(PrivateMessage)
            .options(
                joinedload(PrivateMessage.sender),
                joinedload(PrivateMessage.recipient),
            )
            .where(
                (PrivateMessage.sender_id == current_user.id)
                | (PrivateMessage.recipient_id == current_user.id)
            )
            .order_by(PrivateMessage.created_at.desc())
        )
    ).scalars().all()

    conversations: list[PrivateConversationRead] = []
    seen: set[int] = set()
    for m in rows:
        other_id = m.recipient_id if m.sender_id == current_user.id else m.sender_id
        if other_id in seen:
            continue
        seen.add(other_id)
        other = m.sender if m.sender_id != current_user.id else m.recipient
        # Okunmamış: karşı tarafın bana yazdıklarından `read_at` NULL olanlar.
        unread = (
            await db.execute(
                select(func.count(PrivateMessage.id)).where(
                    PrivateMessage.sender_id == other_id,
                    PrivateMessage.recipient_id == current_user.id,
                    PrivateMessage.read_at.is_(None),
                )
            )
        ).scalar_one()
        conversations.append(PrivateConversationRead(
            user_id=other_id,
            user_name=(other.full_name or other.username) if other else "Üye",
            user_role=other.role.value if other else "junior",
            avatar_url=other.avatar_url if other else None,
            # `rows` en yeniden eskiye: ilk gorulen = son mesaj.
            last_message=m.content,
            last_at=_as_utc(m.created_at),
            unread_count=int(unread),
            # Karşı tarafın en son okuduğu an (benden yazdıklarım ✓✓ mi?).
            last_read_at=(_as_utc(m.read_at) if m.read_at else None)
            if m.sender_id == current_user.id else None,
        ))
    return conversations


@router.get("/chat/private/{other_user_id}", response_model=list[PrivateMessageRead])
async def list_private_messages(
    other_user_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """İki kişi arasındaki mesajları döndürür ve okundu işaretler.

    Okundu işareti BU uçta yapılır (alıcı mesajları görüntüleyince):
    `sender_id = karşı taraf AND recipient_id = ben AND read_at IS NULL`
    satırları güncellenir. Böylece rozet panel açılınca kendiliğinden düşer.
    """
    await _get_dialog_partner(db, other_user_id, current_user)

    await db.execute(
        update(PrivateMessage)
        .where(
            PrivateMessage.sender_id == other_user_id,
            PrivateMessage.recipient_id == current_user.id,
            PrivateMessage.read_at.is_(None),
        )
        .values(read_at=datetime.now(timezone.utc))
    )
    await db.commit()

    rows = (
        await db.execute(
            select(PrivateMessage)
            .options(joinedload(PrivateMessage.sender))
            .where(
                ((PrivateMessage.sender_id == current_user.id)
                 & (PrivateMessage.recipient_id == other_user_id))
                | ((PrivateMessage.sender_id == other_user_id)
                   & (PrivateMessage.recipient_id == current_user.id))
            )
            .order_by(PrivateMessage.created_at)
        )
    ).scalars().all()
    return [_private_read(m, current_user) for m in rows]


@router.post(
    "/chat/private/{other_user_id}",
    response_model=PrivateMessageRead,
    status_code=status.HTTP_201_CREATED,
)
async def send_private_message(
    other_user_id: int,
    payload: PrivateMessageCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Kişiler arası özel mesaj gönderir.

    Gönderimden sonra diyalog `PRIVATE_DIALOG_LIMIT` içinde tutulur
    (aşarsa en eskiler silinir — bkz. `_trim_private_dialog`).
    """
    await _get_dialog_partner(db, other_user_id, current_user)

    message = PrivateMessage(
        sender_id=current_user.id,
        recipient_id=other_user_id,
        content=payload.content.strip(),
    )
    db.add(message)
    await db.flush()
    await _trim_private_dialog(db, current_user.id, other_user_id)
    await db.commit()
    await db.refresh(message)
    # Gönderen zaten belli (ben); ilişkilendirmeyi elle kurup lazy load'ı
    # (MissingGreenlet) engelliyoruz.
    message.sender = current_user
    return _private_read(message, current_user)


@router.delete("/chat/private/{other_user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def clear_private_dialog(
    other_user_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Benim bu kişiyle diyaloğumu siler (yalnızca bu iki kişinin mesajları).

    Yetki: sorgu doğrudan `ben gonderdim VEYA bana geldi` ile sınırlıdır;
    üçüncü bir kişinin mesajı bu filtreye hiç girmez, silinemez.
    """
    await _get_dialog_partner(db, other_user_id, current_user)
    await db.execute(
        delete(PrivateMessage).where(
            ((PrivateMessage.sender_id == current_user.id)
             & (PrivateMessage.recipient_id == other_user_id))
            | ((PrivateMessage.sender_id == other_user_id)
               & (PrivateMessage.recipient_id == current_user.id))
        )
    )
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
    if item is None or item.archived_at is not None:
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
        select(Item).where(Item.id == request.item_id, Item.archived_at.is_(None)).with_for_update()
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
    if item is None or item.archived_at is not None:
        raise HTTPException(status_code=404, detail="Ürün bulunamadı")
    due = payload.next_service_at or payload.due_date
    next_service = None
    if due:
        try:
            next_service = datetime.fromisoformat(due.replace("Z", "+00:00"))
        except ValueError as exc:
            raise HTTPException(
                status_code=400, detail="Geçersiz tarih biçimi (ISO 8601 bekleniyor)"
            ) from exc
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
            select(func.count(Item.id)).where(
                Item.status != ItemStatus.RETIRED, Item.archived_at.is_(None)
            )
        ),
        "quantity": await count_of(
            select(func.coalesce(func.sum(Item.quantity), 0)).where(Item.archived_at.is_(None))
        ),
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
            select(func.count(Item.id)).where(
                Item.quantity <= Item.min_quantity, Item.archived_at.is_(None)
            )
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

