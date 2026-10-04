import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from starlette.responses import JSONResponse

from app.core import bootstrap
from app.core.config import get_settings
from app.core.ratelimit import limiter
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
from app.api.v1.club import plans_router, teams_router
from app.api.v1.assignments import router as assignments_router, item_router as assignment_item_router
from app.api.v1.exports import router as exports_router
from app.api.v1.chat import router as chat_router
from app.api.v1.notes import router as notes_router
from app.api.v1.showroom import router as showroom_router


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
            # Tablolar bossa ornek plan/ekip ekler (ilk acilis ici demo icerik).
            await bootstrap.seed_club_demo()
            # Eski adlari yeni terminolojiye tasir (or. "Sarf Malzemeleri" ->
            # "Mekanik Esya"). Veri silinmez, yalnizca ad guncellenir.
            await bootstrap.migrate_legacy_names()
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

# ── Hız sınırı (slowapi) ──────────────────────────────────────────────────
# /auth/login ve /auth/register IP başına sınırlıdır (bkz. auth.py'deki
# @limiter.limit). Lokal SQLite testlerinde otomatik devre dışıdır.
from slowapi.errors import RateLimitExceeded  # noqa: E402
from slowapi import _rate_limit_exceeded_handler  # noqa: E402

app.state.limiter = limiter
app.add_exception_handler(
    RateLimitExceeded,
    _rate_limit_exceeded_handler,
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


# Güvenlik başlıkları: tarayıcıya clickjacking'e karşı çerçeveye gömülmeyi
# yasakla, MIME koklamayı kapat ve form verisini yalnızca aynı origin'e gönder.
# Not: Cloudflare önünde de çalışır; CSP burada raporlama yapmadan uygulanır.
@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "same-origin")
    response.headers.setdefault(
        "Content-Security-Policy",
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    )
    response.headers.setdefault(
        "Permissions-Policy", "camera=(), microphone=(), geolocation=()",
    )
    # HSTS: yalnizca HTTPS uzerinden gelindiyse gonder (HTTP'de zararsiz/hatali olur).
    if request.url.scheme == "https":
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=31536000; includeSubDomains",
        )
    response.headers.setdefault(
        "Content-Security-Policy",
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    )
    return response


# ── Türkçe doğrulama mesajları ────────────────────────────────────────────
# Pydantic'in İngilizce mesajları ("String should have at least 8 characters")
# kullanıcıya yabancı geliyor; alan adına göre Türkçe'ye çeviriyoruz.
_FIELD_LABELS: dict[str, str] = {
    "username": "Kullanıcı adı", "email": "E-posta", "password": "Şifre",
    "full_name": "Ad Soyad", "phone": "Telefon", "name": "Ad",
    "title": "Başlık", "summary": "Özet", "content": "İçerik",
    "date": "Tarih", "serial_number": "Seri numarası", "image_url": "Görsel bağlantısı",
    "repository_url": "Depo adresi", "description": "Açıklama", "quantity": "Miktar",
    "min_quantity": "Minimum stok", "reason": "Sebep", "item_id": "Ürün",
    "team_role": "Kulüpteki görev", "project_association": "Proje / ekip",
    "start_date": "Başlangıç tarihi", "end_date": "Bitiş tarihi", "due_date": "Son teslim",
    "progress": "İlerleme", "role": "Rol", "category": "Üyelik tipi",
}


def _turkish_validation_messages(errors: list[dict]) -> list[str]:
    messages: list[str] = []
    for err in errors:
        loc = err.get("loc") or ()
        field = str(loc[-1]) if loc else ""
        label = _FIELD_LABELS.get(field, field or "Alan")
        etype = str(err.get("type", ""))
        ctx = err.get("ctx") or {}
        if etype == "missing":
            messages.append(f"“{label}” alanı zorunludur.")
        elif etype in ("string_too_short", "too_short"):
            messages.append(f"“{label}” en az {ctx.get('min_length', '?')} karakter olmalı.")
        elif etype in ("string_too_long", "too_long"):
            messages.append(f"“{label}” en fazla {ctx.get('max_length', '?')} karakter olmalı.")
        elif "email" in etype:
            messages.append("“E-posta” geçerli bir adres olmalı (örn. ad@ornek.com).")
        elif "url" in etype or (isinstance(ctx.get("error"), ValueError) and "url" in str(ctx.get("error")).lower()):
            messages.append(f"“{label}” geçerli ve https:// ile başlayan bir bağlantı olmalı.")
        elif etype in ("value_error", "greater_than_equal", "less_than_equal",
                       "greater_than", "less_than", "int_parsing", "float_parsing"):
            messages.append(str(ctx.get("error") or err.get("msg") or f"“{label}” için girilen değer geçersiz."))
        elif etype.startswith(("string_", "int_", "bool_", "list_", "dict_", "model_", "enum")):
            messages.append(f"“{label}” için girilen değer geçersiz.")
        else:
            messages.append(f"“{label}” için geçersiz değer: {err.get('msg', '')}")
    return messages


@app.exception_handler(RequestValidationError)
async def request_validation_handler(request: Request, exc: RequestValidationError):
    """Doğrulama hatalarını Türkçe, okunabilir mesajlarla döndürür."""
    return JSONResponse(status_code=422, content={"detail": _turkish_validation_messages(exc.errors())})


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
        # GUVENLIK: ic hata detayi (`error`) yanitta verilmez; logda kalir.
        # Bilinmeyen bir istisnanin DB metnini herkese acmak bilgi sizintisidir.
        content={"detail": detail},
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
app.include_router(plans_router, prefix="/api/v1")
app.include_router(teams_router, prefix="/api/v1")
app.include_router(chat_router, prefix="/api/v1")
app.include_router(notes_router, prefix="/api/v1")
# Vitrin modelleri: kullanici aginda GitHub'a erisilemiyorsa model
# sunucudan gelir (bkz. app/api/v1/showroom.py).
app.include_router(showroom_router, prefix="/api/v1")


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
        # GUVENLIK: DB hata metni herkese acilmaz; logda kalir.
        logger.warning("Readiness DB kontrolu basarisiz: %s", exc, exc_info=True)
        return JSONResponse(
            status_code=503,
            content={
                "status": "not_ready",
                "detail": "Veritabanı henüz hazır değil (migration sürüyor olabilir).",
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