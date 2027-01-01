from typing import Optional
from fastapi import Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from jose import JWTError

from app.core.security import oauth2_scheme, decode_token, verify_token_type
from app.db.session import get_db
from app.models.user import User, UserRole
from app.schemas.auth import TokenData


async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db)
) -> User:
    """Mevcut kullanıcıyı token'dan al."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Kimlik doğrulama başarısız",
        headers={"WWW-Authenticate": "Bearer"},
    )

    payload = decode_token(token)
    if payload is None:
        raise credentials_exception

    if not verify_token_type(payload, "access"):
        raise credentials_exception

    user_id: Optional[int] = payload.get("user_id")
    if user_id is None:
        raise credentials_exception

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()

    if user is None:
        raise credentials_exception

    return user


async def get_own_account(
    current_user: User = Depends(get_current_user)
) -> User:
    """Kendi hesabı: yeni şifre belirlemesi gereken üye yalnız buna ulaşır."""
    if not current_user.active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Kullanıcı pasif")
    return current_user


async def get_current_active_user(
    current_user: User = Depends(get_own_account)
) -> User:
    if current_user.must_change_password:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Devam etmek için önce yeni bir şifre belirle.",
            headers={"X-Auth-Reason": "password_change_required"},
        )
    return current_user


def require_admin(current_user: User = Depends(get_current_active_user)) -> User:
    """Sadece admin kullanıcılara izin ver."""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bu işlem için admin yetkisi gerekli"
        )
    return current_user


def require_staff(current_user: User = Depends(get_current_active_user)) -> User:
    """Admin veya senior (eski adi: yetkili) kullanicilarina izin ver."""
    if current_user.role not in [UserRole.ADMIN, UserRole.SENIOR]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bu işlem için senior veya admin yetkisi gerekli"
        )
    return current_user


# Eski isim: mevcut importlar bozulmasin diye alias olarak birakildi.
require_admin_or_yetkili = require_staff