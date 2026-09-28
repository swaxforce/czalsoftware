import os

# Testlerde bootstrap admin sifresi: gercek sifreler koda gomulmedigi icin
# testler kendi gecici sifresini kullanir. Bu satir tum importlardan ONCE
# olmali cunku app modulleri import aninda ayarlari okuyup onbellege aliyor.
os.environ.setdefault("BOOTSTRAP_ADMIN_PASSWORD", "TestBootstrap123!")

from pathlib import Path

import pytest_asyncio
from sqlalchemy import text

from app.core.config import get_settings
from app.db.session import init_db, engine
from app.models.user import UserRole


async def _promote_first_admin():
    """Testlerde register artik onayli token donmedigi icin ilk admini dogrudan DB'den yukselt."""
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role = 'admin', active = true WHERE id = (SELECT MIN(id) FROM users)"),
        )


@pytest_asyncio.fixture(autouse=True)
async def reset_test_database():
    """Testlerde eski SQLite veritabanı dosyasını temizleyip yeni şema ile başlat."""
    settings = get_settings()
    db_url = settings.DATABASE_URL

    if db_url.startswith("sqlite+aiosqlite:///"):
        db_path = db_url.replace("sqlite+aiosqlite:///", "", 1)
        if db_path and db_path != ":memory:":
            path = Path(db_path).resolve()
            if path.exists():
                path.unlink()

    await init_db()
    yield
