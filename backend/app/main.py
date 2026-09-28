import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from starlette.responses import JSONResponse

from app.core import bootstrap
from app.core.config import get_settings
from app.db.session import engine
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

    Supabase/Neon gibi harici Postgres kullaniliyorsa ilk baglanti Render'da
    bazen gec aciliyor; migration henuz bitmeden gelen saglik kontrolu / DB
    isteklerinin 500 vermemesi icin ilk kez kisa bir yeniden deneme yapiyoruz.
    """
    max_attempts = 5
    for attempt in range(1, max_attempts + 1):
        try:
            async with engine.connect() as conn:
                await conn.execute(text("SELECT 1"))
            await bootstrap.ensure_bootstrap_admin()
            break
        except Exception:
            if attempt == max_attempts:
                logger.warning(
                    "Bootstrap/DB hazirlik basarisiz (deneme %s/%s); uygulama yine de aciliyor",
                    attempt,
                    max_attempts,
                    exc_info=True,
                )
            else:
                logger.warning(
                    "DB henuz hazir degil (deneme %s/%s); 2 sn sonra tekrar denenecek",
                    attempt,
                    max_attempts,
                )
                await asyncio.sleep(2)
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
cors_middleware = CORSMiddleware(
    app=None,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    """Starlette'in unhandled 500'lerde CORS header'larini dusurmesini engeller.
    
    Boylece Render uzerinde olusan beklenmedik bir sunucu hatasi tarayicida
    yaniltici bir 'CORS hatasi' yerine gercek 500 yaniti ve hata mesaji
    olarak gorunur.
    """
    logger.error("Unhandled server exception: %s", exc, exc_info=True)
    headers: dict[str, str] = {}
    origin = request.headers.get("origin")
    if origin and cors_middleware.is_allowed_origin(origin=origin):
        headers["Access-Control-Allow-Origin"] = origin
        headers["Access-Control-Allow-Credentials"] = "true"
        headers["Vary"] = "Origin"

    try:
        from sqlalchemy.exc import OperationalError, ProgrammingError
    except Exception:
        OperationalError = ProgrammingError = ()  # type: ignore[assignment]

    exc_text = f"{type(exc).__name__}: {exc}"
    status_code = 500
    if OperationalError and isinstance(exc, OperationalError):
        status_code = 503
        if "SSL" in exc_text or "certificate" in exc_text.lower():
            detail = (
                "Veritabanı SSL bağlantısı kurulamadı (self-signed certificate). "
                "DATABASE_URL sonuna ?sslmode=require ekleyin."
            )
        elif "connect" in exc_text.lower() or "timeout" in exc_text.lower() or "refused" in exc_text.lower():
            detail = (
                "Veritabanına bağlanılamadı (bağlantı zaman aşımı/reddedildi). "
                "DATABASE_URL değerini ve veritabanının çalıştığını kontrol edin."
            )
        else:
            detail = (
                "Veritabanı şu anda hazır değil (migration sürüyor olabilir). "
                "1-2 dakika bekleyip tekrar deneyin."
            )
    elif ProgrammingError and isinstance(exc, ProgrammingError) and "does not exist" in exc_text:
        detail = (
            "Veritabanı tabloları bulunamadı (migration çalışmamış). "
            "Backend loglarında 'alembic upgrade head' çıktısını kontrol edin."
        )
    else:
        detail = "İç sunucu hatası oluştu. Lütfen biraz sonra tekrar deneyin."

    return JSONResponse(
        status_code=status_code,
        content={"detail": detail, "error": exc_text[:300]},
        headers=headers,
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
    """Sağlık kontrolü endpoint'i (DB'ye dokunmaz; Render saglik kontrolu icin)."""
    return {"status": "ok", "service": "klup-envanter-api"}


@app.get("/ready", tags=["Health"])
async def readiness_check():
    """DB ve tablo hazirligini raporlar; migration bitmeden 503 doner.

    `bootstrap_admin` alani admin hesabinin durumunu soyler:
    - "olusturuldu: ..."  -> admin bu acilista olusturuldu
    - "hazir: ..."        -> admin zaten vardi
    - "atlandi: ..."      -> BOOTSTRAP_ADMIN_EMAIL/PASSWORD env'i eksik
    - "hata: ..."         -> DB hatasi (loglara bakin)
    """
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
            await conn.execute(text("SELECT id FROM users LIMIT 1"))
    except Exception as exc:
        return JSONResponse(
            status_code=503,
            content={
                "status": "not_ready",
                "detail": f"Veritabani henuz hazir degil: {exc!s}"[:500],
                "bootstrap_admin": bootstrap.LAST_STATUS,
            },
        )
    return {
        "status": "ready",
        "service": "klup-envanter-api",
        "bootstrap_admin": bootstrap.LAST_STATUS,
    }


@app.get("/api/health", tags=["Health"], include_in_schema=False)
async def health_check_legacy():
    """Eski health check endpoint'i (geriye uyumluluk için)."""
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)