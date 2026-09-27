"""Kalici (bootstrap) admin hesabi yardimcilari.

Amac: Uygulama her acildiginda, tanimli yonetici hesabinin veritabaninda
var oldugundan emin olmak. Hesap varsa rolu `admin` ve `active=true`
olarak duzeltilir; yoksa olusturulur. Boylece bulut veritabani (Neon)
sifirlansa / migration sonrasi kullanicilar silinse bile panele
giris yapilabilir.
"""

import logging

from sqlalchemy import func, select

from app.core.config import get_settings
from app.core.security import get_password_hash
from app.db.session import AsyncSessionLocal
from app.models.user import MemberCategory, User, UserRole

logger = logging.getLogger("klup.bootstrap")


async def ensure_bootstrap_admin() -> User | None:
    """Admin hesabini idempotent sekilde olustur/dogrula.

    `BOOTSTRAP_ADMIN_PASSWORD` bos birakilirsa (env var ile kapatmak icin
    `BOOTSTRAP_ADMIN_PASSWORD=""`) hicbir sey yapilmaz.
    """
    settings = get_settings()
    password = (settings.BOOTSTRAP_ADMIN_PASSWORD or "").strip()
    username = (settings.BOOTSTRAP_ADMIN_USERNAME or "").strip()
    email = (settings.BOOTSTRAP_ADMIN_EMAIL or "").strip().lower()
    if not password or not username or not email:
        return None

    # Geriye donuk uyumluluk: eski (Turkce) rol adlariyla kayitli hesabi da bul.
    legacy_usernames = ["berkboy", "Kerem Berk Boy", "keremberk"]
    lookups = [username, *legacy_usernames]

    async with AsyncSessionLocal() as session:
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
                full_name=settings.BOOTSTRAP_ADMIN_FULL_NAME,
                team_role=settings.BOOTSTRAP_ADMIN_TEAM_ROLE,
            )
            session.add(user)
            await session.commit()
            await session.refresh(user)
            logger.info("Bootstrap admin olusturuldu: %s", username)
            return user

        changed = False
        if user.role != UserRole.ADMIN:
            user.role = UserRole.ADMIN
            changed = True
        if not user.active:
            user.active = True
            changed = True
        if not user.full_name:
            user.full_name = settings.BOOTSTRAP_ADMIN_FULL_NAME
            changed = True
        if settings.BOOTSTRAP_ADMIN_FORCE_PASSWORD:
            user.password_hash = get_password_hash(password)
            changed = True
        if changed:
            await session.commit()
            await session.refresh(user)
            logger.info("Bootstrap admin guncellendi: %s", user.username)
        else:
            logger.info("Bootstrap admin hazir: %s", user.username)
        return user


if __name__ == "__main__":  # pragma: no cover - elle calistirma kolayligi
    import asyncio

    logging.basicConfig(level=logging.INFO)
    asyncio.run(ensure_bootstrap_admin())
