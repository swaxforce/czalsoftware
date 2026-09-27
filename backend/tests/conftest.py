from pathlib import Path

import pytest_asyncio

from app.core.config import get_settings
from app.db.session import init_db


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
