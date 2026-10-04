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
import logging
import os
import threading
from pathlib import Path

import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse, Response

logger = logging.getLogger("klup.showroom")

router = APIRouter()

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
    """Modeli uzak kaynaktan indirir; hata halinde istisna firlatir."""
    # Kullanici-agentsiz istekler GitHub tarafindan bazen bos doner.
    basliklar = {"User-Agent": "klup-envanter/1.0 (+vitrin)"}
    with httpx.Client(timeout=120.0, follow_redirects=True) as istemci:
        yanit = istemci.get(url, headers=basliklar)
        yanit.raise_for_status()
        veri = yanit.content
    if not veri:
        raise RuntimeError("bos dosya indirildi")

    # Onbellege yaz (basarisiz olursa yoksay).
    try:
        _ONBELLEK.mkdir(parents=True, exist_ok=True)
        hedef = _onbellek_yolu(dosya_adi)
        # Oncekine yarim yaz: eski dosya asla yarim kalmaz.
        gecici = hedef.with_suffix(hedef.suffix + ".part")
        gecici.write_bytes(veri)
        gecici.replace(hedef)
    except OSError as exc:
        logger.warning("Vitrin onbellegi yazilamadi (%s): %s", model_id, exc)
    return veri


@router.get("/showroom/models/{model_id}")
def model_getir(model_id: str):
    """Tek bir vitrin modelini dondurur (or. /api/v1/showroom/models/toycar)."""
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