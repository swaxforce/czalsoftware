"""Sifre sifirlama jetonlari.

Neden ayri tablo? Jetonun bir omru vardir (ornegin 30 dakika) ve kullanildiktan
sonra SILINMELIDIR. `users` tablosunda bir sutun tutmak yerine ayri tablo
sayesinde:
  - kullanim sonrasi jeton aninda gecersizlestirilebilir (tek satir silinir),
  - eski jetonlar toplu olarak temizlenebilir,
  - kullanici kayitlari ile jeton kayitlari birbirinden bagimsiz olur.

GUVENLIK: Jontoklar sadece HASH'i saklanir (`token_hash`), ham jeton veritabaninda
hicbir zaman bulunmaz. Bir veritabani sizintisi olsa bile jeton kullanilamaz.
"""

import secrets
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, utcnow

# Jetonun gecerlilik suresi. Kullanici "sifremi unuttum" dediginde e-postaya
# dusen baglanti bu sure sonunda gecersiz olur.
RESET_TOKEN_TTL_MINUTES = 30


def generate_reset_token() -> tuple[str, str]:
    """Guvvenli bir sifre sifirlama jetonu uretir.

    Returns:
        (ham_jeton, jeton_hashi)
        Ham jeton e-postaya yazilir; veritabanina SADECE hash'i girilir.
    """
    raw = secrets.token_urlsafe(32)
    return raw, hash_reset_token(raw)


def hash_reset_token(raw: str) -> str:
    """Ham jetondan kararli bir ozet uretir.

    NOT: Bu bir kimlik dogrulama jetonu DEGIL; kisa omurlu oldugu icin ve
    veritabanina sizsa bile dogrudan kullanilamayacagi icin (ozet halde
    saklandigi icin) hizli bir ozet yeterlidir. `hashlib.sha256` deterministiktir:
    ayni jeton ayni ozeti verir, boylece arama yapabiliriz.
    """
    import hashlib

    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    # Ham jeton DEGIL, yalnizca ozeti (sha256).
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), default=utcnow, nullable=False
    )
    # Kullanildi mi? Kullanilan jeton tekrar tekrar kullanilamaz.
    used_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped["User"] = relationship("User")

    def is_expired(self) -> bool:
        """Jetonun suresi doldu mu?"""
        created = self.created_at
        if created is None:
            return True
        # created_at timezone bilgisi tasimayabilir (SQLite); UTC varsay.
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        return datetime.now(timezone.utc) > created + timedelta(minutes=RESET_TOKEN_TTL_MINUTES)

    def is_usable(self) -> bool:
        """Jeton kullanilabilir mi (hem suresi dolmadi hem de kullanilmadi)?"""
        return self.used_at is None and not self.is_expired()