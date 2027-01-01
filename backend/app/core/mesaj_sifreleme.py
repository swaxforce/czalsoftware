"""Mesajların veritabanında şifreli durması (AES-256-GCM).

Sütun türü `SifreliMetin`, yazarken şifreler ve okurken çözer; uçlar ve
arayüz düz metin görmeye devam eder. Bu uçtan uca şifreleme DEĞİLDİR:
sunucu anahtarı bilir. Koruduğu şey veritabanı kopyasının ya da yedeğinin
başkasının eline geçmesidir.

Anahtar yalnız `MESSAGE_ENCRYPTION_KEY` ortam değişkenindedir. Kaybolursa
şifreli mesajlar bir daha açılamaz. Değiştirmek için eskisi
`MESSAGE_ENCRYPTION_OLD_KEYS` listesine eklenir; her kayıt hangi anahtarla
şifrelendiğini taşıdığı için eskiler okunmaya devam eder.

Kayıt biçimi: `enc:v1:<anahtar kimliği>:<base64(nonce + şifreli metin)>`.
Bu önekle başlamayan kayıt eski düz mesajdır ve olduğu gibi okunur.
"""
import base64
import hashlib
import logging
import os
from functools import lru_cache

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from sqlalchemy import Text
from sqlalchemy.types import TypeDecorator

from app.core.config import get_settings

logger = logging.getLogger("klup.sifreleme")

ONEK = "enc:v1:"
OKUNAMADI = "🔒 Bu mesaj açılamadı."


def _turet(gizli: str) -> tuple[str, bytes]:
    """Ortam değişkenindeki uzun rastgele yazıdan 256 bit anahtar ve kimliği."""
    anahtar = hashlib.sha256(b"czal-mesaj-v1:" + gizli.encode("utf-8")).digest()
    return hashlib.sha256(b"kimlik:" + anahtar).hexdigest()[:8], anahtar


@lru_cache(maxsize=4)
def _anahtarlar(guncel: str, eskiler: str) -> tuple[str | None, dict[str, AESGCM]]:
    halka: dict[str, AESGCM] = {}
    for gizli in [*eskiler.split(","), guncel]:
        if gizli.strip():
            kimlik, anahtar = _turet(gizli.strip())
            halka[kimlik] = AESGCM(anahtar)
    return (_turet(guncel.strip())[0] if guncel.strip() else None), halka


def _halka() -> tuple[str | None, dict[str, AESGCM]]:
    ayar = get_settings()
    return _anahtarlar(ayar.MESSAGE_ENCRYPTION_KEY, ayar.MESSAGE_ENCRYPTION_OLD_KEYS)


def sifreleme_acik() -> bool:
    return _halka()[0] is not None


def sifreli_mi(deger: str) -> bool:
    return deger.startswith(ONEK)


def sifrele(metin: str, alan: str) -> str:
    """`alan` (tablo.sütun) doğrulamaya girer: şifreli metin başka tabloya taşınamaz."""
    guncel, halka = _halka()
    if guncel is None or get_settings().MESSAGE_ENCRYPTION_BACKFILL.strip().lower() == "decrypt":
        return metin  # anahtar yok ya da düz metne geri dönülüyor
    nonce = os.urandom(12)
    govde = nonce + halka[guncel].encrypt(nonce, metin.encode("utf-8"), alan.encode())
    return f"{ONEK}{guncel}:{base64.b64encode(govde).decode('ascii')}"


def coz(deger: str, alan: str) -> str | None:
    """Çözülemezse None (anahtar yok, kayıt bozuk ya da başka alandan kopyalanmış)."""
    if not sifreli_mi(deger):
        return deger
    try:
        kimlik, govde = deger[len(ONEK):].split(":", 1)
        ham = base64.b64decode(govde, validate=True)
        return _halka()[1][kimlik].decrypt(ham[:12], ham[12:], alan.encode()).decode("utf-8")
    except (KeyError, ValueError, InvalidTag):
        # Mesajın ya da anahtarın kendisi loga yazılmaz.
        logger.error("Sifreli mesaj acilamadi (alan=%s)", alan)
        return None


class SifreliMetin(TypeDecorator):
    """`Text` sütunu; değeri veritabanında şifreli tutar."""

    impl = Text
    cache_ok = True

    def __init__(self, alan: str):
        super().__init__()
        self.alan = alan

    def process_bind_param(self, value, dialect):
        return None if value is None else sifrele(value, self.alan)

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        metin = coz(value, self.alan)
        return OKUNAMADI if metin is None else metin
