"""Ziyaretçi sitesinin panelden düzenlenen içeriği.

Sitenin başlangıç içeriği frontend'dedir. Bir bölüm panelden kaydedilince
bölümün TAMAMI buraya yazılır ve sitede başlangıç içeriğinin yerine geçer;
satır silinince site başlangıç içeriğine döner.
"""
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, JSON, LargeBinary, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, utcnow


class SiteContent(Base):
    __tablename__ = "site_contents"

    section: Mapped[str] = mapped_column(String(40), primary_key=True)
    data: Mapped[dict | list] = mapped_column(JSON, nullable=False)
    # Her kayıtta artar: iki yönetici aynı anda düzenlerse ikincisi uyarılır.
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )
    updated_by: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )


class SiteImage(Base):
    """Panelden yüklenen site görseli (Render'da kalıcı disk yok)."""

    __tablename__ = "site_images"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    media_type: Mapped[str] = mapped_column(String(40), nullable=False)
    size: Mapped[int] = mapped_column(Integer, nullable=False)
    uploader_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
