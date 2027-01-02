"""Ana siteye girmiş üye kulübün diğer sitelerine tekrar giriş yapmadan geçer.

Belirteç 60 saniyelik ve tek kullanımlıktır, adresin `#` parçasında taşınır.
Yeni site eklemek: `HEDEFLER`e anahtarıyla bir satır, karşı tarafta doğrulama.
"""
import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Annotated
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, StringConstraints
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user
from app.api.v1.auth import _token_user_response
from app.core.config import get_settings
from app.core.ratelimit import limiter
from app.db.session import get_db
from app.models.site_content import SiteContent
from app.models.user import User
from app.schemas.auth import Token

router = APIRouter(prefix="/gecis", tags=["Geçiş"])

SURE = 60
# Belirteç yalnız bu adreste açılır (frontend: src/gecis.ts).
KUZGUN_KOKENI = "https://kuzgun-web.onrender.com"

# Kullanılmış belirteçler: {jti: bitiş}. Sunucu tek süreç çalışır; yeniden
# başlayınca liste boşalır, o yüzden başlamadan önce verilenler kabul edilmez.
_kullanilan: dict[str, int] = {}
_basladi = int(time.time())


def _b64(veri: bytes) -> str:
    return base64.urlsafe_b64encode(veri).rstrip(b"=").decode()


def _coz(metin: str) -> bytes:
    return base64.urlsafe_b64decode(metin + "=" * (-len(metin) % 4))


def _anahtar(ana: str, etiket: str) -> bytes:
    """HKDF-SHA256, tuzsuz, 32 bayt: her hedefin imza anahtarı ayrıdır."""
    prk = hmac.new(bytes(32), ana.encode(), hashlib.sha256).digest()
    return hmac.new(prk, etiket.encode() + b"\x01", hashlib.sha256).digest()


def _imza(ana: str, hedef: str, govde: str) -> str:
    return _b64(hmac.new(_anahtar(ana, f"{hedef}-gecis-v1"), govde.encode(), hashlib.sha256).digest())


def belirtec_uret(ana: str, hedef: str, kim: dict, simdi: int, jti: str) -> str:
    """base64url(JSON) + "." + base64url(HMAC-SHA256); imza ilk parçanın metni üzerinedir."""
    govde = _b64(json.dumps(
        {"aud": hedef, **kim, "iat": simdi, "exp": simdi + SURE, "jti": jti},
        separators=(",", ":"), ensure_ascii=False,
    ).encode())
    return f"{govde}.{_imza(ana, hedef, govde)}"


def _stok_kullan(belirtec: str) -> int | None:
    """Geçerli ve ilk kez kullanılan stok belirtecinin üye numarası, yoksa None."""
    govde, _, imza = belirtec.partition(".")
    if not hmac.compare_digest(imza, _imza(get_settings().SECRET_KEY, "stok", govde)):
        return None
    veri, simdi = json.loads(_coz(govde)), int(time.time())
    if veri["aud"] != "stok" or not (_basladi <= veri["iat"] <= simdi < veri["exp"]):
        return None
    for eski in [j for j, bitis in _kullanilan.items() if bitis <= simdi]:
        del _kullanilan[eski]
    if veri["jti"] in _kullanilan:
        return None
    _kullanilan[veri["jti"]] = veri["exp"]
    return veri["u"]


async def _kuzgun(db: AsyncSession, uye: User) -> tuple[str, dict]:
    ana = get_settings().KUZGUN_UYELIK_ANAHTARI.strip()
    kayit = await db.get(SiteContent, "kuzgun")
    web = urlsplit((kayit.data.get("web") or "") if kayit and kayit.data.get("show") else "")
    if len(ana) < 32 or f"{web.scheme}://{web.netloc}" != KUZGUN_KOKENI:
        raise HTTPException(status_code=404, detail="Kuzgun'a doğrudan geçiş kapalı.")
    return ana, {"e": uye.email.strip().lower()}


async def _stok(db: AsyncSession, uye: User) -> tuple[str, dict]:
    return get_settings().SECRET_KEY, {"u": uye.id}


HEDEFLER = {"kuzgun": _kuzgun, "stok": _stok}


def _oturum_basina(request: Request) -> str:
    # Okulda herkes aynı IP'den çıkar; sınır kişi başına sayılsın.
    return hashlib.sha256(request.headers.get("authorization", "").encode()).hexdigest()


class Belirtec(BaseModel):
    model_config = ConfigDict(extra="forbid")
    belirtec: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$", max_length=1000)]


@router.post("/stok/oturum", response_model=Token)
@limiter.limit("60/minute")
async def stok_oturumu(
    request: Request, response: Response, istek: Belirtec, db: AsyncSession = Depends(get_db)
):
    """Stok sitesi belirteci oturuma çevirir; yetkiler üyenin güncel kaydından gelir."""
    response.headers["Cache-Control"] = "no-store"
    uye_id = _stok_kullan(istek.belirtec)
    uye = await db.get(User, uye_id) if uye_id is not None else None
    if uye is None or not uye.active or not uye.email_verified or uye.must_change_password:
        raise HTTPException(status_code=401, detail="Geçiş süresi doldu. Kullanıcı adın ve şifrenle gir.")
    return _token_user_response(uye)


@router.post("/{hedef}", response_model=Belirtec)
@limiter.limit("20/minute", key_func=_oturum_basina)
async def gecis(
    hedef: str,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
    uye: User = Depends(get_current_active_user),
):
    """Oturumdaki üye için geçiş belirteci.

    Kim olduğu istekten değil oturumdan alınır. Oturum `Authorization`
    başlığıyla taşındığı için başka bir site bu ucu üyenin adına çağıramaz.
    """
    response.headers["Cache-Control"] = "no-store"
    if hedef not in HEDEFLER:
        raise HTTPException(status_code=404, detail="Böyle bir geçiş yok")
    if not uye.email_verified:
        raise HTTPException(status_code=403, detail="Önce e-postanı doğrula.")
    ana, kim = await HEDEFLER[hedef](db, uye)
    return Belirtec(belirtec=belirtec_uret(ana, hedef, kim, int(time.time()), secrets.token_urlsafe(18)))
