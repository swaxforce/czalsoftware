"""Ziyaretçi sitesinin içeriği: herkes okur, yalnız admin değiştirir."""
import json
import re
from datetime import timedelta

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user, require_admin
from app.db.base import utcnow
from app.db.session import get_db
from app.models.audit_log import AuditLog
from app.models.site_content import SiteContent, SiteImage
from app.models.user import User, UserRole
from app.schemas.site_content import (
    BOLUMLER, GorselYaniti, IcerikKaydi, IcerikYaniti,
)

router = APIRouter(prefix="/site-content", tags=["site-content"])

_GORSEL_SINIRI = 2 * 1024 * 1024
# Neon ücretsiz planının 0,5 GB'ını site görselleri doldurmasın.
_TOPLAM_GORSEL_SINIRI = 80 * 1024 * 1024
_BASKASI_DEGISTIRDI = "Bu bölümü az önce başka biri değiştirdi. Sayfayı yenileyip tekrar dene."


def _tur(veri: bytes) -> str | None:
    """Görsel türü dosya adından değil içerikten anlaşılır (SVG/HTML giremez)."""
    if veri.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if veri.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if veri[:4] == b"RIFF" and veri[8:12] == b"WEBP":
        return "image/webp"
    return None


def _bolum(section: str):
    sema = BOLUMLER.get(section)
    if sema is None:
        raise HTTPException(status_code=404, detail="Böyle bir bölüm yok")
    return sema


async def _hepsi(db: AsyncSession) -> dict[str, IcerikYaniti]:
    satirlar = (await db.execute(select(SiteContent))).scalars().all()
    return {
        s.section: IcerikYaniti(data=s.data, version=s.version)
        for s in satirlar if s.section in BOLUMLER
    }


def _taslaksiz(kayitlar: dict[str, IcerikYaniti]) -> dict[str, IcerikYaniti]:
    """Yayınlanmamış aydınlatma metnini, kapalı indirme bölümünü ve kurulum
    dosyasının adresini yalnız admin görür. Üye adresi /kuzgun/indirme'den alır."""
    for bolum, acik in (("privacy", "published"), ("kuzgun", "show")):
        kayit = kayitlar.get(bolum)
        if kayit and not kayit.data.get(acik):
            del kayitlar[bolum]
    if "kuzgun" in kayitlar:
        kayit = kayitlar["kuzgun"]
        kayit.data = {ad: deger for ad, deger in kayit.data.items() if ad != "href"}
    return kayitlar


@router.get("", response_model=dict[str, IcerikYaniti])
async def icerik(db: AsyncSession = Depends(get_db)):
    """Panelden kaydedilmiş bölümler. Gizli projeler oturumsuz kimseye gitmez."""
    kayitlar = _taslaksiz(await _hepsi(db))
    if "projects" in kayitlar:
        kayitlar["projects"].data = [p for p in kayitlar["projects"].data if p.get("public", True)]
    return kayitlar


@router.get("/full", response_model=dict[str, IcerikYaniti])
async def tam_icerik(
    db: AsyncSession = Depends(get_db), uye: User = Depends(get_current_active_user)
):
    kayitlar = await _hepsi(db)
    return kayitlar if uye.role == UserRole.ADMIN else _taslaksiz(kayitlar)


@router.put("/{section}", response_model=IcerikYaniti)
async def kaydet(
    section: str,
    govde: IcerikKaydi,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    sema = _bolum(section)
    try:
        veri = sema.dump_python(
            sema.validate_python(govde.data), mode="json", exclude_none=True
        )
    except ValidationError as exc:
        # Uygulamanın Türkçe doğrulama mesajları bu hatada da kullanılsın.
        raise RequestValidationError(exc.errors()[:3]) from exc

    kayit = await db.get(SiteContent, section, with_for_update=True)
    if (kayit.version if kayit else 0) != govde.version:
        raise HTTPException(status_code=409, detail=_BASKASI_DEGISTIRDI)
    if kayit is None:
        kayit = SiteContent(section=section, data=veri, version=1, updated_by=admin.id)
        db.add(kayit)
    else:
        kayit.data = veri
        kayit.version += 1
        kayit.updated_by = admin.id
    db.add(AuditLog(
        user_id=admin.id, action="update", entity_type="site_content",
        details={"section": section, "count": len(veri) if isinstance(veri, list) else None},
    ))
    try:
        await db.commit()
    except IntegrityError as exc:
        # İki yönetici bölümü aynı anda ilk kez kaydetti.
        await db.rollback()
        raise HTTPException(status_code=409, detail=_BASKASI_DEGISTIRDI) from exc
    return IcerikYaniti(data=veri, version=kayit.version)


@router.delete("/{section}", status_code=204)
async def baslangica_don(
    section: str,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """Bölümü sitenin başlangıç içeriğine döndürür."""
    _bolum(section)
    kayit = await db.get(SiteContent, section)
    if kayit is None:
        return
    await db.delete(kayit)
    db.add(AuditLog(
        user_id=admin.id, action="delete", entity_type="site_content",
        details={"section": section},
    ))
    await db.commit()


async def _toplam(db: AsyncSession) -> int:
    return int(await db.scalar(select(func.coalesce(func.sum(SiteImage.size), 0))) or 0)


async def _kullanilmayanlari_sil(db: AsyncSession) -> None:
    """Hiçbir bölümde geçmeyen görselleri siler (yeni yüklenenlere bir gün tanır)."""
    bolumler = (await db.execute(select(SiteContent.data))).scalars().all()
    kullanilan = {int(n) for n in re.findall(r"/site-content/images/(\d+)", json.dumps(bolumler))}
    await db.execute(delete(SiteImage).where(
        SiteImage.id.not_in(kullanilan), SiteImage.created_at < utcnow() - timedelta(days=1)
    ))


@router.post("/images", response_model=GorselYaniti, status_code=201)
async def gorsel_yukle(
    dosya: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    veri = await dosya.read(_GORSEL_SINIRI + 1)
    if len(veri) > _GORSEL_SINIRI:
        raise HTTPException(status_code=413, detail="Görsel çok büyük (en fazla 2 MB).")
    tur = _tur(veri)
    if tur is None:
        raise HTTPException(status_code=422, detail="Yalnız JPG, PNG ya da WebP görsel yüklenebilir.")
    if await _toplam(db) + len(veri) > _TOPLAM_GORSEL_SINIRI:
        await _kullanilmayanlari_sil(db)
        if await _toplam(db) + len(veri) > _TOPLAM_GORSEL_SINIRI:
            await db.commit()
            raise HTTPException(status_code=409, detail="Görsel alanı doldu. Kullanmadığın görselleri içerikten çıkar.")
    gorsel = SiteImage(data=veri, media_type=tur, size=len(veri), uploader_id=admin.id)
    db.add(gorsel)
    await db.commit()
    return GorselYaniti(src=f"/api/v1/site-content/images/{gorsel.id}")


@router.get("/images/{image_id}")
async def gorsel(image_id: int, db: AsyncSession = Depends(get_db)):
    kayit = await db.get(SiteImage, image_id)
    if kayit is None:
        raise HTTPException(status_code=404, detail="Görsel bulunamadı")
    return Response(
        content=kayit.data,
        media_type=kayit.media_type,
        # Görsel değişince adresi de değişir; tarayıcı bir daha sormaz.
        headers={
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
            "Cross-Origin-Resource-Policy": "cross-origin",
        },
    )
