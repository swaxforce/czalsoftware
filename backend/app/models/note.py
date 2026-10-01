"""Kullanıcıya özel notlar ve kişisel plan maddeleri.

Her üye yalnızca kendi notlarını görür/düzenler (staff dahil başkasının
notuna erişemez). ``kind`` alanı notu kişisel "plan" maddesinden ayırır.
"""
import enum
from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, Enum, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, utcnow


class NoteKind(str, enum.Enum):
    """Not türü: serbest not mu, yoksa tamamlanabilir plan maddesi mi."""

    NOTE = "note"
    PLAN = "plan"


class Note(Base):
    """Kullanıcıya özel not / plan maddesi."""

    __tablename__ = "notes"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    content: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    kind: Mapped[NoteKind] = mapped_column(
        Enum(NoteKind), default=NoteKind.NOTE, nullable=False, index=True
    )
    # Plan maddeleri için işaretleme; notlarda hep False kalır.
    done: Mapped[bool] = mapped_column(default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow, onupdate=utcnow,
        nullable=False,
    )