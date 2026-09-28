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
    """Tanimli bootstrap admin hesaplarini idempotent sekilde olustur/dogrula.
    
    Ilk admin hesabi geriye donuk uyumluluk icin dondurulur.
    """
    settings = get_settings()

    admin_targets = [
        {
            "username": settings.BOOTSTRAP_ADMIN_USERNAME,
            "email": settings.BOOTSTRAP_ADMIN_EMAIL,
            "password": settings.BOOTSTRAP_ADMIN_PASSWORD,
            "full_name": settings.BOOTSTRAP_ADMIN_FULL_NAME,
            "team_role": settings.BOOTSTRAP_ADMIN_TEAM_ROLE,
            "legacy_usernames": ["berkboy", "Kerem Berk Boy", "keremberk"],
        },
        {
            "username": getattr(settings, "BOOTSTRAP_ADMIN2_USERNAME", "Kerem Berk"),
            "email": getattr(settings, "BOOTSTRAP_ADMIN2_EMAIL", "keremberkboy2@gmail.com"),
            "password": getattr(settings, "BOOTSTRAP_ADMIN2_PASSWORD", settings.BOOTSTRAP_ADMIN_PASSWORD),
            "full_name": getattr(settings, "BOOTSTRAP_ADMIN2_FULL_NAME", "Kerem Berk Boy"),
            "team_role": getattr(settings, "BOOTSTRAP_ADMIN2_TEAM_ROLE", "Kurucu / Admin"),
            "legacy_usernames": ["keremberkboy2"],
        },
    ]

    first_user = None
    async with AsyncSessionLocal() as session:
        for target in admin_targets:
            created_or_found = await _ensure_single_admin(
                session=session,
                username=target["username"],
                email=target["email"],
                password=target["password"],
                full_name=target["full_name"],
                team_role=target["team_role"],
                force_password=settings.BOOTSTRAP_ADMIN_FORCE_PASSWORD,
                legacy_usernames=target.get("legacy_usernames"),
            )
            if first_user is None and created_or_found is not None:
                first_user = created_or_found

    return first_user


if __name__ == "__main__":  # pragma: no cover - elle calistirma kolayligi
    import asyncio

    logging.basicConfig(level=logging.INFO)
    asyncio.run(ensure_bootstrap_admin())
