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
        logger.info("Bootstrap admin atlandi (BOOTSTRAP_ADMIN_EMAIL/PASSWORD bos)")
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
            full_name=full_name,
            team_role=team_role,
        )
        session.add(user)
        await session.commit()
        await session.refresh(user)
        logger.info("Bootstrap admin olusturuldu: %s (%s)", username, email)
        return user

    changed = False
    if user.role != UserRole.ADMIN:
        user.role = UserRole.ADMIN
        changed = True
    if not user.active:
        user.active = True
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
        logger.info("Bootstrap admin guncellendi: %s (%s)", user.username, user.email)
    else:
        logger.info("Bootstrap admin hazir: %s (%s)", user.username, user.email)

    return user


async def ensure_bootstrap_admin() -> User | None:
    """Tanimli bootstrap admin hesabini idempotent sekilde olustur/dogrula.

    Sifre verilmemisse (BOOTSTRAP_ADMIN_PASSWORD bossa) hicbir sey yapilmaz;
    boylece gercek sifrelerin koda gomulmesine gerek kalmaz.
    """
    settings = get_settings()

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


if __name__ == "__main__":  # pragma: no cover - elle calistirma kolayligi
    import asyncio

    logging.basicConfig(level=logging.INFO)
    asyncio.run(ensure_bootstrap_admin())
