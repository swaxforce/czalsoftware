"""Ekip üyeliği — ekip sohbeti/görev görünürlüğünün dayanağı.

Neden ayrı tablo? Daha once uyelik "kim gorev aldi / kim mesaj yazdi"
diye dolayli olarak hesaplaniyordu. Bu, "yalnizca o ekipteki kisiler
gorsun" kuralini TUMDEN saglamiyordu: sohbete bir kez yazan herkes
kendini uye yapabiliyor ve ekip disindan biri ucuncu bir mesaji gorerek
ekibe giriyordu. Uyelik artik ACIKCA kaydedilir.

Kural:
  - Ekip sohbeti, duyuru ve görev listesini yalnizca uyeler + staff gorur.
  - Uyemek/cikarilmak yalnizca admin/senior yapar.
  - Son ekip admini, admin disinda iki ekipte birden uye olamaz.
"""
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.mesaj_sifreleme import SifreliMetin
from app.db.base import Base, utcnow


class TeamMember(Base):
    """Bir kullanicinin bir ekibe uyeligi."""

    __tablename__ = "team_members"
    __table_args__ = (
        # Ayni kullanici ayni ekipe iki kez eklenemez.
        UniqueConstraint("team_id", "user_id", name="uq_team_member"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    team_id: Mapped[int] = mapped_column(
        ForeignKey("teams.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # Ekip ici rol: "uye" (varsayilan) veya "ekip baskani" (gorev dagitir).
    member_role: Mapped[str] = mapped_column(default="uye", nullable=False)
    added_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow,
        nullable=False,
    )

    # NOT: `user_id` VE `added_by_id` ikisi de users.id'ye işaret eder.
    # SQLAlchemy hangisinin kullanıcı olduğunu tahmin edemez; `foreign_keys`
    # ile AÇIKÇA belirtmek zorundayız (aksi halde AmbiguousForeignKeysError).
    team: Mapped["Team"] = relationship("Team")  # noqa: F821
    user: Mapped["User"] = relationship(  # noqa: F821
        "User", foreign_keys=[user_id]
    )
    added_by: Mapped["User | None"] = relationship(  # noqa: F821
        "User", foreign_keys=[added_by_id]
    )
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
    """Sohbet mesajı.

    Yaşam süresi iki farklıdır:
      - Normal mesaj: her pazartesi 00:00 UTC'de toplu silinir.
      - Sabitlenmiş mesaj: ``pinned_until`` tarihine KADAR silinmez. Tarih
        geçince bir sonraki temizlikte kaldırılır. Duyuru gibi kalıcı
        bilgiler böylece haftalık silinmeden kurtulur.
    """

    __tablename__ = "chat_messages"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    # NULL => kulüp geneli sohbet; dolu => yalnız o ekip üyeleri görür.
    team_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("teams.id", ondelete="CASCADE"), nullable=True, index=True
    )
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    content: Mapped[str] = mapped_column(SifreliMetin("chat_messages.content"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow, nullable=False,
        index=True,
    )
    # ── Sabitleme ────────────────────────────────────────────────────────
    # Sabitlenince haftalık temizlik bu mesajı silmez.
    pinned_until: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    # Sabitleyen kişi (denetim için; silmek yine yetkiye tabidir).
    pinned_by_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id"), nullable=True
    )
    # Düzenlendi mi? "düzenlendi" rozeti ve eski içerik kaydı için.
    edited_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    # NOT: `user_id` ve `pinned_by_id` ikisi de users.id'ye işaret eder;
    # SQLAlchemy hangisinin yazan olduğunu tahmin edemez, `foreign_keys`
    # ile AÇIKÇA belirtmek gerekir.
    user: Mapped["User"] = relationship("User", lazy="joined", foreign_keys=[user_id])
    pinned_by: Mapped["User | None"] = relationship(
        "User", foreign_keys=[pinned_by_id]
    )

    @property
    def scope(self) -> str:
        return "team" if self.team_id is not None else "club"

    @property
    def is_pinned(self) -> bool:
        """Şu an sabit mi? (Geçmiş tarihli sabit artık sabit sayılmaz.)"""
        if self.pinned_until is None:
            return False
        return self.pinned_until > utcnow()

    @property
    def was_edited(self) -> bool:
        return self.edited_at is not None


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
