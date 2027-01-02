from datetime import datetime, timedelta, timezone
import hmac
import logging
import secrets
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.exc import IntegrityError, OperationalError
from app.core.bruteforce import bruteforce_guard, get_client_ip
from app.core.ratelimit import limiter
from app.core.security import (
    verify_password,
    eski_ortak_sifre_mi,
    get_password_hash,
    create_access_token,
    create_refresh_token,
    decode_token,
    verify_token_type,
    password_strength,
    PASSWORD_MIN_LENGTH,
)
from app.core.config import email_verification_required, get_settings
from app.db.session import get_db
from app.models.audit_log import AuditLog
from app.models.chat import ChatMessage, LoanRequest, MaintenanceLog, TeamMember
from app.models.club import TeamMessage, TeamTask
from app.models.email_verification import (
    EmailVerificationToken,
    VERIFY_CODE_TTL_MINUTES,
    VERIFY_MAX_ATTEMPTS,
    VERIFY_RESEND_COOLDOWN_SECONDS,
    generate_verification_code,
    hash_verification_code,
)
from app.models.equipment_assignment import EquipmentAssignment
from app.models.item import Item
from app.models.note import Note
from app.models.stock_movement import StockMovement
from app.models.transaction import Transaction
from app.models.user import User, UserRole
from app.schemas.auth import Token, TokenData, RefreshTokenRequest
from app.schemas.user import (
    DirectoryEntry, OwnAccountUpdate, UserCreate, UserRead, UserReadWithTokens, UserUpdate,
    PasswordResetRequest, PasswordResetConfirm,
    EmailVerificationConfirm, EmailVerificationResend,
    MailTestRequest,
)
from app.api.deps import get_current_active_user, get_own_account, require_admin, require_admin_or_yetkili
from app.core.mailer import active_provider as mail_active_provider
from app.core.mailer import is_configured as mail_configured
from app.core.mailer import frontend_url, send_mail, send_mail_detailed

from app.models.password_reset import (
    PasswordResetToken,
    RESET_TOKEN_TTL_MINUTES,
    generate_reset_token,
    hash_reset_token,
)

logger = logging.getLogger("klup.auth")
settings = get_settings()
router = APIRouter(prefix="/auth", tags=["Authentication"])

# Bilinmeyen kullanıcı girişinde sabit-zaman (timing side-channel) savunması.
_DUMMY_PASSWORD_HASH = get_password_hash(secrets.token_urlsafe(32))

_VERIFY_RESEND_SAME_ANSWER = (
    "Eğer bu hesap doğrulanmayı bekliyorsa yeni bir 6 haneli doğrulama kodu "
    "gönderildi. Gelen kutunu (ve spam) kontrol et."
)


async def _issue_verification_code(db: AsyncSession, user: User) -> str:
    """Önceki kullanılmamış kodları geçersizleştirip yeni 6 haneli kod üretir.

    SQLAlchemy autoflush tuzağından kaçınmak için UPDATE önce commit edilir,
    ardından yeni satır eklenir.
    """
    raw_code, code_hash = generate_verification_code(user.id)
    now = datetime.now(timezone.utc)
    await db.execute(
        EmailVerificationToken.__table__.update()
        .where(
            EmailVerificationToken.__table__.c.user_id == user.id,
            EmailVerificationToken.__table__.c.used_at.is_(None),
        )
        .values(used_at=now)
    )
    await db.commit()
    db.add(
        EmailVerificationToken(
            user_id=user.id,
            code_hash=code_hash,
            expires_at=now + timedelta(minutes=VERIFY_CODE_TTL_MINUTES),
        )
    )
    await db.commit()
    return raw_code


def _site_adresi() -> str:
    return (settings.FRONTEND_URL or frontend_url() or "https://czal-software.onrender.com").rstrip("/")


async def _send_verification_email(user: User, code: str) -> bool:
    return await send_mail(
        to=user.email,
        subject="Kulüp sitesi doğrulama kodun (CZAL Software)",
        body=(
            f"Merhaba {user.full_name or user.username},\n\n"
            f"Kulüp sitesindeki \"{user.username}\" üyeliğini doğrulamak için bu 6 haneli kodu gir "
            f"({VERIFY_CODE_TTL_MINUTES} dakika geçerli):\n\n"
            f"    {code}\n\n"
            f"Kod yalnız şu sitede geçer: {_site_adresi()}\n"
            "Kod Arena'nın üyeliği ayrıdır, bu kod orada çalışmaz. "
            "Yeni kod istersen önceki kod geçersiz olur.\n\n"
            "Bu kaydı sen yapmadıysan bu e-postayı yok sayabilirsin.\n\n"
            "CZAL Software"
        ),
    )


@router.get("/config")
async def get_auth_config():
    """Herkese açık (sır içermeyen) kimlik doğrulama ve güvenlik yapılandırması."""
    current = get_settings()
    return {
        "mail_enabled": bool(mail_configured()),
        "mail_provider": mail_active_provider(),
        "email_verification_required": bool(email_verification_required()),
        "bruteforce_protection": bool(current.BRUTEFORCE_PROTECTION_ENABLED),
    }


@router.post("/register", response_model=UserRead, status_code=status.HTTP_201_CREATED)
@limiter.limit(settings.REGISTER_RATE_LIMIT)
async def register(request: Request, user_data: UserCreate, db: AsyncSession = Depends(get_db)):
    """
    Yeni üyelik başvurusu. Herkes junior + pasif (onay bekliyor) olarak açılır.
    Admin onaylayınca (active=true) giriş yapabilir. Token DÖNMEZ.
    - **username**: Benzersiz kullanıcı adı (3-50 karakter)
    - **email**: Geçerli e-posta adresi
    - **password**: Şifre (en az 8 karakter, güçlülük önerisi döner)
    """
    try:
        result = await db.execute(
            select(User).where(func.lower(User.username) == user_data.username.strip().lower())
        )
    except OperationalError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Veritabanı şu anda hazır değil (migration sürüyor olabilir). 1-2 dakika bekleyip tekrar deneyin.",
        )
    if result.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bu kullanıcı adı zaten kullanılıyor"
        )
    try:
        result = await db.execute(
            select(User).where(func.lower(User.email) == user_data.email.strip().lower())
        )
    except OperationalError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Veritabanı şu anda hazır değil (migration sürüyor olabilir). 1-2 dakika bekleyip tekrar deneyin.",
        )
    if result.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bu e-posta adresi zaten kayıtlı"
        )
    strength = password_strength(user_data.password)
    if strength["score"] < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Şifre çok zayıf. En az 8 karakter; büyük-küçük harf, rakam ve "
                "sembol içeren bir şifre seçin. " + " ".join(strength["feedback"])
            ).strip(),
        )
    verification_required = email_verification_required()
    password_hash = get_password_hash(user_data.password)
    user = User(
        username=user_data.username.strip(),
        email=user_data.email.strip().lower(),
        password_hash=password_hash,
        # Guvenlik: rol ve aktiflik her zaman sunucu tarafinda sabitlenir.
        # Istek icinde role=admin gonderilse bile yok sayilir.
        role=UserRole.JUNIOR,
        category=user_data.category,
        active=False,
        email_verified=not verification_required,
        grade=None,  # Sinif/bolum alani kaldirildi
        team_role=user_data.team_role,
        project_association=user_data.project_association,
        full_name=user_data.full_name,
        phone=user_data.phone,
    )
    db.add(user)
    try:
        await db.commit()
        await db.refresh(user)
    except IntegrityError:
        await db.rollback()
        logger.warning("Kayıt sırasında IntegrityError (username=%s)", user_data.username.strip())
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kayıt oluşturulamadı. Kullanıcı adı veya e-posta zaten kullanılıyor olabilir.",
        )
    if verification_required and mail_configured():
        code = await _issue_verification_code(db, user)
        await _send_verification_email(user, code)
    return UserRead.model_validate(user)


@router.post("/verify-email")
@limiter.limit(settings.VERIFY_RATE_LIMIT)
async def verify_email(
    request: Request,
    payload: EmailVerificationConfirm,
    db: AsyncSession = Depends(get_db),
):
    """6 haneli tek kullanımlık kod ile e-posta adresini doğrular."""
    ip = get_client_ip(request)
    identifier = (payload.identifier or "").strip().lower()
    retry = bruteforce_guard.check_allowed("verify", ip, identifier)
    if retry > 0:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Çok fazla hatalı doğrulama denemesi. {retry} saniye sonra tekrar dene.",
            headers={"Retry-After": str(retry)},
        )

    code = (payload.code or "").strip()
    if len(code) != 6 or not code.isascii() or not code.isdigit():
        bruteforce_guard.record_failure("verify", ip, identifier)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Doğrulama kodu 6 haneli rakam olmalıdır.",
        )

    user = (
        await db.execute(
            select(User).where(
                (func.lower(User.username) == identifier)
                | (func.lower(User.email) == identifier)
            )
        )
    ).scalar_one_or_none()
    if user is None:
        lock_sec = bruteforce_guard.record_failure("verify", ip, identifier)
        if lock_sec > 0:
            db.add(AuditLog(
                user_id=None,
                action="auth.verify_locked",
                entity_type="auth",
                details={"identifier": identifier[:64], "ip": ip, "retry_after": lock_sec},
            ))
            await db.commit()
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Çok fazla hatalı doğrulama denemesi. {lock_sec} saniye sonra tekrar dene.",
                headers={"Retry-After": str(lock_sec)},
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Doğrulama kodu geçersiz veya süresi dolmuş.",
        )

    token = (
        await db.execute(
            select(EmailVerificationToken)
            .where(EmailVerificationToken.user_id == user.id)
            .order_by(EmailVerificationToken.created_at.desc(), EmailVerificationToken.id.desc())
            .limit(1)
        )
    ).scalar_one_or_none()

    if token is None or not token.is_usable():
        lock_sec = bruteforce_guard.record_failure("verify", ip, identifier)
        if lock_sec > 0:
            db.add(AuditLog(
                user_id=user.id,
                action="auth.verify_locked",
                entity_type="auth",
                details={"identifier": identifier[:64], "ip": ip, "retry_after": lock_sec},
            ))
            await db.commit()
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Çok fazla hatalı doğrulama denemesi. {retry or lock_sec} saniye sonra tekrar dene.",
                headers={"Retry-After": str(lock_sec)},
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Doğrulama kodu geçersiz veya süresi dolmuş.",
        )

    expected_hash = hash_verification_code(user.id, code)
    if not hmac.compare_digest(token.code_hash, expected_hash):
        token.attempts = (token.attempts or 0) + 1
        if token.attempts >= VERIFY_MAX_ATTEMPTS:
            token.used_at = datetime.now(timezone.utc)
        lock_sec = bruteforce_guard.record_failure("verify", ip, identifier)
        if lock_sec > 0:
            db.add(AuditLog(
                user_id=user.id,
                action="auth.verify_locked",
                entity_type="auth",
                details={"identifier": identifier[:64], "ip": ip, "retry_after": lock_sec},
            ))
        await db.commit()
        if lock_sec > 0:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Çok fazla hatalı doğrulama denemesi. {lock_sec} saniye sonra tekrar dene.",
                headers={"Retry-After": str(lock_sec)},
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Doğrulama kodu hatalı veya süresi dolmuş.",
        )

    token.used_at = datetime.now(timezone.utc)
    user.email_verified = True
    db.add(AuditLog(
        user_id=user.id,
        action="user.email_verified",
        entity_type="user",
        entity_id=user.id,
        details={"username": user.username},
    ))
    await db.commit()
    bruteforce_guard.record_success("verify", ip, identifier)
    return {
        "message": (
            "E-posta adresin doğrulandı."
            if user.active
            else "E-posta adresin doğrulandı. Yönetici onayı sonrası giriş yapabilirsin."
        ),
        "email_verified": True,
        "active": user.active,
    }


@router.post("/resend-verification")
@limiter.limit(settings.REGISTER_RATE_LIMIT)
async def resend_verification(
    request: Request,
    payload: EmailVerificationResend,
    background: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    """Doğrulama kodunu yeniden gönderir (60 sn kullanıcı başı bekleme + sızıntısız yanıt)."""
    identifier = (payload.identifier or "").strip().lower()
    mail_enabled = bool(mail_configured())
    if not mail_enabled:
        return {"message": _VERIFY_RESEND_SAME_ANSWER, "mail_enabled": False}

    user = (
        await db.execute(
            select(User).where(
                (func.lower(User.username) == identifier)
                | (func.lower(User.email) == identifier)
            )
        )
    ).scalar_one_or_none()
    if user is not None and not user.email_verified:
        latest = (
            await db.execute(
                select(EmailVerificationToken)
                .where(EmailVerificationToken.user_id == user.id)
                .order_by(EmailVerificationToken.created_at.desc(), EmailVerificationToken.id.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        now = datetime.now(timezone.utc)
        on_cooldown = False
        if latest is not None and latest.created_at is not None:
            created = latest.created_at
            if created.tzinfo is None:
                created = created.replace(tzinfo=timezone.utc)
            if (now - created).total_seconds() < VERIFY_RESEND_COOLDOWN_SECONDS:
                on_cooldown = True
        if not on_cooldown:
            code = await _issue_verification_code(db, user)
            await db.refresh(user)
            # Yanıttan sonra gider: bekleme süresi hesabın varlığını ele vermesin.
            background.add_task(_send_verification_email, user, code)

    return {"message": _VERIFY_RESEND_SAME_ANSWER, "mail_enabled": True}


@router.post("/login", response_model=Token)
@limiter.limit(settings.LOGIN_RATE_LIMIT)
async def login(request: Request, form_data: OAuth2PasswordRequestForm = Depends(), db: AsyncSession = Depends(get_db)):
    """
    Kullanıcı girişi (OAuth2 compatible).
    - **username**: Kullanıcı adı veya e-posta (büyük/küçük harf duyarsız)
    - **password**: Şifre
    """
    ip = get_client_ip(request)
    identifier = (form_data.username or "").strip().lower()

    retry = bruteforce_guard.check_allowed("login", ip, identifier)
    if retry > 0:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Çok fazla hatalı giriş denemesi. {retry} saniye sonra tekrar dene.",
            headers={"Retry-After": str(retry)},
        )

    db_lookup_failed = False
    try:
        result = await db.execute(
            select(User).where(
                (func.lower(User.username) == identifier) | (func.lower(User.email) == identifier)
            )
        )
        user = result.scalar_one_or_none()
    except OperationalError:
        db_lookup_failed = True
        user = None
    if db_lookup_failed:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Veritabanı şu anda hazır değil (migration sürüyor olabilir). 1-2 dakika bekleyip tekrar deneyin.",
        )
    if not user:
        verify_password(form_data.password, _DUMMY_PASSWORD_HASH)
        lock_sec = bruteforce_guard.record_failure("login", ip, identifier)
        if lock_sec > 0:
            db.add(AuditLog(
                user_id=None,
                action="auth.login_locked",
                entity_type="auth",
                details={"identifier": identifier[:64], "ip": ip, "retry_after": lock_sec},
            ))
            await db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Geçersiz kullanıcı adı veya şifre",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not verify_password(form_data.password, user.password_hash):
        lock_sec = bruteforce_guard.record_failure("login", ip, identifier)
        if lock_sec > 0:
            db.add(AuditLog(
                user_id=user.id,
                action="auth.login_locked",
                entity_type="auth",
                details={"identifier": identifier[:64], "ip": ip, "retry_after": lock_sec},
            ))
            await db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Geçersiz kullanıcı adı veya şifre",
            headers={"WWW-Authenticate": "Bearer"},
        )
    bruteforce_guard.record_success("login", ip, identifier)
    if email_verification_required() and not user.email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="E-posta adresin henüz doğrulanmamış. Gelen kutundaki 6 haneli kodu gir.",
            headers={"X-Auth-Reason": "email_unverified"},
        )
    if not user.active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hesabın henüz admin onayında. Onay sonrası giriş yapabilirsin.",
        )
    if eski_ortak_sifre_mi(form_data.password) and not user.must_change_password:
        user.must_change_password = True
        await db.commit()
        await db.refresh(user)
    access_token = create_access_token(
        data={"sub": user.username, "user_id": user.id, "username": user.username, "role": user.role.value}
    )
    refresh_token = create_refresh_token(
        data={"sub": user.username, "user_id": user.id, "username": user.username, "role": user.role.value}
    )
    return Token(
        access_token=access_token,
        refresh_token=refresh_token,
        token_type="bearer",
        expires_in=get_settings().ACCESS_TOKEN_EXPIRE_MINUTES * 60
    )


def _token_user_response(user: User) -> dict:
    """Access ve refresh token yükünü tek yerden üretir."""
    payload = {
        "sub": user.username,
        "user_id": user.id,
        "username": user.username,
        "role": user.role.value,
    }
    return {
        "access_token": create_access_token(data=payload),
        "refresh_token": create_refresh_token(data=payload),
        "token_type": "bearer",
        "expires_in": get_settings().ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    }


@router.post("/refresh", response_model=Token)
@limiter.limit(settings.LOGIN_RATE_LIMIT)
async def refresh_token(
    request: Request,
    body: RefreshTokenRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Access token yenileme.
    - **refresh_token**: Geçerli refresh token
    """
    payload = decode_token(body.refresh_token)
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Geçersiz refresh token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not verify_token_type(payload, "refresh"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Geçersiz token tipi",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user_id: int = payload.get("user_id")
    if user_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Geçersiz token payload",
            headers={"WWW-Authenticate": "Bearer"},
        )
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Kullanıcı bulunamadı",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.active:
        # Hesabı kapatılan/pasifleşen kullanıcı refresh ile geri dönemez.
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Hesabın pasif; giriş için yöneticiyle iletişime geç",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return Token(**_token_user_response(user))
@router.get("/password-strength")
async def check_password_strength(password: str = ""):
    """Kayit formu yazarken canli guc gostergesi icin (sifre loglanmaz)."""
    return password_strength(password[:100])
# ── Şifremi unuttum ────────────────────────────────────────────────────────
# Güvenlik kararı — HESAP VAR/YOK BİLGİSİ SIZMAZ:
# "Bu e-posta kayıtlı mı?" diye ayrım yapmak, saldırgana sistemin hangi
# adreslerin kayıtlı olduğunu (kim üye, kim değil) otomatik olarak sızdırır.
# Bu yüzden istek, hesap bulunsun bulunmasın, daima AYNI mesajı döner:
#   "Eğer bu hesap kayıtlıysa sıfırlama bağlantısı gönderildi."
# Gerçek kullanıcı ise e-postasını kontrol eder; var olmayan hesap farkı anlaşılmaz.
_RESET_SAME_ANSWER = (
    "Eğer bu hesap kayıtlıysa şifre sıfırlama bağlantısı gönderildi. "
    "Gelen kutunu (ve spam) kontrol et."
)
async def _sifre_maili_yeni_gitti(db: AsyncSession, user_id: int) -> bool:
    """Bu üyeye son bir dakikada şifre maili gitti mi? Kutusu mailla doldurulamasın."""
    son = (
        await db.execute(
            select(PasswordResetToken.created_at)
            .where(PasswordResetToken.user_id == user_id)
            .order_by(PasswordResetToken.id.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    if son is None:
        return False
    if son.tzinfo is None:
        son = son.replace(tzinfo=timezone.utc)
    return (datetime.now(timezone.utc) - son).total_seconds() < VERIFY_RESEND_COOLDOWN_SECONDS


@router.post("/password-reset/request")
@limiter.limit(settings.REGISTER_RATE_LIMIT)
async def request_password_reset(
    request: Request,
    payload: PasswordResetRequest,
    background: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    """Şifre sıfırlama bağlantısı iste.
    Güvenlik: Kullanıcı varlığı AÇIKLANMAZ (hesap sızıntısı). Tüm durumlarda
    aynı mesaj döner. Pasif (active=false) hesaplar da jeton alır ama giriş
    zaten kapalı olduğu için bu bir güvenlik açığı değildir; yine de e-posta
    gider, kullanıcı yöneticisine döner.
    """
    identifier = payload.identifier.strip().lower()
    user = (
        await db.execute(
            select(User).where(
                (func.lower(User.username) == identifier)
                | (func.lower(User.email) == identifier)
            )
        )
    ).scalar_one_or_none()
    # SMTP kurulu degilse hicbir sey denemeyip ayni yaniti donuyoruz: kullanici
    # "calismiyor" bilgisiyle SMTP'nin kapali oldugunu ogrense de bu bir
    # bilgi sizintisi degildir (ozellik belirtmemeyiz).
    if not mail_configured():
        return {"message": _RESET_SAME_ANSWER, "mail_enabled": False}
    if user is not None and not await _sifre_maili_yeni_gitti(db, user.id):
        raw_token, token_hash = generate_reset_token()
        # Kullanici birden fazla kez isterse eski (kullanilmayan) jetonlari
        # gecersizlestiriyoruz: yalnizca EN YENI jeton calisir.
        #
        # ONEMLI: Once UPDATE'i COMMIT edip, SONRA yeni jetonu ekliyoruz.
        # Tek bir transaction'ta `execute(update...)` + `add()` birlikte
        # calistirilirsa SQLAlchemy autoflush, yeni satiri UPDATE'in
        # kapsamina alip `used_at` degerini hemen dolduruyor; boylece yeni
        # jeton "kullanilmis" doguyor ve kullanici baglantiyi kullanamiyor.
        await db.execute(
            PasswordResetToken.__table__.update()
            .where(
                PasswordResetToken.__table__.c.user_id == user.id,
                PasswordResetToken.__table__.c.used_at.is_(None),
            )
            .values(used_at=func.now())
        )
        await db.commit()
        db.add(
            PasswordResetToken(user_id=user.id, token_hash=token_hash)
        )
        await db.commit()
        await db.refresh(user)
        # Jeton adresin # bölümünde: tarayıcı orayı sunucuya göndermez, kayıtlara düşmez.
        link = f"{_site_adresi()}/#/sifre-yenile/{raw_token}"
        # Yanıttan sonra gider: bekleme süresi hesabın varlığını ele vermesin.
        background.add_task(
            send_mail,
            to=user.email,
            subject="Kulüp sitesi şifreni yenile (CZAL Software)",
            body=(
                f"Merhaba {user.full_name or user.username},\n\n"
                f"Kulüp sitesindeki \"{user.username}\" üyeliğine yeni şifre belirlemek için "
                f"bu bağlantıyı aç ({RESET_TOKEN_TTL_MINUTES} dakika geçerli, bir kez kullanılır):\n\n"
                f"{link}\n\n"
                "Bunu sen istemediysen hiçbir şey yapma, şifren değişmez.\n\n"
                "CZAL Software"
            ),
        )
    return {"message": _RESET_SAME_ANSWER, "mail_enabled": True}
@router.post("/password-reset/confirm")
@limiter.limit(settings.LOGIN_RATE_LIMIT)
async def confirm_password_reset(
    request: Request,
    payload: PasswordResetConfirm,
    db: AsyncSession = Depends(get_db),
):
    """E-postadaki jetonla yeni şifre belirler.
    Jeton TEK KULLANIMLIKTIR ve süresi dolmuşsa reddedilir. Başarılı
    sıfırlamada jeton `used_at` ile işaretlenir; ikinci kez kullanılamaz.
    NOT: Tokenlar JWT (stateless) olduğu için "şifremi değiştirdim, açık
    oturumları kapat" davranışı burada YAPILMAZ. Kullanıcı giriş ekranından
    çıkış yapıp yeniden girmesi yeterlidir.
    """
    token_hash = hash_reset_token(payload.token)
    row = (
        await db.execute(
            select(PasswordResetToken).where(
                PasswordResetToken.token_hash == token_hash
            ).with_for_update()
        )
    ).scalar_one_or_none()
    # Jeton bulunamazsa, kullanılmışsa veya süresi dolmuşsa AYNI hata döner:
    # hangi durumun olduğunu ayrım ettirmek istemiyoruz.
    if row is None or not row.is_usable():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bu sıfırlama bağlantısı geçersiz veya süresi dolmuş. Lütfen tekrar iste.",
        )
    strength = password_strength(payload.new_password)
    if strength["score"] < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Şifre çok zayıf. En az 8 karakter; büyük-küçük harf, rakam ve "
                "sembol içeren bir şifre seçin. " + " ".join(strength["feedback"])
            ).strip(),
        )
    user = await db.get(User, row.user_id)
    if user is None:
        # Hesap silinmis; jetonu gecersizlestirip hata don.
        row.used_at = func.now()
        await db.commit()
        raise HTTPException(status_code=400, detail="Hesap bulunamadı.")
    user.password_hash = get_password_hash(payload.new_password)
    user.must_change_password = False
    # Bağlantı yalnız üyenin kutusuna gider; açan kişi adresin sahibidir.
    user.email_verified = True
    # Jetonu tek kullanimlik yap.
    row.used_at = func.now()
    db.add(AuditLog(
        user_id=user.id, action="user.password_reset", entity_type="user",
        entity_id=user.id, details={"username": user.username},
    ))
    await db.commit()
    return {"message": "Şifren güncellendi. Yeni şifrenle giriş yapabilirsin."}
@router.get("/me", response_model=UserRead)
async def get_me(current_user: User = Depends(get_own_account)):
    """
    Mevcut kullanıcı bilgilerini getir.
    """
    return UserRead.model_validate(current_user)
@router.put("/me", response_model=UserRead)
async def update_me(
    payload: OwnAccountUpdate,
    current_user: User = Depends(get_own_account),
    db: AsyncSession = Depends(get_db),
):
    """Kullanıcı kendi profilindeki üyelik alanlarını güncelleyebilir; rol/active değişmez."""
    from app.core.security import get_password_hash as _hash
    data = payload.model_dump(exclude_unset=True, exclude_none=True)
    data.pop("role", None)
    data.pop("active", None)
    data.pop("grade", None)  # Sinif/bolum alani kaldirildi
    data.pop("is_owner", None)
    data.pop("email_verified", None)
    new_password = data.pop("password", None)
    current_password = data.pop("current_password", None)
    new_email = data.get("email")
    email_changes = bool(new_email) and new_email.strip().lower() != (current_user.email or "").lower()
    # Acik unutulan bir oturum hesabi ele gecirmeye yetmesin. Ortak sifreden
    # cikan uye az once giris yaptigi icin yeniden sorulmaz.
    if (new_password or email_changes) and not current_user.must_change_password:
        if not current_password or not verify_password(current_password, current_user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Şifreni ya da e-postanı değiştirmek için mevcut şifreni doğru yaz.",
            )
    if current_user.must_change_password and not new_password:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Devam etmek için önce yeni bir şifre belirle.",
        )
    if new_password:
        strength = password_strength(new_password)
        if strength["score"] < 2:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "Şifre çok zayıf. En az 8 karakter; büyük-küçük harf, rakam ve "
                    "sembol içeren bir şifre seçin. " + " ".join(strength["feedback"])
                ).strip(),
            )
    for key, value in data.items():
        setattr(current_user, key, value)
    if new_password:
        current_user.password_hash = _hash(new_password)
        if current_user.must_change_password:
            current_user.must_change_password = False
            db.add(AuditLog(
                user_id=current_user.id, action="user.shared_password_replaced",
                entity_type="user", entity_id=current_user.id,
                details={"username": current_user.username},
            ))
    try:
        await db.commit()
        await db.refresh(current_user)
    except IntegrityError as exc:
        await db.rollback()
        logger.warning("Profile update integrity error: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bu kullanıcı adı veya e-posta zaten kullanılıyor",
        )
    return current_user
@router.get("/users/pending", response_model=list[UserRead])
async def list_pending_users(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_yetkili),
):
    """Onay bekleyen üyelik başvuruları (active=false)."""
    result = await db.execute(select(User).where(User.active == False).order_by(User.created_at))  # noqa: E712
    return result.scalars().all()
@router.post("/users/{user_id}/approve", response_model=UserRead)
async def approve_user(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    """Üyelik başvurusunu onayla (active=true yap)."""
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    user.active = True
    db.add(AuditLog(
        user_id=current_user.id, action="user.approved", entity_type="user",
        entity_id=user.id, details={"username": user.username},
    ))
    try:
        await db.commit()
        await db.refresh(user)
    except IntegrityError as exc:
        await db.rollback()
        logger.warning("User update integrity error: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bu kullanıcı adı veya e-posta zaten kullanılıyor",
        )
    return user
@router.post("/users/{user_id}/reject", status_code=status.HTTP_204_NO_CONTENT)
async def reject_user(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    """Üyelik başvurusunu reddet (başvuru kaydını kalıcı olarak sil).

    Neden 500 veriyordu: kayıt silinirken kullanıcıya FK ile bağlı satırlar
    (ekip üyeliği, zimmet) varsa veritabanı `ForeignKeyViolation` fırlatıyordu
    ve kullanıcı yalnızca "İç sunucu hatası" görüyordu.

    Daha sonra yapılan düzeltme (kullanıcı geri bildirimi) — 409 ENGELİ
    KALDIRILDI: "Bu başvuru silinemiyor çünkü kişi kayıtlarda: not: 1".
    Not ve sohbet mesajı kullanıcının KENDİ verisi değil, reddedilen
    başvuruyla gelen yan veriydi; bunlar zaten aşağıda otomatik siliniyordu.
    Engellemek tutarsızdı: kullanıcıdan "önce notları sil" isteyip, notu
    kimin sileceğini söylemedik. Artık yan veri (not, mesaj) önce temizlenir;
    yalnızca GERÇEKten kayıt tutan şeyler (ekip üyeliği, zimmet) 409 verir
    ve ne yapılması gerektiğini açıkça yazar.
    """
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Kendi hesabınızı reddedemezsiniz")
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    if user.is_owner:
        raise HTTPException(status_code=403, detail="Kurucu hesap silinemez")
    if current_user.role != UserRole.ADMIN and user.role != UserRole.JUNIOR:
        raise HTTPException(status_code=403, detail="Bu başvuruyu reddetme yetkin yok")
    if user.role == UserRole.ADMIN and user.active:
        remaining_admins = (
            await db.execute(
                select(User).where(
                    User.role == UserRole.ADMIN,
                    User.active == True,  # noqa: E712
                    User.id != user.id,
                )
            )
        ).scalars().all()
        if not remaining_admins:
            raise HTTPException(status_code=400, detail="Son aktif admin silinemez")

    # Hiç onaylanmamış başvurunun ekip üyeliği iz değil artıktır; engel sayılmaz.
    if not user.active:
        await db.execute(delete(TeamMember).where(TeamMember.user_id == user.id))
    await _hesabi_sil(
        db, user, current_user, "user.rejected",
        "Bu başvuru silinemiyor çünkü kişi kayıtlarda: {engeller}. Ekip üyeliğini "
        "çıkarın, zimmetli ürünü iade edin. Stok hareketi ya da eski zimmet kaydı "
        "olan hesap, geçmiş bozulmasın diye silinmez; hesap kapalı kalır.",
    )


async def _hesabi_sil(
    db: AsyncSession, user: User, yapan: User, islem: str, engel_mesaji: str
) -> None:
    """Hesabı kalıcı siler; zimmet ve stok geçmişi varsa 409 verip dokunmaz.

    Kişinin denetim kayıtları durur, yalnız hesap bağı kopar. Eskiden bu bağ
    silmeyi engelliyordu: e-postasını doğrulayan her başvuru kendi doğrulama
    kaydı yüzünden "ekipte ya da zimmetli" diye silinemiyordu.
    """
    bagli = await _bagli_kayit_sayilari(db, user.id)
    engeller = [f"{ad}: {adet}" for ad, adet in bagli.items() if adet > 0]
    if engeller:
        await db.rollback()
        raise HTTPException(
            status_code=409, detail=engel_mesaji.format(engeller=", ".join(engeller))
        )

    # Yan veri (not, mesaj, doğrulama kodu) hesapla birlikte gider.
    for model in (Note, ChatMessage, EmailVerificationToken):
        await db.execute(delete(model).where(model.user_id == user.id))

    kayitlar = (await db.execute(select(AuditLog).where(AuditLog.user_id == user.id))).scalars()
    for kayit in kayitlar:
        kayit.user_id = None
        kayit.details = {**(kayit.details or {}), "silinen_hesap": user.id}
    await db.flush()
    hesap_id = user.id
    for sutun in (
        ChatMessage.pinned_by_id, LoanRequest.decided_by_id, MaintenanceLog.created_by_id,
        TeamMember.added_by_id, TeamMessage.user_id, TeamTask.assignee_id, TeamTask.created_by,
    ):
        await db.execute(
            update(sutun.class_).where(sutun == user.id).values({sutun.key: None})
            .execution_options(synchronize_session=False)
        )

    db.add(AuditLog(
        user_id=yapan.id, action=islem, entity_type="user",
        entity_id=user.id, details={"username": user.username, "role": user.role.value},
    ))
    try:
        await db.delete(user)
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        logger.error("Hesap silinemedi (user_id=%s): %s", hesap_id, exc.orig)
        raise HTTPException(
            status_code=409,
            detail="Hesap silinemedi: hâlâ ona bağlı bir kayıt var. Sayfayı yenileyip tekrar dene.",
        ) from exc


async def _bagli_kayit_sayilari(db: AsyncSession, user_id: int) -> dict[str, int]:
    """Kullanıcıya bağlı, silmeyi engelleyen kayıtların sayısı."""
    sonuc: dict[str, int] = {}
    for ad, model, kosul in (
        ("ekip üyeliği", TeamMember, TeamMember.user_id == user_id),
        ("zimmet kaydı", EquipmentAssignment, or_(
            EquipmentAssignment.user_id == user_id, EquipmentAssignment.assigned_by_id == user_id,
        )),
        ("üzerinde görünen ürün", Item, Item.holder_id == user_id),
        ("ödünç talebi", LoanRequest, LoanRequest.user_id == user_id),
        ("stok hareketi", StockMovement, StockMovement.user_id == user_id),
        ("ürün işlemi", Transaction, Transaction.user_id == user_id),
    ):
        try:
            sonuc[ad] = (
                await db.execute(select(func.count()).select_from(model).where(kosul))
            ).scalar_one()
        except Exception as exc:
            logger.warning("Bağlı kayıt sayısı okunamadı (%s, user_id=%s): %s", ad, user_id, exc)
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Bağlı kayıtlar kontrol edilemedi. Lütfen tekrar deneyin.",
            ) from exc
    return sonuc


@router.get("/directory", response_model=list[DirectoryEntry])
async def member_directory(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    """Aktif uyelerin dizini (her rol icin acik, hassas veri icermez).
    Amac: "Kimler var?" sorusu panelde kalsin; e-posta/telefon sizmaz.
    """
    result = await db.execute(
        select(User)
        .where(User.active == True)  # noqa: E712
        .order_by(User.full_name, User.username)
    )
    return [
        {
            "id": u.id,
            "full_name": u.full_name or u.username,
            "team_role": u.team_role,
            "category": u.category.value if u.category else None,
            "role": u.role.value,
            # Profilde kayitli foto kartta da gorunsun (DirectoryEntry'de alan
            # vardi ama cevap burada kuruluyordu ve avatar_url HIC eklenmemisti).
            "avatar_url": u.avatar_url,
        }
        for u in result.scalars().all()
    ]
@router.get("/users", response_model=list[UserRead])
async def list_users(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_yetkili),
):
    result = await db.execute(select(User).order_by(User.username))
    return result.scalars().all()
@router.post("/users", response_model=UserRead, status_code=status.HTTP_201_CREATED)
async def create_user_by_staff(
    user_data: UserCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    """
    Panelden (onay akisini beklemeden) aktif kullanıcı oluşturur.
    - Rol seçilebilir: junior / senior / admin
    - `admin` rolünü sadece admin hesabı atayabilir.
    """
    if user_data.role == UserRole.ADMIN and current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin rolünü sadece admin hesabı atayabilir",
        )
    if eski_ortak_sifre_mi(user_data.password):
        raise HTTPException(status_code=400, detail="Bu şifre eskiden ortak kullanılıyordu, başka bir şifre seç.")
    username = user_data.username.strip()
    email = user_data.email.strip().lower()
    existing = await db.execute(
        select(User).where(
            (func.lower(User.username) == username.lower()) | (func.lower(User.email) == email)
        )
    )
    if existing.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bu kullanıcı adı veya e-posta zaten kayıtlı",
        )
    user = User(
        username=username,
        email=email,
        password_hash=get_password_hash(user_data.password),
        role=user_data.role,
        category=user_data.category,
        active=user_data.active,
        email_verified=True,
        team_role=user_data.team_role,
        project_association=user_data.project_association,
        full_name=user_data.full_name,
        phone=user_data.phone,
    )
    db.add(user)
    try:
        await db.commit()
        await db.refresh(user)
    except IntegrityError:
        await db.rollback()
        logger.warning("Panelden kullanıcı eklenirken IntegrityError (username=%s)", username)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kayıt oluşturulamadı. Kullanıcı adı veya e-posta zaten kullanılıyor olabilir.",
        )
    return user
@router.put("/users/{user_id}", response_model=UserRead)
async def update_user(
    user_id: int,
    payload: UserUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_yetkili),
):
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    # Parçalı güncelleme: formdan boş ("") gelen alanlar validator'de None'a
    # çevrildi; None olan alanlara dokunulmaz ("boş bırak → değiştirme").
    data = payload.model_dump(exclude_unset=True, exclude_none=True)
    data.pop("is_owner", None)
    data.pop("email_verified", None)
    is_admin = current_user.role == UserRole.ADMIN
    password = data.pop("password", None)
    requested_role = data.get("role")
    requested_active = data.get("active")
    # Kurucu (owner) hesabı korunur: tüm adminler aynı yetkilere sahiptir ama
    # kurucuyu başka bir yönetici düşüremez, pasifleştiremez, profilini
    # değiştiremez. Kurucu kendi hesabında profilini güncelleyebilir; rolü ve
    # aktifliği kilitlidir (kazara kilitlenme olmasın).
    if user.is_owner:
        if user.id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="Kurucu hesabı başka bir yönetici tarafından değiştirilemez",
            )
        if requested_role is not None and requested_role != UserRole.ADMIN:
            raise HTTPException(status_code=403, detail="Kurucu hesabın rolü düşürülemez")
        if requested_active is False:
            raise HTTPException(status_code=403, detail="Kurucu hesap pasifleştirilemez")
    if not is_admin:
        # Senior kendi yetkisini yükseltemesin, hesap kapatamasın ve
        # admin/senior hesaplarına dokunamasın.
        if user.role != UserRole.JUNIOR or user.id == current_user.id:
            raise HTTPException(status_code=403, detail="Bu hesabı güncelleme yetkin yok")
        if requested_role not in (None, UserRole.JUNIOR):
            raise HTTPException(status_code=403, detail="Rol değişikliği yalnızca admin tarafından yapılır")
        if requested_active is not None:
            raise HTTPException(status_code=403, detail="Aktiflik değişikliği yalnızca admin tarafından yapılır")
        if password:
            raise HTTPException(status_code=403, detail="Şifre değişikliği yalnızca admin tarafından yapılır")
        data.pop("role", None)
        data.pop("active", None)
    role_changed = (
        is_admin and "role" in data and data["role"] is not None and data["role"] != user.role
    )
    old_role = user.role
    old_active = user.active
    for key, value in data.items():
        setattr(user, key, value)
    if password:
        if not is_admin:
            raise HTTPException(status_code=403, detail="Şifre değişikliği yalnızca admin tarafından yapılır")
        # NOT: "password" bir kolon değil; eskiden setattr ile sessizce
        # kayboluyordu (şifre hiç değişmiyordu). Artik hash'lenip yazılıyor.
        if eski_ortak_sifre_mi(password):
            raise HTTPException(status_code=400, detail="Bu şifre eskiden ortak kullanılıyordu, başka bir şifre seç.")
        user.password_hash = get_password_hash(password)
        user.must_change_password = False
    if role_changed:
        db.add(AuditLog(
            user_id=current_user.id, action="user.role_changed", entity_type="user",
            entity_id=user.id,
            details={"username": user.username, "old_role": old_role.value, "new_role": user.role.value},
        ))
    if is_admin and requested_active is not None and requested_active != old_active:
        # Pasifleştirme/aktivasyon da (PUT üzerinden) denetim kaydına düşmeli.
        db.add(AuditLog(
            user_id=current_user.id,
            action="user.deactivated" if requested_active is False else "user.activated",
            entity_type="user", entity_id=user.id,
            details={"username": user.username, "active": requested_active},
        ))
    try:
        await db.commit()
        await db.refresh(user)
    except IntegrityError as exc:
        await db.rollback()
        logger.warning("User update integrity error: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bu kullanıcı adı veya e-posta zaten kullanılıyor",
        )
    return user
@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(
    user_id: int,
    current_user: User = Depends(require_admin_or_yetkili),
    db: AsyncSession = Depends(get_db),
):
    """Kullanıcıyı SİL (kalıcı).

    ⚠️ DAVRANIŞ DEĞİŞTİ — Kullanıcı geri bildirimi:
    "Kullanıcı silerken kayıt silindi diyor ama kullanıcılardan silinmiyor
    ve başvurular kısmına düşüyor." Yani `DELETE /users/{id}` eskiden yalnızca
    `active = False` yapıyordu (pasifleştirme) ve 204 döndüğü için arayüz
    "Kayıt silindi 🗑️" diyordu. Ama kayıt VERİTABANINDA DURUYORDU; pasif
    hesap ise yönetim listesinde "başvuru" olarak görünüyordu.

    Artık iki ayrı işlem var ve ikisi de dürüst davranıyor:
      - `DELETE /users/{id}`            -> KALICI SİLİM (bu uç).
      - `POST /users/{id}/deactivate`   -> pasifleştirme (kayıt korunur).

    Güvenlik: kullanıcıya ait operasyonel geçmiş (ürün zimmeti, stok hareketi,
    ekip üyeliği) sessizce silinmez — bunlar varsa 409 döner ve ne yapılması
    gerektiği yazılır. Yan veri (not, sohbet mesajı) otomatik temizlenir.
    """
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Kendi hesabınızı silemezsiniz")
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    if user.is_owner:
        raise HTTPException(status_code=403, detail="Kurucu hesap silinemez")
    if current_user.role != UserRole.ADMIN and user.role != UserRole.JUNIOR:
        raise HTTPException(status_code=403, detail="Bu hesabı silme yetkin yok")
    if user.role == UserRole.ADMIN and user.active:
        remaining_admins = (
            await db.execute(
                select(User).where(
                    User.role == UserRole.ADMIN,
                    User.active == True,  # noqa: E712
                    User.id != user.id,
                )
            )
        ).scalars().all()
        if not remaining_admins:
            raise HTTPException(status_code=400, detail="Son aktif admin silinemez")

    await _hesabi_sil(
        db, user, current_user, "user.deleted",
        "Bu kullanıcı silinemedi, çünkü kayıtları var: {engeller}. Önce ekip üyeliğini "
        "çıkarın veya zimmetli ürünü iade edin. Kaydı geçmişiyle korumak isterseniz "
        "'pasifleştir' seçeneğini kullanın.",
    )


@router.post("/users/{user_id}/deactivate", status_code=status.HTTP_204_NO_CONTENT)
async def deactivate_user(
    user_id: int,
    current_user: User = Depends(require_admin_or_yetkili),
    db: AsyncSession = Depends(get_db),
):
    """Kullanıcıyı PASİFLEŞTİR: kayıt kalır, giriş kapatılır.

    Önceden `DELETE /users/{id}` bunu sessizce yapıp "silindi" izlenimi
    veriyordu; bu yüzden ayrı ve AÇIK BİR uç olarak ayrıldı. Geçmişi silmek
    istemeyen yönetici bu seçeneği kullanır.
    """
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Kendi hesabınızı pasifleştiremezsiniz")
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    if user.is_owner:
        raise HTTPException(status_code=403, detail="Kurucu hesap pasifleştirilemez")
    if current_user.role != UserRole.ADMIN and (
        user.role != UserRole.JUNIOR or not user.active
    ):
        raise HTTPException(status_code=403, detail="Bu hesabı pasifleştirme yetkin yok")
    if user.role == UserRole.ADMIN and user.active:
        remaining_admins = (
            await db.execute(
                select(User).where(
                    User.role == UserRole.ADMIN,
                    User.active == True,  # noqa: E712
                    User.id != user.id,
                )
            )
        ).scalars().all()
        if not remaining_admins:
            raise HTTPException(status_code=400, detail="Son aktif admin pasifleştirilemez")
    user.active = False
    db.add(AuditLog(
        user_id=current_user.id, action="user.deactivated", entity_type="user",
        entity_id=user.id, details={"username": user.username, "role": user.role.value},
    ))
    await db.commit()
@router.post("/mail-test")
@limiter.limit(settings.REGISTER_RATE_LIMIT)
async def mail_test(
    request: Request,
    payload: MailTestRequest,
    current_user: User = Depends(require_admin),
):
    """Yonnetici e-posta gonderim testi — GERCEK SMTP hatasini dondurur.
    Sifre sifirlama akisinda hatalar bilerek yutulur (hesap var/yok
    bilgisi sizmasin diye); boylece "gonderildi dedi ama gelmedi"
    durumunun nedeni gorulemez. Bu admin ucu gercek taniyi verir:
    or. Gmail 535 kimlik dogrulama hatasi, ag hatasi, SMTP kapali.
    Yalnizca admin cagirabilir; sifre/parola ASLA donmez.
    """
    to = (payload.to or "").strip() or (current_user.email or "")
    if not to:
        raise HTTPException(status_code=400, detail="Alici adresi gerekli")
    ok, detail = await send_mail_detailed(
        to=to,
        subject="CZAL Software — Kulüp Envanter: E-posta testi",
        body=(
            "Bu bir test e-postasıdır.\n\n"
            "Bu iletiyi gördüyseniz panelin e-posta gönderimi çalışıyor.\n"
            "— CZAL Software — Kulüp Envanter"
        ),
    )
    return {"ok": ok, "to": to, "configured": mail_configured(), "detail": detail}
@router.post("/logout")
async def logout():
    """
    Çıkış yap (client tarafında token silinir, server tarafında blacklist eklenebilir).
    """
    return {"message": "Başarıyla çıkış yapıldı"}