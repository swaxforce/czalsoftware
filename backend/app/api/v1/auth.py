from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.exc import IntegrityError, OperationalError

from app.core.security import (
    verify_password,
    get_password_hash,
    create_access_token,
    create_refresh_token,
    decode_token,
    verify_token_type,
    password_strength,
    PASSWORD_MIN_LENGTH,
)
from app.core.config import get_settings
from app.db.session import get_db
from app.models.user import User, UserRole
from app.schemas.auth import Token, TokenData, RefreshTokenRequest
from app.schemas.user import UserCreate, UserRead, UserReadWithTokens, UserUpdate
from app.api.deps import get_current_active_user, require_admin_or_yetkili

settings = get_settings()

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=UserRead, status_code=status.HTTP_201_CREATED)
async def register(user_data: UserCreate, db: AsyncSession = Depends(get_db)):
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
    except IntegrityError as exc:
        await db.rollback()
        reason = str(getattr(exc, "orig", exc)).splitlines()[0][:200]
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Kay\u0131t veritaban\u0131na yaz\u0131lamad\u0131: {reason}",
        )

    return UserRead.model_validate(user)


@router.post("/login", response_model=Token)
async def login(form_data: OAuth2PasswordRequestForm = Depends(), db: AsyncSession = Depends(get_db)):
    """
    Kullanıcı girişi (OAuth2 compatible).
    - **username**: Kullanıcı adı veya e-posta (büyük/küçük harf duyarsız)
    - **password**: Şifre
    """
    identifier = (form_data.username or "").strip().lower()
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
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Geçersiz kullanıcı adı veya şifre",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not verify_password(form_data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Geçersiz kullanıcı adı veya şifre",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hesabın henüz admin onayında. Onay sonrası giriş yapabilirsin.",
        )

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
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    )


@router.post("/refresh", response_model=Token)
async def refresh_token(request: RefreshTokenRequest, db: AsyncSession = Depends(get_db)):
    """
    Access token yenileme.
    - **refresh_token**: Geçerli refresh token
    """
    payload = decode_token(request.refresh_token)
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

    access_token = create_access_token(
        data={"sub": user.username, "user_id": user.id, "username": user.username, "role": user.role.value}
    )
    new_refresh_token = create_refresh_token(
        data={"sub": user.username, "user_id": user.id, "username": user.username, "role": user.role.value}
    )

    return Token(
        access_token=access_token,
        refresh_token=new_refresh_token,
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    )


@router.get("/password-strength")
async def check_password_strength(password: str = ""):
    """Kayit formu yazarken canli guc gostergesi icin (sifre loglanmaz)."""
    return password_strength(password[:100])


@router.get("/me", response_model=UserRead)
async def get_me(current_user: User = Depends(get_current_active_user)):
    """
    Mevcut kullanıcı bilgilerini getir.
    """
    return UserRead.model_validate(current_user)


@router.put("/me", response_model=UserRead)
async def update_me(
    payload: UserUpdate,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Kullanıcı kendi profilindeki üyelik alanlarını güncelleyebilir; rol/active değişmez."""
    from app.core.security import get_password_hash as _hash
    data = payload.model_dump(exclude_unset=True)
    data.pop("role", None)
    data.pop("active", None)
    data.pop("grade", None)  # Sinif/bolum alani kaldirildi
    new_password = data.pop("password", None)
    for key, value in data.items():
        setattr(current_user, key, value)
    if new_password:
        current_user.password_hash = _hash(new_password)
    await db.commit()
    await db.refresh(current_user)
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
    _: User = Depends(require_admin_or_yetkili),
):
    """Üyelik başvurusunu onayla (active=true yap)."""
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    user.active = True
    await db.commit()
    await db.refresh(user)
    return user


@router.post("/users/{user_id}/reject", status_code=status.HTTP_204_NO_CONTENT)
async def reject_user(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_yetkili),
):
    """Üyelik başvurusunu reddet (kaydı sil)."""
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    await db.delete(user)
    await db.commit()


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
        team_role=user_data.team_role,
        project_association=user_data.project_association,
        full_name=user_data.full_name,
        phone=user_data.phone,
    )
    db.add(user)
    try:
        await db.commit()
        await db.refresh(user)
    except IntegrityError as exc:
        await db.rollback()
        reason = str(getattr(exc, "orig", exc)).splitlines()[0][:200]
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Kay\u0131t veritaban\u0131na yaz\u0131lamad\u0131: {reason}",
        )
    return user


@router.put("/users/{user_id}", response_model=UserRead)
async def update_user(
    user_id: int,
    payload: UserUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin_or_yetkili),
):
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    # Parçalı güncelleme: formdan boş ("") gelen alanlar validator'de None'a
    # çevrildi; None olan alanlara dokunulmaz ("boş bırak → değiştirme").
    data = payload.model_dump(exclude_unset=True, exclude_none=True)
    password = data.pop("password", None)
    for key, value in data.items():
        setattr(user, key, value)
    if password:
        # NOT: "password" bir kolon değil; eskiden setattr ile sessizce
        # kayboluyordu (şifre hiç değişmiyordu). Artik hash'lenip yazılıyor.
        user.password_hash = get_password_hash(password)
    await db.commit()
    await db.refresh(user)
    return user


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(
    user_id: int,
    current_user: User = Depends(require_admin_or_yetkili),
    db: AsyncSession = Depends(get_db),
):
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Kendi hesabınızı silemezsiniz")
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı")
    user.active = False
    await db.commit()


@router.post("/logout")
async def logout():
    """
    Çıkış yap (client tarafında token silinir, server tarafında blacklist eklenebilir).
    """
    return {"message": "Başarıyla çıkış yapıldı"}