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

    model_config = {"from_attributes": True}


class ChatRoomRead(BaseModel):
    """Sohbet odası özeti: kim var, kaç mesaj, ne zaman sıfırlanır."""

    team_id: Optional[int] = None
    name: str
    member_count: int = 0
    message_count: int = 0
    last_message_at: Optional[datetime] = None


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
