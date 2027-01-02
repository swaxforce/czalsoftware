"""Kalici (bootstrap) admin hesaplari yardimcilari.

Amac: Uygulama her acildiginda, tanimli yonetici hesaplarinin veritabaninda
var oldugundan emin olmak. Hesaplar varsa rolleri `admin` ve `active=true`
olarak duzeltilir; yoksa olusturulur. Boylece bulut veritabani (Neon)
sifirlansa / migration sonrasi kullanicilar silinse bile panele
giris yapilabilir.
"""

import logging
import os

from sqlalchemy import Text, func, select, type_coerce
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import get_password_hash
from app.db.session import AsyncSessionLocal
from app.models.user import MemberCategory, User, UserRole

logger = logging.getLogger("klup.bootstrap")

# Bootstrap admin isleminin son durumu. `/ready` endpoint'i bunu rapor eder;
# boylece "env var eksik mi, DB mi patladi?" sorusu tek bakista cevaplanir.
LAST_STATUS: str = "bekliyor"


def genel_durum() -> str:
    """`/ready` icin durum: kullanici adi ve hata metni olmadan."""
    return LAST_STATUS.split(":", 1)[0]


async def _ensure_single_admin(
    session: AsyncSession,
    username: str,
    email: str,
    password: str,
    full_name: str,
    team_role: str,
    legacy_usernames: list[str] | None = None,
) -> User | None:
    username = (username or "").strip()
    email = (email or "").strip().lower()
    password = (password or "").strip()
    if not username or not email or not password:
        # E-posta veya sifre verilmemisse sessizce atla: kisisel verilerin
        # koda gomulmesine gerek kalmaz, degerler Render env'den gelir.
        global LAST_STATUS
        LAST_STATUS = "atlandi: BOOTSTRAP_ADMIN_EMAIL / BOOTSTRAP_ADMIN_PASSWORD tanimli degil"
        logger.warning(
            "Bootstrap admin atlandi: BOOTSTRAP_ADMIN_EMAIL veya "
            "BOOTSTRAP_ADMIN_PASSWORD env degiskeni bos. Admin hesabi "
            "OLUSTURULMADI."
        )
        return None

    lookups = [username]
    if legacy_usernames:
        lookups.extend(legacy_usernames)

    # Önce adres: yönetici değişince ayardaki adres yeni hesabı gösterir, eski
    # hesap aynı kullanıcı adını taşısa da kurucu olarak o seçilmez.
    user = (
        await session.execute(select(User).where(func.lower(User.email) == email))
    ).scalars().first()
    if user is None:
        user = (
            await session.execute(
                select(User).where(func.lower(User.username).in_([u.lower() for u in lookups]))
            )
        ).scalars().first()

    if user is None:
        user = User(
            username=username,
            email=email,
            password_hash=get_password_hash(password),
            role=UserRole.ADMIN,
            category=MemberCategory.OTHER,
            active=True,
            email_verified=True,
            # Kurucu isareti: bu hesap diger adminler tarafindan dusurulemez.
            is_owner=True,
            full_name=full_name,
            team_role=team_role,
        )
        session.add(user)
        await session.commit()
        await session.refresh(user)
        LAST_STATUS = f"olusturuldu: {username}"
        logger.info("Bootstrap admin olusturuldu: %s (%s)", username, email)
        return user

    changed = False
    if user.role != UserRole.ADMIN:
        user.role = UserRole.ADMIN
        changed = True
    if not user.active:
        user.active = True
        changed = True
    if not user.email_verified:
        user.email_verified = True
        changed = True
    if not user.is_owner:
        # Bootstrap admini her zaman kurucudur; mevcut hesaplar da bu isareti alir.
        user.is_owner = True
        changed = True
    if not user.full_name and full_name:
        user.full_name = full_name
        changed = True
    # Kurucu tektir: adres değişip kuruculuk yeni hesaba geçince eskisi
    # korumasını kaybeder ve panelden düşürülebilir.
    eskiler = (
        await session.execute(select(User).where(User.is_owner.is_(True), User.id != user.id))
    ).scalars().all()
    for eski in eskiler:
        eski.is_owner = False
        changed = True

    if changed:
        await session.commit()
        await session.refresh(user)
        LAST_STATUS = f"guncellendi: {user.username}"
        logger.info("Bootstrap admin guncellendi: %s (%s)", user.username, user.email)
    else:
        LAST_STATUS = f"hazir: {user.username}"
        logger.info("Bootstrap admin hazir: %s (%s)", user.username, user.email)

    return user


async def ensure_bootstrap_admin() -> User | None:
    """Tanimli bootstrap admin hesabini idempotent sekilde olustur/dogrula.

    Sifre verilmemisse (BOOTSTRAP_ADMIN_PASSWORD bossa) hicbir sey yapilmaz;
    boylece gercek sifrelerin koda gomulmesine gerek kalmaz.
    """
    settings = get_settings()

    try:
        async with AsyncSessionLocal() as session:
            return await _ensure_single_admin(
                session=session,
                username=settings.BOOTSTRAP_ADMIN_USERNAME,
                email=settings.BOOTSTRAP_ADMIN_EMAIL,
                password=settings.BOOTSTRAP_ADMIN_PASSWORD,
                full_name=settings.BOOTSTRAP_ADMIN_FULL_NAME,
                team_role=settings.BOOTSTRAP_ADMIN_TEAM_ROLE,
                legacy_usernames=[
                    "berkboy",
                    "Berk Boy",
                    "Kerem Berk Boy",
                    "keremberk",
                    "keremberkboy2",
                    "Kerem Berk",
                    "admin",
                ],
            )
    except Exception as exc:  # pragma: no cover - teshis amacli
        global LAST_STATUS
        LAST_STATUS = f"hata: {type(exc).__name__}: {exc}"[:300]
        logger.error("Bootstrap admin olusturulamadi: %s", exc)
        raise


async def seed_club_demo() -> None:
    """Örnek kulüp içeriği ekler (idempotent).

    ⚠️ KALICI OLARAK KAPALI. Bu fonksiyon artık HİÇBİR ŞEY EKLEMEZ.
    Neden: Kullanıcı talebi — "takvimde hâlâ varsayılan planlar/etkinlikler
    var, ben sana her şeyi sil demedim mi, adam kendisi doldursun, sonra tekrar
    girince kendi verisini görsün." Önce `SEED_DEMO=1` ile kapatılmıştı ama
    canlıdaki kayıtlar kalıcıydı; kapatmak mevcut veriyi SİLMEZ.

    Artık: yeni demo veri hiç eklenmez. Var olan demo veriyi temizlemek için
    `cleanup_demo_content()` çalışır (aşağıda).
    """
    import os

    if os.getenv("SEED_DEMO", "").strip() not in ("1", "true", "True"):
        logger.info("Demo icerik seed kalici olarak kapali")
        return
    logger.warning(
        "SEED_DEMO acik; bu degeri kullanmayin — kulup kendi verisini doldurur."
    )
    # Buraya seed mantigi YAZILMAZ. Asagidaki `cleanup_demo_content`
    # bir defalik olarak demo kayitlarini siler; yeni demo icerik eklenmez.


async def cleanup_demo_content() -> None:
    """Seed'in eklemis oldugu ORNEK kayitlari siler (bir defalik, idempotent).

    Kullanici talebi: "takvimde hala varsayilan planlar/etkinlikler var,
    ben sana her seyi sil demedim mi, adam kendisi doldursun, sonra tekrar
    girince kendi verisini gorsun."

    Neden gerekli: `seed_club_demo`'yi kapatmak YENI veri eklemeyi engeller
    ama CANLIDAKI kayitlari silmezdi. Kulup kullanima verildigi icin pano
    ve takvim bos baslamali, sonra uyeler kendi verisini gorsun.

    NEDEN YALNIZCA ORNEK KAYITLAR SILINIR:
      Silme, kayitlarin icerigine (baslik/aciklama) gore hedeflenir; boylece
      kullanici veya yoneticinin kendi ekledigi benzer baslikli bir kayit
      yanlislikla silinmez. Idempotenttir: bir kez calisir, sonra bos gecer.

    Calisma kurali: yalnizca `KULLANICIYA_AIT_MARKER` env'i acikken calisir.
    Boylece "temizleme" bilincli bir islem olarak yapilir; her acilista
      kendi verisi olan bir kulupte veri kaybi olmaz.
    """
    import os

    if os.getenv("KULLANICIYA_AIT_MARKER", "").strip() not in ("1", "true", "True"):
        return

    from sqlalchemy import delete, select

    from app.models.chat import ChatMessage
    from app.models.club import ClubPlan, Team, TeamTask
    from app.models.location import Location, LocationKind

    # Eski seed'in yazdigi TAM basliklar. Listede olmayan kayit KULLANICI
    # verisidir ve ASLA silinmez.
    DEMO_PLAN_BASLIKLARI = (
        "Robot Yarışması Hazırlığı",
        "Yazılım Kampı Kayıtları",
        "Kulüp Tanıtım Günü",
    )
    DEMO_EKIP_ADLARI = ("Yazılım Ekibi", "Donanım Ekibi")
    DEMO_KONUM_ADLARI = (
        "Bilgisayar Odası", "Elektronik", "Hazır Projeler", "Mekanik Eşya",
    )
    DEMO_MESAJLAR = (
        "Hoş geldiniz! Sohbet her pazartesi kendiliğinden temizlenir.",
        "Ekip sohbetlerine soldaki menüden geçebilirsiniz.",
    )

    silinen = {"plan": 0, "ekip": 0, "konum": 0, "mesaj": 0}
    try:
        async with AsyncSessionLocal() as session:
            plan_ids = list((await session.execute(
                select(ClubPlan.id).where(ClubPlan.title.in_(DEMO_PLAN_BASLIKLARI))
            )).scalars())
            if plan_ids:
                await session.execute(delete(ClubPlan).where(ClubPlan.id.in_(plan_ids)))
                silinen["plan"] = len(plan_ids)

            # Ekip silinince team_tasks/team_members CASCADE ile gider.
            ekip_ids = list((await session.execute(
                select(Team.id).where(Team.name.in_(DEMO_EKIP_ADLARI))
            )).scalars())
            if ekip_ids:
                # CASCADE yoksa bagli kayitlar FK'ya takilir; once elle sil.
                await session.execute(delete(TeamTask).where(TeamTask.team_id.in_(ekip_ids)))
                await session.execute(delete(Team).where(Team.id.in_(ekip_ids)))
                silinen["ekip"] = len(ekip_ids)

            # Konum silinince urunler yerinde kalsin; FK'yi NULL yap.
            konum_ids = list((await session.execute(
                select(Location.id).where(Location.name.in_(DEMO_KONUM_ADLARI))
            )).scalars())
            if konum_ids:
                await session.execute(delete(Location).where(Location.id.in_(konum_ids)))
                silinen["konum"] = len(konum_ids)

            mesaj_ids = list((await session.execute(
                # Demo kayıtlar şifrelemeden önce yazıldı: düz metinle karşılaştırılır.
                select(ChatMessage.id).where(type_coerce(ChatMessage.content, Text).in_(DEMO_MESAJLAR))
            )).scalars())
            if mesaj_ids:
                await session.execute(delete(ChatMessage).where(ChatMessage.id.in_(mesaj_ids)))
                silinen["mesaj"] = len(mesaj_ids)

            await session.commit()
        if any(silinen.values()):
            logger.warning("Demo icerik temizlendi: %s", silinen)
        else:
            logger.info("Demo icerik bulunamadi (zaten temiz)")
    except Exception:
        logger.error("Demo icerik temizlenemedi", exc_info=True)


# ── Eski adları yeni adlara taşıyan veri düzeltmesi ─────────────────────
# Kullanıcı isteği: "Sarf Malzemeleri" artık "Mekanik Eşya" (tornavida gibi
# el aletleri). Veri kaybı olmasın diye tablo boşaltılmaz: yalnızca ad
# güncellenir, ürünler yerinde kalır.
LEGACY_RENAMES: dict[str, str] = {
    "Sarf Malzemeleri": "Mekanik Eşya",
    "Sarf Malzemeler": "Mekanik Eşya",
    "Sarf Malzeme": "Mekanik Eşya",
}


async def migrate_legacy_names() -> None:
    """Kategori ve konum adlarını yeni terminolojiye çevirir (idempotent).

    - Kategori eski adla varsa ve yeni ad yoksa: adı güncellenir.
    - İki kayıt da varsa (biri elle eklenmişse): ürünler yeni kayda taşınır,
      eski kayıt silinir; böylece ürünler kategorisiz kalmaz.
    Hata olursa yutulur; uygulama açılışı akmaz.
    """
    try:
        from sqlalchemy import select, update

        from app.models.category import Category
        from app.models.item import Item
        from app.models.location import Location

        async with AsyncSessionLocal() as session:
            for old, new in LEGACY_RENAMES.items():
                # Aynı eski adla konum (kutu/sepet) kaydı varsa o da yeni adı alır.
                location = (
                    await session.execute(select(Location).where(Location.name == old))
                ).scalar_one_or_none()
                if location is not None:
                    location.name = new

                # Kategori adı: eski kayıt yoksa yapılacak bir şey yok.
                old_row = (
                    await session.execute(select(Category).where(Category.name == old))
                ).scalar_one_or_none()
                if old_row is None:
                    continue
                target = (
                    await session.execute(select(Category).where(Category.name == new))
                ).scalar_one_or_none()
                if target is None:
                    old_row.name = new
                else:
                    await session.execute(
                        update(Item).where(Item.category_id == old_row.id).values(category_id=target.id)
                    )
                    await session.delete(old_row)
            await session.commit()
    except Exception as exc:  # pragma: no cover - veri duzeltmesi acilisi kirmasin
        logger.warning("Eski isim duzeltmesi atlandi: %s", exc)


if __name__ == "__main__":  # pragma: no cover - elle calistirma kolayligi
    import asyncio

    logging.basicConfig(level=logging.INFO)
    asyncio.run(ensure_bootstrap_admin())
    # Demo icerik seed'i kalici olarak kapali. Canli veriyi temizlemek icin
    #   KULLANICIYA_AIT_MARKER=1 python -m app.core.bootstrap
    # ile bir kez calistirilir (asagidaki temizlik).
    if os.getenv("KULLANICIYA_AIT_MARKER", "").strip() in ("1", "true", "True"):
        asyncio.run(cleanup_demo_content())
