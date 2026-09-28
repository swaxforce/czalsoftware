from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List, Any
from functools import lru_cache
from pydantic import field_validator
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
    ]
    # CORS_ORIGINS listesini elle guncellemek zorunda kalmamak icin ek regex.
    # Cloudflare Workers/Pages, Vercel, Netlify, Render ve localhost'un
    # herhangi bir portundan gelen istekleri kabul eder.
    CORS_ORIGIN_REGEX: str = (
        r"https://([a-z0-9-]+\.)*(workers\.dev|pages\.dev|vercel\.app|netlify\.app|onrender\.com|github\.io)"
        r"|http://(localhost|127\.0\.0\.1)(:\d+)?"
    )

    # Kalici (bootstrap) admin hesaplari.
    # Uygulama her acilista bu hesaplarin var oldugundan emin olur; varsa
    # rollerini admin + active=true yapar, yoksa olusturur. Boylece Neon
    # sifirlansa bile panele giris yapabileceginiz hesaplar kalir.
    # Varsayilan olarak hem ordexastudios@gmail.com hem keremberkboy2@gmail.com tanimlidir.
    BOOTSTRAP_ADMIN_USERNAME: str = "Berk Boy"
    BOOTSTRAP_ADMIN_EMAIL: str = "ordexastudios@gmail.com"
    BOOTSTRAP_ADMIN_PASSWORD: str = "berkboy.08"
    BOOTSTRAP_ADMIN_FULL_NAME: str = "Kerem Berk Boy"
    BOOTSTRAP_ADMIN_TEAM_ROLE: str = "Kurucu / Admin"

    # Ikinci bootstrap admin hesabi
    BOOTSTRAP_ADMIN2_USERNAME: str = "Kerem Berk"
    BOOTSTRAP_ADMIN2_EMAIL: str = "keremberkboy2@gmail.com"
    BOOTSTRAP_ADMIN2_PASSWORD: str = "berkboy.08"
    BOOTSTRAP_ADMIN2_FULL_NAME: str = "Kerem Berk Boy"
    BOOTSTRAP_ADMIN2_TEAM_ROLE: str = "Kurucu / Admin"

    # True yaparsan uygulama her acilista admin sifrelerini sifirlar.
    BOOTSTRAP_ADMIN_FORCE_PASSWORD: bool = False

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )

    _normalize_db = field_validator("DATABASE_URL", mode="before")(_normalize_db_url)
    _parse_cors_origins = field_validator("CORS_ORIGINS", mode="before")(_parse_cors)


@lru_cache
def get_settings() -> Settings:
    return Settings()