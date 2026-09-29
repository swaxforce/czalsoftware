import sys
import os
from logging.config import fileConfig
from sqlalchemy import engine_from_config, pool
from alembic import context

sys.path.append(os.path.dirname(os.path.dirname(__file__)))

from app.core.config import get_settings
from app.db.base import Base
import app.models

config = context.config

settings = get_settings()


def _normalize_sync_url(url: str) -> str:
    """Render/Neon'un verdigi URL'yi Alembic (senkron) icin normalize et."""
    url = (url or "").strip()
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://") and "+psycopg" not in url.split("://")[0]:
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    elif url.startswith("sqlite+aiosqlite://"):
        url = "sqlite://" + url[len("sqlite+aiosqlite://"):]
    return url


# Kritik duzeltme: alembic.ini icindeki localhost degerini EZ, her zaman
# ortam degiskeninden (DATABASE_URL) gelen degeri kullan.
# Eskiden sadece sqlalchemy.url None ise override ediyordu, o yuzden
# Render'da hep localhost:5432'ye baglanip "Connection refused" veriyordu.
# Not: testlerin set_main_option ile verdigi degeri ezmemek icin:
# - DATABASE_URL env varsa (Render/Neon) -> her zaman override et
# - Yoksa ve mevcut deger ini'deki default localhost ise -> settings'teki
#   degeri (.env'den gelebilir) kullan
# - Yoksa (test override'i) -> mevcut degeri koru
INI_DEFAULT_URL = "postgresql+psycopg://postgres:postgres@localhost:5432/klup_envanter"
current_url = config.get_main_option("sqlalchemy.url")
env_db_url = os.getenv("DATABASE_URL")
if current_url and current_url != INI_DEFAULT_URL:
    # Cagiran taraf ACIK bir URL verdi (orn. testler set_main_option ile
    # postgres adresi verir). Bu deger korunur; DATABASE_URL ortam
    # degiskeni onu ezmez. Aksi halde SQLite ile calisan CI'da offline
    # SQL uretimi SQLite'a düşüp hatalı dialect ile calisir.
    pass
elif env_db_url:
    config.set_main_option("sqlalchemy.url", _normalize_sync_url(env_db_url))
else:
    config.set_main_option("sqlalchemy.url", _normalize_sync_url(settings.DATABASE_URL))

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection, target_metadata=target_metadata
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()