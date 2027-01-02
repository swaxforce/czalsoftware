from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List, Any
from functools import lru_cache
from pydantic import field_validator, model_validator
import json


def _parse_cors(v: Any) -> List[str]:
    if isinstance(v, list):
        return [str(x) for x in v]
    if isinstance(v, str):
        s = v.strip()
        if not s:
            return []
        if s.startswith("["):
            try:
                parsed = json.loads(s)
                if isinstance(parsed, list):
                    return [str(x) for x in parsed]
            except Exception:
                pass
        return [x.strip().strip('"').strip("'") for x in s.split(",") if x.strip()]
    return v


def _normalize_db_url(v: Any) -> Any:
    if not isinstance(v, str):
        return v
    url = v.strip().strip('"').strip("'")
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://"):]
    if url.startswith("postgresql://") and "+psycopg" not in url.split("://")[0]:
        return "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


def normalize_async_url(url: str) -> str:
    """App runtime (async SQLAlchemy) icin URL normalize et.

    Render/Neon bazen `postgresql://...` (surucusuz) verir.
    Async engine psycopg v3 ile calistigi icin `postgresql+psycopg://`
    formuna ceviriyoruz. Ayni sekilde `postgres://` kisayolu da
    destekleniyor. SQLite URL'lerine dokunmuyoruz.
    """
    return _normalize_db_url(url)


class Settings(BaseSettings):
    DATABASE_URL: str = "sqlite+aiosqlite:///./klup_envanter.db"
    SECRET_KEY: str = "dev-secret-key-change-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    # Any tipinde tutuyoruz: pydantic-settings 2.5.2'de List[str] alanlar
    # env var'i JSON olarak decode etmeye calisip virgullu degerde patliyor.
    # Validator her formati List[str]'e ceviriyor.
    CORS_ORIGINS: Any = [
        "http://localhost:3000",
        "http://localhost:5173",
        "http://localhost:8080",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:8080",
        # Canli (Render) ortami icin bilinen frontend adresleri
        "https://klup-frontend.keremberkboy2.workers.dev",
        "https://czal-software.onrender.com",
        # Stok takip sitesi (ayni API, ayni hesaplar).
        "https://czal-stok.onrender.com",
        "https://klup-frontend.onrender.com",
    ]
    # CORS_ORIGINS listesini elle guncellemek zorunda kalmamak icin ek regex.
    # Yalnızca kulübün kendi Cloudflare adresi kabul edilir; herkese açık
    # *.workers.dev / *.github.io kalıpları bilinçli olarak kaldırıldı.
    CORS_ORIGIN_REGEX: str = (
        r"^(?:"
        r"https://klup-frontend\.keremberkboy2\.workers\.dev"
        r"|https://klup-frontend\.onrender\.com"
        # Yeni alan adi (Render servis adi degistirildiginde kullanilir).
        r"|https://czal-software\.onrender\.com"
        r"|https://czal-stok\.onrender\.com"
        r"|https://czalsoftware\.pages\.dev"
        r"|http://(localhost|127\.0\.0\.1)(:\d+)?"
        r")$"
    )
    # Giris/kayit/dogrulama bruteforce denemelerine karsi IP ve hesap bazli sinir.
    # Lokal SQLite gelistirmesinde slowapi otomatik kapatilir (asagidaki validator).
    RATE_LIMIT_ENABLED: bool = True
    BRUTEFORCE_PROTECTION_ENABLED: bool = True
    LOGIN_RATE_LIMIT: str = "10/minute"
    REGISTER_RATE_LIMIT: str = "10/minute"
    VERIFY_RATE_LIMIT: str = "10/minute"
    # Kuzgun uygulamasının sunucusu üyelik sorarken bu anahtarı gönderir
    # (app/api/v1/kuzgun.py). Boşsa ya da 32 karakterden kısaysa uç kapalıdır.
    KUZGUN_UYELIK_ANAHTARI: str = ""
    KUZGUN_RATE_LIMIT: str = "30/minute"


    # Kalici (bootstrap) admin hesabi. Varsayilan e-posta BOS tutulur;
    # gercek deger Render dashboard > Environment > BOOTSTRAP_ADMIN_EMAIL
    # olarak girilir (ornegin kendi gmail adresin). Boylece kisisel e-posta
    # GitHub gecmisine sizmaz. Uygulama her acilista bu hesabin var oldugundan
    # emin olur; varsa rolunu admin + active=true yapar, yoksa olusturur.
    # GUVENLIK: Sifrenin varsayilani da BOSTUR. Gercek sifreyi asla koda yazmayin;
    # Render dashboard > Environment > BOOTSTRAP_ADMIN_PASSWORD olarak girin.
    # E-posta veya sifre bossa hesap olusturulmaz/dogrulanmaz (sessizce atlanir).
    BOOTSTRAP_ADMIN_USERNAME: str = "Admin"
    BOOTSTRAP_ADMIN_EMAIL: str = ""
    BOOTSTRAP_ADMIN_PASSWORD: str = ""
    # Mesaj şifreleme (bkz. app/core/mesaj_sifreleme.py). Boşsa yeni mesajlar
    # düz yazılır. Değeri kaybolursa şifreli mesajlar açılamaz.
    MESSAGE_ENCRYPTION_KEY: str = ""
    # Anahtar değiştirilirse eskileri virgülle buraya (okumak için).
    MESSAGE_ENCRYPTION_OLD_KEYS: str = ""
    # Açılışta var olan mesajlara ne yapılsın: "" dokunma, "encrypt" düz
    # olanları şifrele, "decrypt" hepsini düz metne döndür (geri dönüş yolu).
    MESSAGE_ENCRYPTION_BACKFILL: str = ""
    BOOTSTRAP_ADMIN_FULL_NAME: str = "Site Yöneticisi"
    BOOTSTRAP_ADMIN_TEAM_ROLE: str = "Admin"

    # True yaparsan uygulama her acilista admin sifrelerini sifirlar.
    BOOTSTRAP_ADMIN_FORCE_PASSWORD: bool = False

    # ── E-posta ────────────────────────────────────────────────────────
    # DÖRT YOL VAR; hepsi `send_mail_detailed()` içinden öncelik sırasıyla seçilir:
    #
    # (1) MAIL_WEBHOOK_URL + MAIL_WEBHOOK_SECRET (ÖNERİLEN — TELEFON/KART/DOMAIN YOK):
    #     Google Apps Script Web App "Gmail Köprüsü" (`docs/gmail-bridge.gs`).
    #     HTTPS (443) üzerinden çalışır, Render ücretsiz planda engellenmez.
    #     Standart ücretsiz Gmail hesabıyla günde 100 alıcıya kadar ücretsizdir;
    #     yalnız `MailApp.sendEmail` kullanır (gelen kutusunu okuyamaz).
    #
    # (2) BREVO_API_KEY — Opsiyonel HTTP API (300/gün ücretsiz, tek Gmail yeterli).
    #
    # (3) RESEND_API_KEY — Opsiyonel HTTP API (GitHub ile giriş, telefon yok;
    #     3.000/ay ücretsiz, özel alan adı ister).
    #
    # (4) SMTP — Gmail/Mailgun. Render ÜCRETSİZ planda SMTP çıkışını
    #     engelliyor: `OSError: [Errno 101] Network is unreachable`.
    #
    # GÜVENLİK: Anahtarı/parolayı ASLA koda yazmayın; yalnızca Render
    # dashboard > Environment'ta tutun.
    MAIL_WEBHOOK_URL: str = ""       # Google Apps Script /exec adresi
    MAIL_WEBHOOK_SECRET: str = ""    # Apps Script Properties'teki gizli anahtar
    MAIL_WEBHOOK_FROM_NAME: str = "CZAL Software"
    BREVO_API_KEY: str = ""          # Opsiyonel: Brevo > SMTP & API > API Keys
    BREVO_FROM: str = ""             # ör. "CZAL Software <adres@gmail.com>"
    RESEND_API_KEY: str = ""         # Opsiyonel: Resend > API Keys
    RESEND_FROM: str = ""            # ör. "CZAL Software <onay@senin-domainin.com>"
    SMTP_HOST: str = "smtp.gmail.com"  # ör. "smtp.gmail.com"
    SMTP_PORT: int = 587             # Gmail TLS için 587 (465 = SSL, desteklenmez)
    SMTP_USER: str = ""              # ör. "kulup@gmail.com"
    SMTP_PASSWORD: str = ""          # UYGULAMA PAROLASI (16 haneli), hesap şifresi değil
    SMTP_FROM: str = ""              # boşsa SMTP_USER kullanılır
    # E-posta doğrulama zorunluluğu:
    #   "auto"   -> e-posta sağlayıcısı kuruluysa zorunlu (varsayılan, sıfır kırılma)
    #   "always" -> her zaman zorunlu
    #   "off"    -> kapalı
    EMAIL_VERIFICATION_MODE: str = "auto"
    # E-posta bağlantılarında kullanılacak site adresi. Boşsa Render
    # canlı ortamında `FRONTEND_URL`'e düşer.
    FRONTEND_URL: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )

    @field_validator("ALGORITHM", mode="before")
    @classmethod
    def _guvenli_algoritma(cls, v: Any) -> str:
        alg = str(v or "HS256").strip().upper()
        if alg not in ("HS256", "HS384", "HS512"):
            raise ValueError("ALGORITHM yalnızca HS256, HS384 veya HS512 olabilir.")
        return alg

    @field_validator("EMAIL_VERIFICATION_MODE", mode="before")
    @classmethod
    def _dogrulama_modu(cls, v: Any) -> str:
        mode = str(v or "auto").strip().lower()
        if mode not in ("auto", "always", "off"):
            raise ValueError("EMAIL_VERIFICATION_MODE yalnızca auto, always veya off olabilir.")
        return mode

    @model_validator(mode="after")
    def _uretimde_guvenli_varsayilanlari_reddet(self):
        """Üretim dağıtımında zayıf SECRET_KEY ile açılışı engelle.

        Lokal SQLite geliştirmede varsayılan SECRET_KEY'e izin verilir;
        ama gerçek bir Postgres DATABASE_URL varken varsayılan veya kısa
        SECRET_KEY kalırsa uygulama açılmaz.
        """
        db_url = (self.DATABASE_URL or "").strip().lower()
        is_sqlite = db_url.startswith("sqlite")
        if not is_sqlite:
            weak_defaults = {
                "",
                "dev-secret-key-change-in-production",
                "change-this-secret-before-production",
                "your-secret-key-here-change-in-production",
                "secret",
                "changeme",
                "change-me",
            }
            if (self.SECRET_KEY or "").strip().lower() in weak_defaults or len((self.SECRET_KEY or "").strip()) < 32:
                raise ValueError(
                    "SECRET_KEY üretim ortamında en az 32 karakterli rastgele bir değerle "
                    "değiştirilmelidir (Render dashboard > Environment)."
                )
        else:
            # Lokal test/gelistirme: ayni IP'den yuzlerce login normaldir;
            # hiz siniri yanlis alarm uretmesin diye kapatilir. Ortam degiskeni
            # ile acikca istendiyse (model_fields_set) saygi gorulur.
            if "RATE_LIMIT_ENABLED" not in self.model_fields_set:
                self.RATE_LIMIT_ENABLED = False
        return self

    _normalize_db = field_validator("DATABASE_URL", mode="before")(_normalize_db_url)
    _parse_cors_origins = field_validator("CORS_ORIGINS", mode="before")(_parse_cors)


def email_verification_required() -> bool:
    """Yeni kayıtlarda e-posta doğrulamasının zorunlu olup olmadığını döner."""
    from app.core.mailer import is_configured as mail_configured

    mode = (get_settings().EMAIL_VERIFICATION_MODE or "auto").strip().lower()
    if mode == "always":
        return True
    if mode == "off":
        return False
    return bool(mail_configured())


@lru_cache
def get_settings() -> Settings:
    return Settings()