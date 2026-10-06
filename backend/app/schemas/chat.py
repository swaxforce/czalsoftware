"""Yeni modül şemaları: kısa ömürlü sohbet, ödünç talebi, bakım geçmişi."""
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field, model_validator

from app.models.chat import LoanStatus, MaintenanceKind


class ChatMessageCreate(BaseModel):
    """Mesaj gövdesi. team_id verilmezse kulüp geneli sohbete düşer."""

    content: str = Field(..., min_length=1, max_length=500)
    team_id: Optional[int] = Field(None, ge=1)


class ChatMessageRead(BaseModel):
    id: int
    user_id: int
    user_name: str
    user_role: str
    content: str
    scope: str
    team_id: Optional[int] = None
    created_at: datetime
    # Mesajın kalan ömrü (saniye) — geri sayım göstergesi için.
    expires_in: int = 0
    # ── Sabitleme / düzenleme ──
    pinned: bool = False
    pinned_until: Optional[datetime] = None
    edited: bool = False
    # Yazan kişinin kendi mesajı mı? (düzenleme/silme düğmesi)
    can_modify: bool = False
    # Bu mesajı sabitleyebilir mi? (staff veya yazan kişi)
    can_pin: bool = False

    model_config = {"from_attributes": True}


class ChatMessageUpdate(BaseModel):
    """Mesaj düzenleme. Yazan kişi veya staff düzenleyebilir."""

    content: str = Field(..., min_length=1, max_length=500)


class ChatMessagePin(BaseModel):
    """Sabitleme güncellemesi.

    `days` verilirse o kadar gün sabit kalır; `pinned_until` verilirse o
    tarihe kadar sabit kalır; ikisi de `null` ise sabitleme kalkar.
    Arayüz iki hafta / bir ay / iki ay hazır seçenekleri sunar, tarih
    elle de girilebilir.
    """

    days: Optional[int] = Field(None, ge=1, le=365)
    pinned_until: Optional[str] = None


class ChatRoomRead(BaseModel):
    """Sohbet odası özeti: kim var, kaç mesaj, ne zaman sıfırlanır."""

    team_id: Optional[int] = None
    name: str
    member_count: int = 0
    message_count: int = 0
    pinned_count: int = 0
    last_message_at: Optional[datetime] = None
    # Kullanıcı bu odaya girebilir mi? (üyelik kontrolü)
    can_access: bool = True
    # Kullanıcı bu ekibin üyesi mi? ("ekibe katıl" düğmesi)
    is_member: bool = False


# ── Özel sohbet (kişiler arası DM) ─────────────────────────────────────
class PrivateMessageCreate(BaseModel):
    """Özel mesaj gövdesi. Alıcı URL yol parametresindedir."""

    content: str = Field(..., min_length=1, max_length=500)


class PrivateMessageRead(BaseModel):
    id: int
    sender_id: int
    recipient_id: int
    content: str
    created_at: datetime
    # NULL => henüz okunmadı (alıcının okunmamış rozeti bu sütandan).
    read_at: Optional[datetime] = None
    # Mesaj benden mi? (sağ/sol hizası + silme düğmesi)
    is_mine: bool = False
    # Karşı tarafın adı/rolü (başlık ve satır etiketi için).
    sender_name: str = ""
    sender_role: str = "junior"

    model_config = {"from_attributes": True}


class PrivateConversationRead(BaseModel):
    """Kişiyle konuşma özeti: son mesaj + okunmamış sayısı."""

    user_id: int
    user_name: str
    user_role: str
    avatar_url: Optional[str] = None
    last_message: str = ""
    last_at: Optional[datetime] = None
    unread_count: int = 0
    # Karşı taraf benim yazdıklarımı okudu mu? (gönderen için "✓✓").
    last_read_at: Optional[datetime] = None


class LoanRequestCreate(BaseModel):
    item_id: int = Field(..., ge=1)
    quantity: int = Field(1, ge=1, le=100)
    reason: Optional[str] = Field(None, max_length=500)


class LoanDecision(BaseModel):
    """Onay/red gerekçesi (isteğe bağlı)."""

    note: Optional[str] = Field(None, max_length=300)


class LoanRequestRead(BaseModel):
    id: int
    item_id: int
    item_name: str
    user_id: int
    user_name: str
    quantity: int
    reason: Optional[str]
    status: LoanStatus
    assignment_id: Optional[int] = None
    decided_by_id: Optional[int] = None
    decision_note: Optional[str] = None
    created_at: datetime
    decided_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class MaintenanceCreate(BaseModel):
    item_id: int = Field(..., ge=1)
    kind: MaintenanceKind = MaintenanceKind.REPAIR
    description: str = Field(..., min_length=3, max_length=1000)
    cost: Optional[int] = Field(None, ge=0, le=10_000_000)
    # Bakım bitti mi? False ise ürün "maintenance" durumuna alınır.
    resolved: bool = False
    # Hatırlatıcı tarihi (ISO gün: "2026-05-01" veya tam zaman damgası).
    next_service_at: Optional[str] = None
    due_date: Optional[str] = None

    @model_validator(mode="after")
    def _tarih_dogrula(self):
        from datetime import datetime as _dt

        if not self.next_service_at and self.due_date:
            self.next_service_at = self.due_date
        if self.next_service_at:
            try:
                _dt.fromisoformat(self.next_service_at.replace("Z", "+00:00"))
            except ValueError as exc:
                raise ValueError("Geçersiz tarih biçimi (ISO 8601 bekleniyor)") from exc
        return self


class MaintenanceRead(BaseModel):
    id: int
    item_id: int
    item_name: str
    kind: MaintenanceKind
    description: str
    cost: Optional[int]
    resolved: bool
    resolved_at: Optional[datetime] = None
    next_service_at: Optional[datetime] = None
    created_by_id: Optional[int] = None
    created_by_name: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}
