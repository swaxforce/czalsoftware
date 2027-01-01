"""Var olan mesajları topluca şifreler ya da düz metne döndürür.

Açılışta arka planda çalışır; `MESSAGE_ENCRYPTION_BACKFILL` belirler.
Yarıda kesilirse zarar yoktur: düz ve şifreli kayıtlar yan yana okunur,
sonraki açılış kaldığı yerden sürer.

Her kayıt yazılmadan önce geri çözülüp aslıyla karşılaştırılır ve yalnız
değeri bu arada değişmediyse yazılır; düzenlenen mesajın üstüne binmez.
Silme yoktur, satır sayısı değişmez.
"""
import logging

from sqlalchemy import Text, select, type_coerce, update

from app.core.config import get_settings
from app.core.mesaj_sifreleme import ONEK, coz, sifrele, sifreleme_acik, sifreli_mi
from app.db.session import AsyncSessionLocal
from app.models.chat import ChatMessage
from app.models.club import TeamMessage
from app.models.private_message import PrivateMessage

logger = logging.getLogger("klup.sifreleme")

_PARTI = 200


async def donustur(yon: str) -> dict[str, int]:
    """`yon`: "encrypt" ya da "decrypt". Tablo başına değişen satır sayısını döner."""
    sayilar: dict[str, int] = {}
    for model in (ChatMessage, TeamMessage, PrivateMessage):
        alan = f"{model.__tablename__}.content"
        ham = type_coerce(model.content, Text)
        sifreli = ham.like(f"{ONEK}%")
        sayi, son_id = 0, 0
        while True:
            async with AsyncSessionLocal() as db:
                satirlar = (await db.execute(
                    select(model.id, ham)
                    .where(model.id > son_id, sifreli if yon == "decrypt" else ~sifreli)
                    .order_by(model.id).limit(_PARTI)
                )).all()
                if not satirlar:
                    break
                for kimlik, eski in satirlar:
                    son_id = kimlik
                    yeni = coz(eski, alan) if yon == "decrypt" else sifrele(eski, alan)
                    # Açılamayan ya da geri çözülünce aynısını vermeyen kayda dokunma.
                    if yeni is None or (yon == "encrypt" and (not sifreli_mi(yeni) or coz(yeni, alan) != eski)):
                        logger.error("Mesaj donusturulemedi, oldugu gibi birakildi (alan=%s)", alan)
                        continue
                    sonuc = await db.execute(
                        update(model.__table__)
                        .where(model.__table__.c.id == kimlik, type_coerce(model.__table__.c.content, Text) == eski)
                        .values(content=type_coerce(yeni, Text))
                    )
                    sayi += sonuc.rowcount
                await db.commit()
        sayilar[model.__tablename__] = sayi
    return sayilar


async def acilista_donustur() -> None:
    yon = get_settings().MESSAGE_ENCRYPTION_BACKFILL.strip().lower()
    if yon not in ("encrypt", "decrypt") or not sifreleme_acik():
        return
    try:
        # WARNING: canlida INFO gorunmuyor; yalniz satir sayilari yazilir, mesaj yazilmaz.
        logger.warning("Mesaj donusumu (%s) bitti: %s", yon, await donustur(yon))
    except Exception:
        # Sohbet her iki biçimi de okur; dönüşüm olmasa da site çalışır.
        logger.error("Mesaj donusumu yarida kaldi, sonraki acilista surer", exc_info=True)
