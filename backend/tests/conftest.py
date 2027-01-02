import os
import secrets
from pathlib import Path

import pytest
import pytest_asyncio
from sqlalchemy import event, text

from app.core import config as config_module
from app.core.bruteforce import bruteforce_guard
from app.core.config import get_settings
from app.db.session import init_db, engine
from app.models.user import UserRole


if engine.dialect.name == "sqlite":
    # Canlıdaki Postgres bağlı kaydı olan satırı sildirmez; SQLite varsayılan
    # olarak sildirir ve hata testte görünmez. Burada da denetlensin.
    @event.listens_for(engine.sync_engine, "connect")
    def _bagli_kayitlari_denetle(baglanti, _):
        imlec = baglanti.cursor()
        imlec.execute("PRAGMA foreign_keys=ON")
        imlec.close()


@pytest.fixture()
def bootstrap_test_password(monkeypatch) -> str:
    """Her test icin tek kullanimlik bootstrap sifresi uret.

    Gercek sifreler repoya gomulmedigi icin testler kendi gecici sifresini
    kullanir; GitHub gecmisine kisisel veri sizmaz.
    """
    password = f"Test-{secrets.token_urlsafe(12)}!"
    monkeypatch.setenv("BOOTSTRAP_ADMIN_PASSWORD", password)
    config_module.get_settings.cache_clear()
    try:
        yield password
    finally:
        config_module.get_settings.cache_clear()


async def _promote_first_admin():
    """Testlerde register artik onayli token donmedigi icin ilk admini dogrudan DB'den yukselt."""
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role = 'admin', active = true WHERE id = (SELECT MIN(id) FROM users)"),
        )


@pytest_asyncio.fixture(autouse=True)
async def reset_test_database():
    """Testlerde eski SQLite veritabanı dosyasını temizleyip yeni şema ile başlat."""
    bruteforce_guard.reset()
    settings = get_settings()
    db_url = settings.DATABASE_URL

    if db_url.startswith("sqlite+aiosqlite:///"):
        db_path = db_url.replace("sqlite+aiosqlite:///", "", 1)
        if db_path and db_path != ":memory:":
            # Once engine baglantilarini kapat (Windows dosya kilidi icin sart),
            # sonra dosyayi silmeyi dene; kilitliyse sessizce gec.
            try:
                await engine.dispose()
            except Exception:
                pass
            path = Path(db_path).resolve()
            if path.exists():
                try:
                    path.unlink()
                except PermissionError:
                    pass

    await init_db()
    yield
    bruteforce_guard.reset()
    try:
        await engine.dispose()
    except Exception:
        pass
