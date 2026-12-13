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
        r"|https://czalsoftware\.pages\.dev"
        r"|http://(localhost|127\.0\.0\.1)(:\d+)?"
        r")$"
    )
    # Giris/kayit bruteforce denemelerine karsi IP basina sinir (slowapi).
    # Lokal SQLite gelistirmesinde otomatik kapatilir (asagidaki validator).
    RATE_LIMIT_ENABLED: bool = True
    LOGIN_RATE_LIMIT: str = "30/minute"
    REGISTER_RATE_LIMIT: str = "10/minute"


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
    BOOTSTRAP_ADMIN_FULL_NAME: str = "Site Yöneticisi"
    BOOTSTRAP_ADMIN_TEAM_ROLE: str = "Admin"

    # True yaparsan uygulama her acilista admin sifrelerini sifirlar.
    BOOTSTRAP_ADMIN_FORCE_PASSWORD: bool = False

    # ── E-posta ────────────────────────────────────────────────────────
    # İKİ YOL VAR; ikisi de aynı `send_mail_detailed()` içinden seçilir.
    #
    # (A) SMTP — Gmail/Brevo/Mailgun. Render ÜCRETSİZ planda SMTP çıkışını
    #     engelliyor: `OSError: [Errno 101] Network is unreachable`.
    #     Bu bir parola hatası DEĞİLDİR, ağ katmanında olur.
    #
    # (B) RESEND_API_KEY — HTTP API. Render yalnız SMTP portlarını kapatır,
    #     HTTPS (443) serbesttir; bu yüzden ücretsiz planda da ÇALIŞIR.
    #     Resend: 3.000 e-posta/ay ücretsiz, kredi kartı gerekmez.
    #     Kazanım: RESEND_API_KEY doluysa SMTP'ye hiç girilmez.
    #
    # GÜVENLİK: Anahtarı/parolayı ASLA koda yazmayın; yalnızca Render
    # dashboard > Environment'ta tutun.
    #
    # SMTP_HOST varsayılanı Gmail'dir: kullanıcı "smtp bilgilerini kaydettim"
    # dediğinde genelde yalnızca SMTP_USER/SMTP_PASSWORD girilir; host boş
    # kalınca `is_configured()` False döner ve arayüz "e-posta kapalı" gösterir.
    # Host'u özellikle boş bırakan (e-postayı kapatmak isteyen) `SMTP_HOST=""`
    # yazabilir — `model_fields_set` ile ayırt edilir.
    #
    # RESEND_API_KEY doluyken SMTP_USER/SMTP_PASSWORD gerekmez:
    # `is_configured()` API anahtarına bakar ve SMTP'ye hiç dokunmaz.
    RESEND_API_KEY: str = ""     # Resend > API Keys > Create API Key
    RESEND_FROM: str = ""         # ör. "KLUP <onay@senin-domainin.com>"
    SMTP_HOST: str = "smtp.gmail.com"  # ör. "smtp.gmail.com"
    SMTP_PORT: int = 587         # Gmail TLS için 587 (465 = SSL, desteklenmez)
    SMTP_USER: str = ""          # ör. "kulup@gmail.com"
    SMTP_PASSWORD: str = ""      # UYGULAMA PAROLASI (16 haneli), hesap şifresi değil
    SMTP_FROM: str = ""          # boşsa SMTP_USER kullanılır
    # Şifre sıfırlama bağlantısında kullanılacak site adresi. Boşsa Render
    # canlı ortamında `FRONTEND_URL`'e düşer.
    FRONTEND_URL: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )

    @model_validator(mode="after")
    def _uretimde_guvenli_varsayilanlari_reddet(self):
        """Üretim dağıtımında zayıf SECRET_KEY ile açılışı engelle.

        Lokal SQLite geliştirmede varsayılan SECRET_KEY'e izin verilir;
        ama gerçek bir Postgres DATABASE_URL varken varsayılan SECRET_KEY
        kalırsa uygulama açılmaz. Böylece güçsüz imzayla token üretilmez.
        """
        if "sqlite" not in (self.DATABASE_URL or ""):
            if self.SECRET_KEY in (
                "dev-secret-key-change-in-production",
                "change-this-secret-before-production",
                "secret",
            ):
                raise ValueError(
                    "SECRET_KEY üretim ortamında değiştirilmelidir "
                    "(Render dashboard > Environment)."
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


@lru_cache
def get_settings() -> Settings:
    return Settings()