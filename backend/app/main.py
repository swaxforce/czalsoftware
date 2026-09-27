import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.bootstrap import ensure_bootstrap_admin
from app.core.config import get_settings
from app.api.v1.auth import router as auth_router
from app.api.v1.categories import router as categories_router
from app.api.v1.items import router as items_router
from app.api.v1.locations import router as locations_router
from app.api.v1.stock_movements import router as stock_movements_router
from app.api.v1.stock_movements import item_router as item_stock_movements_router
from app.api.v1.audit_logs import router as audit_logs_router
from app.api.v1.content import (
    announcements_router, achievements_router, members_router, code_router,
)
from app.api.v1.assignments import router as assignments_router, item_router as assignment_item_router
from app.api.v1.exports import router as exports_router


settings = get_settings()
logger = logging.getLogger("klup.api")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Uygulama baslangic ve kapanis olaylari.

    NOT: Tablolar Alembic migration ile olusturuluyor (Docker CMD'de
    `alembic upgrade head`). Burada create_all CALISTIRMIYORUZ cunku
    Alembic ile yarismaya girip Neon'da DuplicateTable / status 1
    hatasina sebep oluyordu.

    Acilista ayrica kalici admin hesabinin var oldugundan emin oluyoruz
    (bkz. app.core.bootstrap.ensure_bootstrap_admin).
    """
    try:
        await ensure_bootstrap_admin()
    except Exception:  # pragma: no cover - DB uygun degilse uygulama yine de acilmali
        logger.warning("Bootstrap admin olusturulamadi", exc_info=True)
    yield


app = FastAPI(
    title="Kulüp Envanter Sistemi API",
    description="Kulüp envanter yönetimi için REST API",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS Middleware
# allow_origin_regex sayesinde Render uzerindeki CORS_ORIGINS env var'i eksik
# kalsa bile Cloudflare Workers/Pages gibi yaygin platformlardan gelen
# istekler (klup-frontend.<hesap>.workers.dev gibi) kabul edilir.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Router'ları ekle
app.include_router(auth_router, prefix="/api/v1")
app.include_router(categories_router, prefix="/api/v1")
app.include_router(items_router, prefix="/api/v1")
app.include_router(locations_router, prefix="/api/v1")
app.include_router(stock_movements_router, prefix="/api/v1")
app.include_router(item_stock_movements_router, prefix="/api/v1")
app.include_router(audit_logs_router, prefix="/api/v1")
app.include_router(announcements_router, prefix="/api/v1")
app.include_router(achievements_router, prefix="/api/v1")
app.include_router(members_router, prefix="/api/v1")
app.include_router(code_router, prefix="/api/v1")
app.include_router(assignments_router, prefix="/api/v1")
app.include_router(assignment_item_router, prefix="/api/v1")
app.include_router(exports_router, prefix="/api/v1")


@app.get("/health", tags=["Health"])
async def health_check():
    """Sağlık kontrolü endpoint'i."""
    return {"status": "ok", "service": "klup-envanter-api"}


@app.get("/api/health", tags=["Health"], include_in_schema=False)
async def health_check_legacy():
    """Eski health check endpoint'i (geriye uyumluluk için)."""
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)