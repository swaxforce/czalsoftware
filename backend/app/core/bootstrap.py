"""Kalici (bootstrap) admin hesaplari yardimcilari.

Amac: Uygulama her acildiginda, tanimli yonetici hesaplarinin veritabaninda
var oldugundan emin olmak. Hesaplar varsa rolleri `admin` ve `active=true`
olarak duzeltilir; yoksa olusturulur. Boylece bulut veritabani (Neon)
sifirlansa / migration sonrasi kullanicilar silinse bile panele
giris yapilabilir.
"""

import logging

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import get_password_hash
from app.db.session import AsyncSessionLocal
from app.models.user import MemberCategory, User, UserRole

logger = logging.getLogger("klup.bootstrap")

# Bootstrap admin isleminin son durumu. `/ready` endpoint'i bunu rapor eder;
# boylece "env var eksik mi, DB mi patladi?" sorusu tek bakista cevaplanir.
LAST_STATUS: str = "bekliyor"


async def _ensure_single_admin(
    session: AsyncSession,
    username: str,
    email: str,
    password: str,
    full_name: str,
    team_role: str,
    force_password: bool = False,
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

    stmt = select(User).where(
        func.lower(User.username).in_([u.lower() for u in lookups])
        | (func.lower(User.email) == email)
    )
    user = (await session.execute(stmt)).scalars().first()

    if user is None:
        user = User(
            username=username,
            email=email,
            password_hash=get_password_hash(password),
            role=UserRole.ADMIN,
            category=MemberCategory.OTHER,
            active=True,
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
    if not user.is_owner:
        # Bootstrap admini her zaman kurucudur; mevcut hesaplar da bu isareti alir.
        user.is_owner = True
        changed = True
    if not user.full_name and full_name:
        user.full_name = full_name
        changed = True
    if force_password:
        user.password_hash = get_password_hash(password)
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
                force_password=settings.BOOTSTRAP_ADMIN_FORCE_PASSWORD,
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

    ⚠️ VARSAYILAN OLARAK KAPALI. `SEED_DEMO=1` env'i verilmedikçe ÇALIŞMAZ.

    Neden kapatıldı: Kullanıcı talebi — "varsayılan olarak hiçbir şey ekleme,
    takvime falan hiçbir şey ekleme, çünkü bunu kullanıma vereceğim, kendileri
    eklesinler, hazır gözükmesin." Kulüp canlıya verileceği için boş bir
    pano, üyelerin kendi plan/ekip/görevlerini eklemesi daha doğru.
    Demo veri, üretilen veriden ayırt edilemiyordu.

    Geliştirme/kurulumda örnek veri isteyenler: `SEED_DEMO=1` verilir.
    Ekler (yalnızca tablolar boşsa):
      - 3 örnek plan/etkinlik
      - 2 örnek ekip + görevler
      - 4 örnek konum (harita)
      - 2 örnek sohbet mesajı
    Hata olursa yutulur; uygulama açılışı akmaz.
    """
    import os

    if os.getenv("SEED_DEMO", "").strip() not in ("1", "true", "True"):
        logger.info("Demo icerik seed kapali (SEED_DEMO=1 ile acilir)")
        return

    from datetime import date, timedelta

    try:
        from sqlalchemy import func, select

        from app.models.club import ClubPlan, PlanStatus, Team, TaskStatus, TeamTask

        today = date.today()
        async with AsyncSessionLocal() as session:
            plan_count = (
                await session.execute(select(func.count()).select_from(ClubPlan))
            ).scalar_one()
            if plan_count == 0:
                session.add_all([
                    ClubPlan(
                        title="Robot Yarışması Hazırlığı",
                        summary="Bu ay boyunca tasarım, üretim, kodlama ve saha provası aşamaları.",
                        content=(
                            "1. hafta: mekanik tasarım ve parça listesi\n"
                            "2. hafta: üretim ve montaj\n"
                            "3. hafta: yazılım ve sensör kalibrasyonu\n"
                            "4. hafta: saha provası"
                        ),
                        start_date=today - timedelta(days=10),
                        end_date=today + timedelta(days=20),
                        status=PlanStatus.ACTIVE,
                    ),
                    ClubPlan(
                        title="Yazılım Kampı Kayıtları",
                        summary="Yeni üyeler için 4 haftalık kamp: React, FastAPI ve veritabanı atölyeleri.",
                        start_date=today + timedelta(days=25),
                        end_date=today + timedelta(days=53),
                        status=PlanStatus.PLANNED,
                    ),
                    ClubPlan(
                        title="Kulüp Tanıtım Günü",
                        summary="Yeni üyeler için stant, proje demoları ve tanışma etkinliği.",
                        start_date=today - timedelta(days=40),
                        end_date=today - timedelta(days=40),
                        status=PlanStatus.DONE,
                    ),
                ])
            team_count = (
                await session.execute(select(func.count()).select_from(Team))
            ).scalar_one()
            if team_count == 0:
                soft = Team(name="Yazılım Ekibi", description="Web projeleri ve kulüp sitesi.")
                hard = Team(name="Donanım Ekibi", description="Elektronik, robotik ve ekipman takibi.")
                session.add_all([soft, hard])
                await session.flush()
                session.add_all([
                    TeamTask(
                        team_id=soft.id, title="Kulüp sitesini yayına al",
                        description="Cloudflare Pages + Render kurulumunu tamamla.",
                        due_date=today + timedelta(days=7), progress=60,
                        status=TaskStatus.IN_PROGRESS,
                    ),
                    TeamTask(
                        team_id=soft.id, title="Üyelik akışını iyileştir",
                        due_date=today + timedelta(days=14), progress=0,
                        status=TaskStatus.OPEN,
                    ),
                    TeamTask(
                        team_id=hard.id, title="Envanter sayımı",
                        description="Tüm ekipmanları yerinde doğrula, eksikleri işaretle.",
                        due_date=today + timedelta(days=3), progress=25,
                        status=TaskStatus.IN_PROGRESS,
                    ),
                ])
            # Oda/dolap haritası: haritaya yerlestirilmis ornek konumlar.
            from app.models.location import Location, LocationKind

            loc_count = (
                await session.execute(select(func.count()).select_from(Location))
            ).scalar_one()
            if loc_count == 0:
                session.add_all([
                    Location(
                        name="Bilgisayar Odası", kind=LocationKind.ROOM,
                        map_x=4, map_y=6, map_w=40, map_h=58,
                    ),
                    Location(
                        name="Elektronik", kind=LocationKind.CABINET,
                        map_x=48, map_y=6, map_w=22, map_h=36, slots=4,
                    ),
                    Location(
                        name="Hazır Projeler", kind=LocationKind.SHELF,
                        map_x=74, map_y=6, map_w=22, map_h=36, slots=3,
                    ),
                    Location(
                        name="Mekanik Eşya", kind=LocationKind.BIN,
                        map_x=48, map_y=48, map_w=48, map_h=16, slots=2,
                    ),
                ])

            # Kulup sohbeti ornek mesaji (7 gun sonra otomatik silinir).
            from app.models.chat import ChatMessage
            from app.models.user import User

            chat_count = (
                await session.execute(select(func.count()).select_from(ChatMessage))
            ).scalar_one()
            if chat_count == 0:
                admin_row = (
                    await session.execute(
                        select(User).where(User.role == "admin").order_by(User.id).limit(1)
                    )
                ).scalar_one_or_none()
                if admin_row is not None:
                    session.add_all([
                        ChatMessage(
                            user_id=admin_row.id, team_id=None,
                            content="Hoş geldiniz! Sohbet her pazartesi kendiliğinden temizlenir.",
                        ),
                        ChatMessage(
                            user_id=admin_row.id, team_id=None,
                            content="Ekip sohbetlerine soldaki menüden geçebilirsiniz.",
                        ),
                    ])
            await session.commit()
    except Exception as exc:  # pragma: no cover - demo ici, akrilik kirar
        logger.warning("Demo icerik seed atlandi: %s", exc)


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
    asyncio.run(seed_club_demo())
