"""Kulüp çeşitlilik modülleri: planlar/etkinlikler ve ekip panosu.

- ClubPlan : aylık planlar, etkinlikler, yol haritası (tarih aralığı + görsel)
- Team     : kulüp ekipleri (yazılım, tasarım, turnuva ...)
- TeamTask : ekibe verilen görevler (son teslim, ilerleme yüzdesi, durum)
- TeamMessage : ekip duyurusu ve ekip içi konuşmalar
"""
import enum
from datetime import date, datetime

from sqlalchemy import Date, DateTime, Enum, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.mesaj_sifreleme import SifreliMetin
from app.db.base import Base, utcnow


class PlanStatus(str, enum.Enum):
    """Plan/etkinlik durumu."""

    PLANNED = "planned"
    ACTIVE = "active"
    DONE = "done"


class ClubPlan(Base):
    """Kulüp planı / etkinliği. Görsel sadece internetten link (depolama yok)."""

    __tablename__ = "club_plans"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    content: Mapped[str | None] = mapped_column(Text, nullable=True)
    image_url: Mapped[str | None] = mapped_column(String(2048), nullable=True)
    start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    end_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[PlanStatus] = mapped_column(
        Enum(PlanStatus), default=PlanStatus.PLANNED, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        default=utcnow,
        onupdate=utcnow,
        nullable=False,
    )


class Team(Base):
    """Kulüp içi ekip. Her ekip kendi görev ve konuşma akışına sahiptir."""

    __tablename__ = "teams"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False, unique=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow, nullable=False
    )

    tasks: Mapped[list["TeamTask"]] = relationship(
        "TeamTask", back_populates="team", cascade="all, delete-orphan"
    )
    messages: Mapped[list["TeamMessage"]] = relationship(
        "TeamMessage", back_populates="team", cascade="all, delete-orphan"
    )


class TaskStatus(str, enum.Enum):
    """Görev durumu."""

    OPEN = "open"
    IN_PROGRESS = "in_progress"
    DONE = "done"


class TeamTask(Base):
    """Ekibe verilen görev; süre, ilerleme ve durum takibi içerir."""

    __tablename__ = "team_tasks"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    assignee_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    # Yer tanınan süre: son teslim tarihi (boşsa süresiz).
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    # Üyelerin paylaştığı ilerleme yüzdesi (0-100).
    progress: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[TaskStatus] = mapped_column(
        Enum(TaskStatus), default=TaskStatus.OPEN, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        default=utcnow,
        onupdate=utcnow,
        nullable=False,
    )

    team: Mapped["Team"] = relationship("Team", back_populates="tasks")
    assignee: Mapped["User | None"] = relationship("User", foreign_keys=[assignee_id])
    creator: Mapped["User | None"] = relationship("User", foreign_keys=[created_by])


class MessageKind(str, enum.Enum):
    """Ekip mesajı türü: sıradan konuşma mı, duyuru mı."""

    MESSAGE = "message"
    ANNOUNCEMENT = "announcement"


class TeamMessage(Base):
    """Ekip duyurusu ve ekip içi konuşma mesajları."""

    __tablename__ = "team_messages"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    team_id: Mapped[int] = mapped_column(ForeignKey("teams.id"), nullable=False, index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    content: Mapped[str] = mapped_column(SifreliMetin("team_messages.content"), nullable=False)
    kind: Mapped[MessageKind] = mapped_column(
        Enum(MessageKind), default=MessageKind.MESSAGE, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow, nullable=False
    )
    # Sabit mesaj: toplu temizlikte korunur, tarihi geçince normal mesaja döner.
    pinned_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    edited_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    team: Mapped["Team"] = relationship("Team", back_populates="messages")
    author: Mapped["User | None"] = relationship("User")
