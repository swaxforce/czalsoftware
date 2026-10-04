"""Kulüp sitesinin yeni modülleri.

- ``ChatMessage``: 1 haftada otomatik silinen, kısa ömürlü sohbet.
- ``LoanRequest``: junior'ın ödünç talebi → senior/admin onayı → zimmet.
- ``MaintenanceLog``: arıza/bakım geçmişi + hatırlatıcı.
"""
import enum
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    Boolean, DateTime, Enum, ForeignKey, Integer, String, Text, func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, utcnow


class ChatScope(str, enum.Enum):
    """Sohbet kapsamı: kulüp geneli veya ekip içi."""

    CLUB = "club"


class ChatMessage(Base):
    """Kısa ömürlü sohbet mesajı (her pazartesi otomatik temizlenir)."""

    __tablename__ = "chat_messages"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    # NULL => kulüp geneli sohbet; dolu => yalnız o ekip üyeleri görür.
    team_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("teams.id", ondelete="CASCADE"), nullable=True, index=True
    )
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow, nullable=False,
        index=True,
    )

    user: Mapped["User"] = relationship("User", lazy="joined")

    @property
    def scope(self) -> str:
        return "team" if self.team_id is not None else "club"


class LoanStatus(str, enum.Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    CANCELLED = "cancelled"


class LoanRequest(Base):
    """Üye isteği: ürünü ödünç almak istiyorum. Staff onaylar."""

    __tablename__ = "loan_requests"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), nullable=False, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    quantity: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    reason: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    status: Mapped[LoanStatus] = mapped_column(
        Enum(LoanStatus), default=LoanStatus.PENDING, nullable=False, index=True
    )
    # Onaylanınca oluşan zimmet kaydı (yoksa None).
    assignment_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("equipment_assignments.id"), nullable=True
    )
    decided_by_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    decision_note: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow, nullable=False
    )
    decided_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    item: Mapped["Item"] = relationship("Item", lazy="joined")
    user: Mapped["User"] = relationship("User", foreign_keys=[user_id], lazy="joined")


class MaintenanceKind(str, enum.Enum):
    REPAIR = "repair"
    PREVENTIVE = "preventive"
    INSPECTION = "inspection"
    CLEANING = "cleaning"


class MaintenanceLog(Base):
    """Arıza/bakım kaydı ve gelecek hatırlatıcı."""

    __tablename__ = "maintenance_logs"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), nullable=False, index=True)
    kind: Mapped[MaintenanceKind] = mapped_column(
        Enum(MaintenanceKind), default=MaintenanceKind.REPAIR, nullable=False
    )
    description: Mapped[str] = mapped_column(Text, nullable=False)
    cost: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    # Arıza çözüldü mü? False ise ürün "maintenance" durumunda kalır.
    resolved: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    resolved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    # Bakım hatırlatıcısı (bu tarihten sonrası yaklaşır).
    next_service_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_by_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow, nullable=False
    )

    item: Mapped["Item"] = relationship("Item", lazy="joined")
    created_by: Mapped[Optional["User"]] = relationship("User", lazy="joined")
