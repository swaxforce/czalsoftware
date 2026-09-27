from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from app.core.config import get_settings, normalize_async_url
from app.db.base import Base

settings = get_settings()

engine = create_async_engine(
    normalize_async_url(settings.DATABASE_URL),
    pool_pre_ping=True,
    echo=False,
)

AsyncSessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False,
)


async def get_db() -> AsyncSession:
    """Veritabanı oturumu dependency'si."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()


async def init_db() -> None:
    """Veritabanı tablolarını oluştur."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)