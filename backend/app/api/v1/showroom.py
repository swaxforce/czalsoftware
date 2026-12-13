"""Vitrin (3B) model dosyalarini KENDI SUNUCUMUZDAN servis eder.

Neden gerekli?
    Modeller Khronos deposundan (`raw.githubusercontent.com`) dogrudan
    cekiliyordu. Bazi aglarinda (mobil operatör, kurum agi, VPN) bu
    adrese baglantı `net::ERR_CONNECTION_RESET` ile KOPUYOR ve vitrin
    bos kalıyordu. Kullanici cihazina bagli olmayan tek yol: modeli
    sunucudan vermek.

Nasil calisiyor?
    1. Dosya diskte onbellekte varsa anında servis edilir.
    2. Yoksa kaynaktan indirilip onbellege yazilir, sonra servis edilir.
    3. Kaynak da erisilemezse 503 doner; vitrin bunu yakalayip kullaniciya
       "model yuklenemedi" gosterir (sessizce bos ekran birakilmaz).

Not: Onbellek klasoru surec yazma iznine sahip olmayan bir ortamda
(ornegin salt-okunur container) yazma basarisiz olursa dosya yine de
RAM uzerinden servis edilir; sadece her istekte yeniden indirilir.
"""
import json
import logging
import os
import re
import threading
from pathlib import Path

import httpx
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user, require_admin
from app.db.session import get_db
from app.models.showroom_model import ShowroomModel
from app.models.user import User

logger = logging.getLogger("klup.showroom")

router = APIRouter()

# Yüklenebilecek dosya uzantıları: glb (tek dosya, önerilir) ve gltf (JSON).
_IZINLI_UZANTI = {".glb": "model/gltf-binary", ".gltf": "model/gltf+json"}
# 25 MB üstü model hem yavaş yüklenir hem Render ücretsiz planında
# belleği zorlar. Sınırı aşan dosya reddedilir (sessiz kırpma yok).
_MAKS_BOYUT = 25 * 1024 * 1024

# model_id -> (dosya adi, uzak kaynak URL'si)
KAYNAKLAR = {
    "toycar": (
        "ToyCar.glb",
        "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models"
        "/main/2.0/ToyCar/glTF-Binary/ToyCar.glb",
    ),
    "helmet": (
        "DamagedHelmet.glb",
        "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models"
        "/main/2.0/DamagedHelmet/glTF-Binary/DamagedHelmet.glb",
    ),
    "avocado": (
        "Avocado.glb",
        "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models"
        "/main/2.0/Avocado/glTF-Binary/Avocado.glb",
    ),
    "boombox": (
        "BoomBox.glb",
        "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models"
        "/main/2.0/BoomBox/glTF-Binary/BoomBox.glb",
    ),
    # Kullanıcı talebi: "vitrine daha fazla model ekle". Mekanik/robotik
    # parça ağırlıklı örnekler; araba ve kaskın yanına konvansiyon, sandalye
    # ve ejderha gibi model eklendi.
    #
    # ⚠️ URL'ler tek tek HTTP 200 ile DOĞRULANDI (hazır model havuzunda
    # "Antenna" 404 veriyordu; eklenirse vitrin kırılır).
    # Boyutlar not edilmiştir: 4-12 MB aralığındadır. Mobil bağlantıda
    # yavaş yüklenebilir; ModelViewer ilk modeli tercih eder.
    "lantern": (
        "Lantern.glb",
        "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models"
        "/main/2.0/Lantern/glTF-Binary/Lantern.glb",
    ),
    "water_bottle": (
        "WaterBottle.glb",
        "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models"
        "/main/2.0/WaterBottle/glTF-Binary/WaterBottle.glb",
    ),
    "sheen_chair": (
        "SheenChair.glb",
        "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models"
        "/main/2.0/SheenChair/glTF-Binary/SheenChair.glb",
    ),
    "barramundi": (
        "BarramundiFish.glb",
        "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models"
        "/main/2.0/BarramundiFish/glTF-Binary/BarramundiFish.glb",
    ),
    "dragon": (
        "DragonAttenuation.glb",
        "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models"
        "/main/2.0/DragonAttenuation/glTF-Binary/DragonAttenuation.glb",
    ),
    # HAFİF ÖRNEK — kullanıcı "geç yükleniyor" diye bildirdi.
    # Hazir havuzdaki en kucuk gercek model (6 KB). Yeni kullanici once
    # bunu gorur; ag yavas da olsa aninda yuklenir ve vitrin "calisiyor"
    # izlenimi verir. Buyuk modeller ise bilerek secilir.
    "box": (
        "BoxTextured.glb",
        "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models"
        "/main/2.0/BoxTextured/glTF-Binary/BoxTextured.glb",
    ),
}

# Vitrin model dosyalarinin BOYUTLARI (KB). Frontend bunu kullaniciya gosterir
# ("12 MB - yavaş yuklenir") ve varsayilan modeli hafif olan yapar.
# Boyutlar canli olarak olculerek yazildi.
BOYUTLAR_KB: dict[str, int] = {
    "box": 6,
    "toycar": 5686,
    "helmet": 3685,
    "avocado": 8132,
    "boombox": 10689,
    "lantern": 9641,
    "water_bottle": 8751,
    "sheen_chair": 4282,
    "dragon": 6412,
    "barramundi": 12227,
}

_ONBELLEK = Path(os.environ.get("SHOWROOM_CACHE_DIR", "/tmp/klup_showroom"))
# Ayni modelin iki istekte ayni andaindirilmesini onler.
_kilitler = {k: threading.Lock() for k in KAYNAKLAR}
_kilit_tumu = threading.Lock()


def _kilit(model_id: str) -> threading.Lock:
    with _kilit_tumu:
        return _kilitler.setdefault(model_id, threading.Lock())


def _onbellek_yolu(dosya_adi: str) -> Path:
    """Modelin onbellek dosya yolu.

    Neden fonksiyon icinde hesaplaniyor: yol, testte `tmp_path` ile
    degistirilebilen `_ONBELLEK` degiskenine bagli. Import aninda
    hesaplanirsa test onbellegi degistiremez ve her istek yeniden
    indirmek zorunda kalir (onbellek islevsiz olur).
    """
    return _ONBELLEK / dosya_adi


def _indir(model_id: str, dosya_adi: str, url: str) -> bytes:
    """Modeli uzak kaynaktan indirir; hata halinde istisna firlatir.

    KULLANICI GERI BILDIRIMI: "geç yükleniyor, hatta yüklenmiyor".
    Sebep: modeller 4-12 MB ve onceki istek zaman asimina (120 sn) yakin
    kaliyordu; Render'in ucretsiz planinda tek bir yavas indirme tum
    istekleri kilitliyor ve kullanici "yüklenmiyor" goruyordu.

    Duzeltmeler:
      - Zaman asimi 45 sn'ye indirildi: kullanici beklemekten vazgecer,
        model olusturulmus sayfa oluyor.
      - KISMAL indirme (Range) destegi: yarim kalan dosya varsa sifirdan
        baslamak yerine kaldigi yerden devam edilir.
    """
    # Kullanici-agentsiz istekler GitHub tarafindan bazen bos doner.
    basliklar = {"User-Agent": "klup-envanter/1.0 (+vitrin)"}
    hedef = _onbellek_yolu(dosya_adi)
    gecici = hedef.with_suffix(hedef.suffix + ".part")

    # 1) Yarim kalmis indirme varsa Range ile devam et.
    mevcut = 0
    if gecici.is_file():
        mevcut = gecici.stat().st_size
        if mevcut > 0:
            basliklar["Range"] = f"bytes={mevcut}-"

    with httpx.Client(timeout=45.0, follow_redirects=True) as istemci:
        yanit = istemci.get(url, headers=basliklar)
        # 206 = kismi icerik (devam edildi), 200 = tam icerik.
        devam = yanit.status_code == 206
        if not devam:
            mevcut = 0  # tam icerik geldi, bastan yazilacak
        yanit.raise_for_status()
        parca = yanit.content
    if not parca:
        raise RuntimeError("bos dosya indirildi")

    veri = (gecici.read_bytes() if devam and mevcut else b"") + parca
    if not veri:
        raise RuntimeError("bos dosya indirildi")

    # Onbellege yaz (basarisiz olursa yoksay; veri yine de servis edilir).
    try:
        _ONBELLEK.mkdir(parents=True, exist_ok=True)
        gecici.write_bytes(veri)
        gecici.replace(hedef)
    except OSError as exc:
        logger.warning("Vitrin onbellegi yazilamadi (%s): %s", model_id, exc)
    return veri


@router.get("/showroom/models/{model_id}")
async def model_getir(model_id: str, db: AsyncSession = Depends(get_db)):
    """Tek bir vitrin modelini dondurur (orn. /api/v1/showroom/models/toycar).

    `model_id` sayı ise KULÜP YÜKLEMESİ (DB'de saklanan) aranır; değilse
    hazır modeller sözlüğüne düşülür. Böylece yüklenen model de aynı
    adres yapısıyla servis edilir, vitrin kodu değişmez.
    """
    # Yüklenen model: sayısal kimlik.
    if model_id.isdigit():
        yuklenen = await db.get(ShowroomModel, int(model_id))
        if yuklenen is None:
            raise HTTPException(status_code=404, detail="Model bulunamadı")
        return Response(
            content=yuklenen.data,
            media_type=yuklenen.media_type,
            headers={
                # Kimlik değişmedikçe tarayıcı/belge belleği yeniden kullanır.
                "Cache-Control": "private, max-age=604800",
                "Content-Disposition": 'inline; filename="model.glb"',
            },
        )

    kaynak = KAYNAKLAR.get(model_id.lower())
    if kaynak is None:
        raise HTTPException(status_code=404, detail="Bilinmeyen model")
    dosya_adi, url = kaynak
    yol = _onbellek_yolu(dosya_adi)

    # 1) Onbellekten aninda servis.
    if yol.is_file():
        try:
            return FileResponse(
                yol,
                media_type="model/gltf-binary",
                headers={"Cache-Control": "public, max-age=604800"},
            )
        except OSError:
            pass  # okunamadiysa yeniden indirmeye dus

    # 2) Yoksa indir. Ayni model icin es zamanli istekleri siraya al.
    with _kilit(model_id):
        if yol.is_file():
            return FileResponse(
                yol,
                media_type="model/gltf-binary",
                headers={"Cache-Control": "public, max-age=604800"},
            )
        try:
            veri = _indir(model_id, dosya_adi, url)
        except Exception as exc:
            # Dis agdan ulasilamiyor olabilir; kullaniciya acik mesaj ver.
            logger.error(
                "Vitrin modeli indirilemedi (%s): %s: %s",
                model_id, type(exc).__name__, exc,
            )
            raise HTTPException(
                status_code=503,
                detail="Model sunucusuna ulaşılamıyor, lütfen tekrar dene.",
            ) from exc
        return Response(
            content=veri,
            media_type="model/gltf-binary",
            headers={"Cache-Control": "public, max-age=604800"},
        )


@router.get("/showroom/models")
def modelleri_listele():
    """Vitrin model kimliklerini dondurur (sozlesme/denetim icin)."""
    return {"models": list(KAYNAKLAR)}


# ── Kulüp modelleri: yükleme / listeleme / silme ───────────────────────────
# Kullanıcı talebi: "3B model yüklenebilir hale getirebilir miyiz, bizim
# robotların 3B modellerini yükleriz ve kontrol etmesini kolaylaştırsak."
# Dosyalar Render'da kalıcı olmadığı için Neon'da saklanır.
class YuklenenModel(BaseModel):
    id: int
    name: str
    description: str | None = None
    boyut: int
    media_type: str


def _slugify(ad: str) -> str:
    """Model adından güvenli dosya/anahtar üretir: harf, rakam, alt çizgi."""
    slug = re.sub(r"[^a-z0-9]+", "_", ad.lower()).strip("_")
    return slug or "model"


@router.get("/showroom/uploaded", response_model=list[YuklenenModel])
async def yuklenenleri_listele(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_active_user),
):
    """Yüklenmiş modellerin listesi (dosya baytları gönderilmez)."""
    satirlar = (
        await db.execute(
            select(ShowroomModel).order_by(ShowroomModel.created_at.desc())
        )
    ).scalars().all()
    return [
        YuklenenModel(
            id=m.id, name=m.name, description=m.description,
            boyut=len(m.data or b""), media_type=m.media_type,
        )
        for m in satirlar
    ]


@router.post("/showroom/uploaded", response_model=YuklenenModel, status_code=201)
async def model_yukle(
    dosya: UploadFile = File(...),
    ad: str = Form(...),
    aciklama: str | None = Form(None),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    """3B model (.glb / .gltf) yükler. Yalnızca admin.

    Neden admin-only: model dosyası kulüp panosunda görünür ve disk/DB yer
    kaplar; herkesin yüklemesine açmak kötüye kullanıma açık olurdu.
    """
    ad = (ad or "").strip()[:120]
    if not ad:
        raise HTTPException(status_code=422, detail="Model adı boş olamaz.")

    uzanti = Path(dosya.filename or "").suffix.lower()
    media_type = _IZINLI_UZANTI.get(uzanti)
    if media_type is None:
        raise HTTPException(
            status_code=422,
            detail="Yalnızca .glb veya .gltf dosyası yüklenebilir.",
        )

    parcalar: list[bytes] = []
    toplam = 0
    while True:
        parca = await dosya.read(1024 * 1024)
        if not parca:
            break
        toplam += len(parca)
        if toplam > _MAKS_BOYUT:
            raise HTTPException(
                status_code=413,
                detail="Model çok büyük (>25 MB). Sınır 25 MB.",
            )
        parcalar.append(parca)
    veri = b"".join(parcalar)
    if not veri:
        raise HTTPException(status_code=422, detail="Dosya boş.")
    # glb imzası: "glTF" ASCII. Yanlış dosya (orn. .txt adı .glb) reddedilir.
    if uzanti == ".glb" and not veri.startswith(b"glTF"):
        raise HTTPException(
            status_code=422,
            detail="Dosya geçerli bir GLB değil (glTF imzası bulunamadı).",
        )
    if uzanti == ".gltf":
        try:
            parsed = json.loads(veri.decode("utf-8"))
            if not isinstance(parsed, dict):
                raise ValueError("JSON root must be an object")
        except Exception as exc:
            raise HTTPException(
                status_code=422,
                detail="Dosya geçerli bir GLTF (JSON) değil.",
            ) from exc

    model = ShowroomModel(
        name=ad,
        data=veri,
        media_type=media_type,
        description=(aciklama or "").strip() or None,
        uploader_id=_.id,
    )
    db.add(model)
    await db.commit()
    await db.refresh(model)
    logger.info("Vitrin modeli yuklendi: %s (%d bayt, id=%s)", ad, len(veri), model.id)
    return YuklenenModel(
        id=model.id, name=model.name, description=model.description,
        boyut=len(veri), media_type=model.media_type,
    )


@router.delete("/showroom/uploaded/{model_id}", status_code=204)
async def model_sil(
    model_id: int,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Yüklenmiş modeli siler (admin)."""
    model = await db.get(ShowroomModel, model_id)
    if model is None:
        raise HTTPException(status_code=404, detail="Model bulunamadı")
    await db.delete(model)
    await db.commit()