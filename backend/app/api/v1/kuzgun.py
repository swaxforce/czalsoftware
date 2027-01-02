"""Kuzgun uygulamasının sunucusu, girişten önce e-postanın üye olup olmadığını sorar.

Yalnız tek e-posta sorulur, yalnız evet/hayır döner: ad, telefon ya da liste
verilmez. Anahtar tanımlı değilse uç kapalıdır. Anahtar ve e-posta loga yazılmaz.
"""
import hmac
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, StringConstraints
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.ratelimit import limiter
from app.db.session import get_db
from app.models.user import User, UserRole

router = APIRouter(prefix="/kuzgun", tags=["Kuzgun"])

EN_KISA_ANAHTAR = 32


class UyelikSorusu(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, min_length=3, max_length=254)]


class UyelikCevabi(BaseModel):
    uye: bool
    yonetici: bool


@router.post("/uyelik", response_model=UyelikCevabi)
@limiter.limit(get_settings().KUZGUN_RATE_LIMIT)
async def uyelik(
    request: Request,
    response: Response,
    soru: UyelikSorusu,
    x_kuzgun_anahtar: Annotated[str, Header(max_length=200)] = "",
    db: AsyncSession = Depends(get_db),
):
    """Onaylı, e-postası doğrulanmış üye mi, yönetici mi?"""
    anahtar = get_settings().KUZGUN_UYELIK_ANAHTARI.strip()
    if len(anahtar) < EN_KISA_ANAHTAR:
        raise HTTPException(status_code=404, detail="Not Found")
    if not hmac.compare_digest(x_kuzgun_anahtar.encode(), anahtar.encode()):
        raise HTTPException(status_code=401, detail="Geçersiz anahtar")
    rol = (
        await db.execute(
            select(User.role).where(
                func.lower(User.email) == soru.email,
                User.active.is_(True),
                User.email_verified.is_(True),
            )
        )
    ).scalars().first()
    response.headers["Cache-Control"] = "no-store"
    return UyelikCevabi(uye=rol is not None, yonetici=rol == UserRole.ADMIN)
