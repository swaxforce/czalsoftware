import hashlib
import hmac
from datetime import datetime, timedelta, timezone
from typing import Optional
import jwt
from jwt import InvalidTokenError
from passlib.context import CryptContext
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from app.core.config import get_settings

settings = get_settings()

# bcrypt has a 72-byte limit, so we use a custom handler
pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto",
    bcrypt__rounds=12,
)

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")


def _truncate_bcrypt(password: str) -> str:
    """bcrypt 72 byte sınırını çok-baytlı UTF-8 karakterleri bozmadan uygular."""
    encoded = (password or "").encode("utf-8")
    if len(encoded) <= 72:
        return password or ""
    return encoded[:72].decode("utf-8", errors="ignore")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Şifreyi doğrula (UTF-8 72 byte güvenli kesme ile)."""
    return pwd_context.verify(_truncate_bcrypt(plain_password), hashed_password)


def get_password_hash(password: str) -> str:
    """Şifreyi hash'le (UTF-8 72 byte güvenli kesme ile)."""
    return pwd_context.hash(_truncate_bcrypt(password))


PASSWORD_MIN_LENGTH = 8

# Yönetim paneli 2026'da şifresiz açılan hesaplara herkesçe bilinen tek bir
# şifre veriyordu. Şifrenin kendisi koda yazılmaz, yalnız özeti durur.
_ESKI_ORTAK_SIFRE = "9d7c16a28cc6eb5d92bc4a952a028d32926ebe9568ee5da9444ec2464110ed4a"


def eski_ortak_sifre_mi(password: str) -> bool:
    ozet = hashlib.sha256(f"czal-eski-ortak:{password or ''}".encode("utf-8")).hexdigest()
    return hmac.compare_digest(ozet, _ESKI_ORTAK_SIFRE)

COMMON_PASSWORDS = frozenset({
    "password", "12345678", "qwerty123", "admin123", "letmein1",
    "sifre123", "parola12", "123456789", "11111111", "00000000",
})


def password_strength(password: str) -> dict:
    """Sifre guclulugunu 0-4 arasi puanla; frontend gostergesiyle ayni mantik.

    Kriterler: uzunluk>=8, uzunluk>=12, buyuk+ kucuk harf, rakam, sembol.
    Yaygin zayif sifreler her zaman 0-1 bandinda kalir.
    """
    pw = password or ""
    feedback: list[str] = []
    lowered = pw.lower()
    if eski_ortak_sifre_mi(pw):
        return {
            "score": 0,
            "label": "Çok zayıf",
            "feedback": ["Bu şifre eskiden ortak kullanılıyordu, başka bir şifre seç."],
        }
    if lowered in COMMON_PASSWORDS or lowered in {"keremberk", "ordexa", "ordexastudios"}:
        return {
            "score": 0,
            "label": "Çok zayıf",
            "feedback": ["Çok yaygın bir şifre, tahmin edilmesi kolay."],
        }

    score = 0
    if len(pw) >= PASSWORD_MIN_LENGTH:
        score += 1
    else:
        feedback.append(f"En az {PASSWORD_MIN_LENGTH} karakter olmalı.")
    if len(pw) >= 12:
        score += 1
    has_lower = any(c.islower() for c in pw)
    has_upper = any(c.isupper() for c in pw)
    if has_lower and has_upper:
        score += 1
    else:
        feedback.append("Büyük ve küçük harfi birlikte kullanın.")
    if any(c.isdigit() for c in pw):
        score += 1
    else:
        feedback.append("En az bir rakam ekleyin.")
    if any(not c.isalnum() for c in pw):
        score += 1
    else:
        feedback.append("En az bir sembol ekleyin (!, ?, *, ...).")

    score = max(0, min(4, score - (0 if len(pw) >= PASSWORD_MIN_LENGTH else 1)))
    labels = {0: "Çok zayıf", 1: "Zayıf", 2: "Orta", 3: "Güçlü", 4: "Çok güçlü"}
    return {"score": score, "label": labels[score], "feedback": feedback}


def _jwt_key() -> jwt.Key:
    """JWT anahtarini algoritmasina bagli hazirla.

    PyJWT 3 duz metin anahtari reddedecek; bugunden `jwt.Key` kullaniyoruz.
    """
    return jwt.Key.load(settings.SECRET_KEY, settings.ALGORITHM)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Access token oluştur."""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire, "type": "access"})
    encoded_jwt = jwt.encode(to_encode, _jwt_key(), algorithm=settings.ALGORITHM)
    return encoded_jwt


def create_refresh_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Refresh token oluştur."""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    to_encode.update({"exp": expire, "type": "refresh"})
    encoded_jwt = jwt.encode(to_encode, _jwt_key(), algorithm=settings.ALGORITHM)
    return encoded_jwt


def decode_token(token: str) -> Optional[dict]:
    """Token'ı decode et ve payload döndür."""
    try:
        payload = jwt.decode(token, _jwt_key(), algorithms=[settings.ALGORITHM])
        return payload
    except InvalidTokenError:
        return None


def verify_token_type(payload: dict, token_type: str) -> bool:
    """Token tipini doğrula."""
    return payload.get("type") == token_type