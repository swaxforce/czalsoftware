"""Kulüp tarafından yüklenen 3B vitrin modelleri (GLB/GLTF).

Neden ayrı tablo?
  Vitrin eskiden SADECE hazır modelleri (oyuncak araba, kask, avokado…)
  gösteriyordu. Kullanıcı "3B model yüklenebilir hale getirebilir miyiz,
  bizim robotlarımızın modellerini yükleyip kontrol edelim" dedi.
  Render Free'da kalıcı disk YOKTUR; dosya `/tmp`'ye yazılırsa her
  deploy'da silinir. Bu yüzden model dosyası veritabanında saklanır
  (Neon kalıcıdır) ve `/showroom/models/{id}` oradan servis eder.
"""
from sqlalchemy import ForeignKey, Index, Integer, LargeBinary, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, utcnow
from datetime import datetime


class ShowroomModel(Base):
    __tablename__ = "showroom_models"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    # Model dosyasının kendisi (glb/gltf). Boyut sınırı uygulama katmanında.
    data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    # "model/gltf-binary" veya "model/gltf+json"
    media_type: Mapped[str] = mapped_column(
        String(60), nullable=False, server_default="model/gltf-binary"
    )
    # Opsiyonel açıklama: "2026robotu / şasi revizyonu 3"
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    uploader_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(nullable=False, default=utcnow)

    uploader = relationship("User", lazy="joined")

    __table_args__ = (Index("ix_showroom_models_id", "id"),)