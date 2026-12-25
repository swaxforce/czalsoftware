"""E-posta doğrulama (6 haneli tek kullanımlık kod) modeli.

Güvenlik:
  - Ham 6 haneli kod veritabanında ASLA saklanmaz; `user_id` pepper'ı ile
    SHA-256 özeti (`code_hash`) tutulur.
  - Kod 15 dakika geçerlidir (`VERIFY_CODE_TTL_MINUTES`), en fazla 5 hatalı
    denemeye izin verilir (`VERIFY_MAX_ATTEMPTS`) ve kullanıldıktan sonra
    `used_at` ile işaretlenerek tekrar kullanımı (replay) engellenir.
"""
from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, Integer, String, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, utcnow

VERIFY_CODE_TTL_MINUTES = 15
VERIFY_MAX_ATTEMPTS = 5
VERIFY_RESEND_COOLDOWN_SECONDS = 60


def hash_verification_code(user_id: int, code: str) -> str:
    """`user_id` pepper'ı ile 6 haneli doğrulama kodunun SHA-256 özetini üretir."""
    normalized = (code or "").strip()
    payload = f"{int(user_id)}:{normalized}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def generate_verification_code(user_id: int) -> tuple[str, str]:
    """Kriptografik güvenli 6 haneli kod ve DB özetini üretir.

    Returns:
        (ham_6_haneli_kod, code_hash)
    """
    raw = f"{secrets.randbelow(1_000_000):06d}"
    return raw, hash_verification_code(user_id, raw)


def _default_expires_at() -> datetime:
    return utcnow() + timedelta(minutes=VERIFY_CODE_TTL_MINUTES)


class EmailVerificationToken(Base):
    __tablename__ = "email_verification_tokens"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    code_hash: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    attempts: Mapped[int] = mapped_column(
        Integer, default=0, server_default=text("0"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow, nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_default_expires_at, nullable=False
    )
    used_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    user: Mapped["User"] = relationship("User")

    def is_expired(self) -> bool:
        """Kodun süresi doldu mu? (SQLite tz-naive değerleri UTC sayılır.)"""
        exp = self.expires_at
        if exp is None:
            return True
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        return datetime.now(timezone.utc) > exp

    def is_usable(self) -> bool:
        """Kod hâlâ kullanılabilir mi (kullanılmamış, deneme sınırı aşılmamış, süresi dolmamış)?"""
        return (
            self.used_at is None
            and (self.attempts or 0) < VERIFY_MAX_ATTEMPTS
            and not self.is_expired()
        )
