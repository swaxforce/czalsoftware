import asyncio
import logging
import subprocess
import sys
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from starlette.responses import JSONResponse, PlainTextResponse

from app.core import bootstrap
from app.core.config import get_settings
from app.core.mesaj_donusumu import acilista_donustur
from app.core.mesaj_sifreleme import sifreleme_acik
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
from app.api.v1.kod_arena import router as kod_arena_router
from app.api.v1.gecis import router as gecis_router
from app.api.v1.kuzgun import router as kuzgun_router
from app.api.v1.notes import router as notes_router
from app.api.v1.showroom import router as showroom_router
from app.api.v1.site_content import router as site_content_router


settings = get_settings()
logger = logging.getLogger("klup.api")

# Migration'in kurmasi gereken kritik tablolar. `/ready` bunlari tek tek
# dogrular; eksigi varsa hangi tablonun eksik oldugunu net soyler.
CRITICAL_TABLES = (
    "users", "categories", "items", "locations", "audit_logs",
    "teams", "team_members", "team_tasks", "team_messages",
    "chat_messages", "private_messages", "notes", "stock_movements",
    "equipment_assignments", "loan_requests", "announcements",
    "achievements", "code_entries", "club_plans", "showroom_models",
    "email_verification_tokens", "site_contents", "site_images",
)


async def schema_up_to_date() -> bool:
    """Sema zaten güncelse True — `alembic upgrade head` ATLANABİLİR.

    NEDEN (ilk girişteki bekleme şikâyeti): Render Free konteyneri uyandığında
    lifespan her seferinde `python -m alembic upgrade head` alt sürecini
    başlatıyordu (Python + Alembic içe aktarma ~2-5 sn) — üstelik sema
    zaten güncel olsa bile. `Dockerfile` CMD'si açılışta migration'ı zaten
    çalıştırıyor; buradaki tekrar yalnızca "yedek" içindi.

    Hızlı yol (subprocess YOK, iki sorgu):
      1) `alembic_version` okunur; head ile aynıysa migration gerekmez.
      2) Kritik tablolar tek sorguda doğrulanır ("stamped ama eksik" tuzağı:
         revision head yazsa da tablo eksikse migration + onarım koşmalı).

    False dönerse eski akış (apply_migrations → repair_schema) aynen çalışır.
    """
    from alembic.config import Config
    from alembic.script import ScriptDirectory

    try:
        backend_dir = Path(__file__).resolve().parent.parent
        cfg = Config(str(backend_dir / "alembic.ini"))
        cfg.set_main_option("script_location", str(backend_dir / "alembic"))
        # NOT: `get_current_head` saf dosya okuması yapar (DB'ye dokunmaz),
        # thread'de koşması yeterli — event loop bloke olmaz.
        head = await asyncio.to_thread(
            ScriptDirectory.from_config(cfg).get_current_head
        )
        # Local SQLite databases created before Alembic was introduced may
        # have a complete schema without an `alembic_version` table. Running
        # the initial migration against those databases would try to create
        # tables that already exist and delay application startup.
        if engine.dialect.name == "sqlite":
            # A local database can contain the application's legacy schema
            # with a missing or stale Alembic marker. Treat that database as
            # usable and let the existing repair step add missing tables and
            # columns without replaying the initial CREATE TABLE migration.
            async with engine.connect() as conn:
                result = await conn.execute(
                    text("SELECT name FROM sqlite_master WHERE type='table'")
                )
                return "users" in {str(row[0]) for row in result}
        # Alembic_version tablosu hiç yoksa (taze DB) migration yoluna düşülür —
        # sorgu hatası False'a çevrilir.
        db_rev: str | None
        try:
            async with engine.connect() as conn:
                row = await conn.execute(text("SELECT version_num FROM alembic_version"))
                db_rev = row.scalar_one_or_none()
            if db_rev is None:
                return False
        except Exception:
            return False
        if db_rev != head:
            return False
        # Revision head ama tablolar eksik olabilir → kritik tabloları doğrula.
        return not await missing_tables()
    except Exception:
        # alembic ini yok / DB kapalı / herhangi bir hata → eski akışa dön.
        return False


async def apply_migrations(max_attempts: int = 5) -> bool:
    """`alembic upgrade head` komutunu UYGULAMA ICI calistirir.

    Render Free planda konteyner surekli yeniden baslatilmaz; migration
    yalnizca Docker CMD'de bir kez deneniyordu. Neon gibi sunucu uyanma
    gecikmesi yastiginda bu sessizce basarisiz oluyor ve tum ekip/sohbet
    uclari "tablo bulunamadi" ile 500 veriyordu.

    Donus: True = sema hazir, False = migration calisamadi.
    """
    backend_dir = Path(__file__).resolve().parent.parent
    son_hata = ""

    for attempt in range(1, max_attempts + 1):
        try:
            proc = await asyncio.to_thread(
                subprocess.run,
                [sys.executable, "-m", "alembic", "upgrade", "head"],
                cwd=str(backend_dir),
                capture_output=True,
                text=True,
                timeout=180,
            )
            if proc.returncode == 0:
                logger.info("Alembic migration uygulandi: %s", (proc.stdout or "").strip()[-200:])
                return True
            son_hata = (proc.stderr or proc.stdout or "").strip()[-800:]
            logger.error(
                "alembic upgrade head basarisiz (%s/%s): %s",
                attempt, max_attempts, son_hata,
            )
        except Exception as exc:
            son_hata = f"{type(exc).__name__}: {exc}"
            logger.warning("Migration calistirilamadi (%s/%s)", attempt, max_attempts, exc_info=True)

        if attempt < max_attempts:
            # Neon'un uyanmasi 5-15 sn surabiliyor: 3 sn yerine daha sabirli
            # bir bekleme, migration'in ilk denemede patlamasini engelliyor.
            await asyncio.sleep(min(2 ** attempt, 10))

    logger.error("Migration HICBIR DENEMEDE BASARILI OLMADI: %s", son_hata)
    return False


async def missing_tables() -> list[str]:
    """Kritik tablolardan hangileri yok? (`/ready` ve loglar icin)."""
    eksik: list[str] = []
    try:
        async with engine.connect() as conn:
            if engine.dialect.name == "sqlite":
                mevcut = await conn.run_sync(
                    lambda sync_conn: set(sync_conn.dialect.get_table_names(sync_conn))
                )
                eksik.extend(tablo for tablo in CRITICAL_TABLES if tablo not in mevcut)
            else:
                # Tek sorgu: tablo basina bir gidis-gelis /ready'yi 5 saniyeye cikariyordu.
                sonuc = await conn.execute(
                    text("SELECT table_name FROM information_schema.tables WHERE table_schema='public'")
                )
                mevcut = set(sonuc.scalars())
                eksik.extend(tablo for tablo in CRITICAL_TABLES if tablo not in mevcut)
    except Exception:
        return ["<baglanti hatasi>"]
    return eksik


async def repair_schema() -> list[str]:
    """Eksik tablolari model tanimlarindan OLUSTURUR ve ne yaptigini doner.

    NEDEN GEREKI (canli sema bozuk):
      `alembic upgrade head` CANLI VERITABANINDA BASARILI DONUYOR ama
      tablolar yine yok. Sebep: `alembic_version` tablosu "head" yazili
      oldugu icin Alembic "bunu zaten yapmisim" deyip HICBIR SEY yapmiyor
      (no-op) — tablolar hic kurulmamis. Bu klasik "stamped ama eksik"
      durumudur; migration'a 5 kez tekrar etmek COZUM DEGILDIR.

      Bu yuzden migration'dan SONRA gercek sema DOGRULANIR ve eksik
      tablolar SQLAlchemy model tanimlarindan olusturulur.

    GUVENLIK:
      - `create_all` YALNIZCA YOKSA tabloyu olusturur (var olanlara dokunmaz),
        dolayisiyla hicbir mevcut veri silinmez.
      - Kolon farki da tamamlanir: tablo var ama `pinned_until` gibi yeni bir
        kolon eklenmisse, `create_all` eklemez; bu yuzden kolonlar ayrica
        dogrulanir ve eksik olan ALTER TABLE ile eklenir.
    """
    from app.db.base import Base
    import app.models  # noqa: F401  — tüm modelleri metadata'ya yükler
    from sqlalchemy import inspect as sa_inspect

    duzeltilen: list[str] = []
    try:
        async with engine.begin() as conn:
            # 1) Eksik tablolar: model tanimindan olustur.
            mevcut = await conn.run_sync(
                lambda c: set(sa_inspect(c).get_table_names())
            )
            eksik = [t for t in Base.metadata.tables if t not in mevcut]
            if eksik:
                logger.warning("Eksik tablolar bulundu, olusturuluyor: %s", eksik)
                # checkfirst=True: yalnizca eksikleri olusturur.
                await conn.run_sync(
                    lambda c: Base.metadata.create_all(c, checkfirst=True)
                )
                duzeltilen.extend(eksik)

            # 2) Eksik KOLONLAR: tablo var ama yeni kolon eklenmisse
            #    (create_all bunu yapmaz). Alembic'in ekledigi kolonlar
            #    boyle birakilmis olabilir.
            await conn.run_sync(lambda c: _eksik_kolonlari_ekle(c, sa_inspect(c)))
    except Exception:
        logger.error("Sema onarimi basarisiz", exc_info=True)
    return duzeltilen


def _eksik_kolonlari_ekle(conn, insp) -> None:
    """Var olan tablolarda eksik kolonlari ALTER TABLE ile ekler (senkron)."""
    from app.db.base import Base
    from sqlalchemy import text as sql_text

    for tablo_ad, tablo in Base.metadata.tables.items():
        try:
            mevcut = {c["name"] for c in insp.get_columns(tablo_ad)}
        except Exception:
            continue  # tablo yoksa create_all zaten halletti
        for kolon in tablo.columns:
            if kolon.name in mevcut:
                continue
            # BigInteger primary key vb. pratik tablolarda görülmez.
            ddl = kolon.compile(dialect=conn.dialect)
            try:
                conn.execute(sql_text(f"ALTER TABLE {tablo_ad} ADD COLUMN {ddl}"))
                logger.info("Eksik kolon eklendi: %s.%s", tablo_ad, kolon.name)
            except Exception:
                logger.warning(
                    "Kolon eklenemedi %s.%s", tablo_ad, kolon.name, exc_info=True
                )


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Uygulama baslangic ve kapanis olaylari.

    NEDEN BURADA MIGRATION CALISIYOR (Docker CMD'de degil):
    Kullanici canlida "Veritabani tablolari bulunamadi (migration calismamis)"
    ve "Ic sunucu hatasi" yasadi. Sebep su: migration yalnizca Docker CMD'de
    `alembic upgrade head` ile calisiyordu. Render'da DB birkac saniye gec
    aciliyor, migration sessizce basarisiz oluyor ve konteyner yine ayaga
    kaliyordu -> tablolar hic kurulmuyor, ilk istekte 500.

    Artik:
      1) Once `alembic upgrade head` UYGULAMA ICINDE calisir (5 deneme).
      2) Sonra tablo varligi DOGRULANIR; eksik tablo varsa acilisa da
         devam edilir ama `/ready` neyi bekledigimizi net soyler.
      3) `create_all` YINE CAGRILMAZ: Alembic ile yarismaya girip Neon'da
         DuplicateTable hatasina yol acardi.

    Render/Neon'da ilk baglanti bazen gec acildigi icin DB hazir olana dek
    kisa aralikla yeniden denenir.
    """
    max_attempts = 5
    for attempt in range(1, max_attempts + 1):
        try:
            async with engine.connect() as conn:
                await conn.execute(text("SELECT 1"))
            break
        except Exception:
            if attempt == max_attempts:
                logger.warning("DB %s denemede de acilmadi; uygulama yine de aciliyor", max_attempts)
            else:
                logger.warning("DB henuz hazir degil (deneme %s/%s)", attempt, max_attempts)
                await asyncio.sleep(2)

    # 2) Migration. BURASI ACILISI DURDURMAZ (onceki surumun hatasi):
    #    Render'da "tablolar yok" ile ayağa kalkmak kullaniciya 16 ayri
    #    500 gosteriyordu; ama tamamen acmayi reddetmek de yanlisti —
    #    Render konteyneri surekli yeniden baslatip donguye giriyordu.
    #    Dogru yol: migration calistir -> semayi DOGRULA -> eksigi ONAR.
    #
    #    HIZ (ilk giris beklemesi): sema zaten guncelse `alembic upgrade head`
    #    alt sureci BASLATILMAZ (Python+Alembic ic aktarma ~2-5 sn tasarruf).
    #    Hizli yol yalnizca iki sorgu atar; supheli her durumda (revision
    #    farkli, alembic_version yok, tablo eksik) eski akisa duser.
    if await schema_up_to_date():
        logger.info("Sema guncel: migration atlandi (hizli acilis).")
    else:
        await apply_migrations()

    # 3) Sema dogrulamasi ve onarimi.
    #    `alembic upgrade head` canli DB'de BASARILI donup tablolari
    #    YINE olusturmayabiliyor: `alembic_version` "head" yaziliysa
    #    Alembic isini "yapilmis" sayip no-op kalir. Buna karsi gercek
    #    tablo listesini okuyup eksikleri model tanimindan kuruyoruz.
    eksik_once = await missing_tables()
    if eksik_once:
        logger.warning("Sema dogrulamasi: %s tablo eksik, onariliyor", eksik_once)
        duzeltilen = await repair_schema()
        logger.info("Sema onarimi tamamlandi, olusturulanlar: %s", duzeltilen or "(hepsi mevcut)")
        kalan = await missing_tables()
        if kalan:
            # Onarim da yetmedi: acilis yine de surdurulur, ama acik mesaj
            # verilir ki Render loglarinda kacinmaz sebep gorunsun.
            logger.error(
                "ONARIMDAN SONRA DA EKSIK TABLOLAR: %s — migration'a elle bakin", kalan,
            )
        else:
            logger.info("Sema tamam: tum kritik tablolar mevcut")
    else:
        logger.info("Sema dogrulamasi: tum kritik tablolar mevcut")

    try:
        await bootstrap.ensure_bootstrap_admin()
        await bootstrap.migrate_legacy_names()
        # Demo icerik temizligi: seed'i kapatmak YETMEZ, canlidaki ornek
        # kayitlar kalirdi. Kullanici talebi: takvimde varsayilan planlar
        # olmasin, "adam kendisi doldursun". KULLANICIYA_AIT_MARKER=1 ile
        # bir kez calisir ve DEMO kayitlarini siler; sonraki acilislerde
        # kullanici KENDI verisini gorur (silme idempotenttir).
        await bootstrap.cleanup_demo_content()
    except Exception:
        # Sema hazir degilse admin bootstrap'i basarisiz olur; servis yine de
        # ayakta kalir ki Render restart dongusune girmesin, ama `/ready`
        # eksik tabloyu bildirir.
        logger.warning("Bootstrap basarisiz; sema eksik olabilir", exc_info=True)
    # Arka planda: mesaj sayisi cok olsa da sunucunun acilisi beklemez.
    donusum = asyncio.create_task(acilista_donustur())
    yield
    donusum.cancel()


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
_CORS_ALLOW_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"]
_CORS_ALLOW_HEADERS = ["Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With"]
_CORS_EXPOSE_HEADERS = ["Retry-After", "X-Auth-Reason"]

cors_middleware = CORSMiddleware(
    app=None,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX or None,
    allow_credentials=True,
    allow_methods=_CORS_ALLOW_METHODS,
    allow_headers=_CORS_ALLOW_HEADERS,
    expose_headers=_CORS_EXPOSE_HEADERS,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX or None,
    allow_credentials=True,
    allow_methods=_CORS_ALLOW_METHODS,
    allow_headers=_CORS_ALLOW_HEADERS,
    expose_headers=_CORS_EXPOSE_HEADERS,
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
    response.headers.setdefault("X-Permitted-Cross-Domain-Policies", "none")
    response.headers.setdefault(
        "Permissions-Policy", "camera=(), microphone=(), geolocation=()",
    )
    response.headers.setdefault(
        "Content-Security-Policy",
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    )
    # HSTS: yalnizca HTTPS uzerinden gelindiyse gonder (reverse-proxy dahil).
    if request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https":
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=31536000; includeSubDomains",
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
    # Site içeriği (ziyaretçi sitesi)
    "text": "Metin", "href": "Bağlantı", "src": "Görsel", "logo": "Logo",
    "photo": "Fotoğraf", "q": "Soru", "a": "Cevap", "year": "Yıl",
    "result": "Sonuç", "tagline": "Kısa tanıtım", "visitorDetail": "Anlatım",
    "body": "Yazı", "id": "Kısa ad", "label": "Düğme yazısı", "tag": "Tür",
    "team": "Ekip", "instagram": "Instagram", "school": "Okul sayfası",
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
        # Hangi tablo eksik? Kullanici "hangi migration" diye tahmin yurutmesin.
        eksik_tablo = "?"
        if 'relation "' in exc_text:
            eksik_tablo = exc_text.split('relation "', 1)[1].split('"', 1)[0]
        detail = (
            f"Veritabanı şeması eksik (“{eksik_tablo}” tablosu yok). "
            "Migration çalışmamış — Render’da Manual Deploy yapın; uygulama açılışta "
            "migration’ı kendisi uygular (birkaç saniye sürebilir)."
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
app.include_router(kod_arena_router, prefix="/api/v1")
app.include_router(kuzgun_router, prefix="/api/v1")
app.include_router(gecis_router, prefix="/api/v1")
app.include_router(site_content_router, prefix="/api/v1")
# Vitrin modelleri: kullanici aginda GitHub'a erisilemiyorsa model
# sunucudan gelir (bkz. app/api/v1/showroom.py).
app.include_router(showroom_router, prefix="/api/v1")


@app.get("/healthz", tags=["Health"], response_class=PlainTextResponse)
async def healthz():
    """Cron job ve keep-alive için veritabanına dokunmayan hafif sağlık ucu."""
    return PlainTextResponse("OK", status_code=200)


@app.get("/health", tags=["Health"])
async def health_check():
    """Sağlık kontrolü endpoint'i (DB'ye dokunmaz; Render saglik kontrolu icin).

    NOT: Bu uç KASITLI olarak DB'ye DOKUNMAZ — Render'ın konteyner
    sağlık kontrolü ve dış keep-alive ping'leri (GitHub Actions cron)
    burada saniyelik yanıt almalıdır. DB durumunu öğrenmek isteyen
    `/ready` ucuna baksın (ucuz değil, gerçeği söyler).
    """
    return {"status": "ok", "service": "klup-envanter-api"}


@app.get("/ready", tags=["Health"])
async def readiness_check():
    """DB ve tablo hazirligini raporlar; migration bitmeden 503 doner.

    `bootstrap_admin` alani admin hesabinin durumunu soyler:
    - "olusturuldu"  -> admin bu acilista olusturuldu
    - "guncellendi"  -> admin vardi, eksik alani tamamlandi
    - "hazir"        -> admin zaten vardi
    - "atlandi"      -> BOOTSTRAP_ADMIN_EMAIL/PASSWORD env'i eksik
    - "hata"         -> DB hatasi (loglara bakin)
    Ayrinti (kullanici adi, hata metni) herkese acik yanita yazilmaz.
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
                "detail": "Veritabanı şeması eksik — migration çalışmamış.",
                "missing_tables": await missing_tables(),
                "bootstrap_admin": bootstrap.genel_durum(),
            },
        )
    # Baglanti ve `users` tablosu yerinde; diger kritik tablolari da tek tek
    # dogrula. Kullanici "ekip silemiyorum / 500 aliyorum" dediginde eksik
    # tablo adini buradan gorebiliyoruz.
    eksik = await missing_tables()
    if eksik:
        logger.error("Kritik tablolar eksik: %s", eksik)
        return JSONResponse(
            status_code=503,
            content={
                "status": "not_ready",
                "detail": f"Eksik tablolar: {', '.join(eksik)} — migration çalışmamış.",
                "missing_tables": eksik,
                "bootstrap_admin": bootstrap.genel_durum(),
            },
        )
    return {
        "status": "ready",
        "service": "klup-envanter-api",
        "bootstrap_admin": bootstrap.genel_durum(),
        "message_encryption": sifreleme_acik(),
    }


@app.get("/api/health", tags=["Health"], include_in_schema=False)
async def health_check_legacy():
    """Eski health check endpoint'i (geriye uyumluluk için)."""
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)