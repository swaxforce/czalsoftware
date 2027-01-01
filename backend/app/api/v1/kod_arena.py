"""Kod Arena özeti: kulüp sıralaması ve arena duyuruları (salt okunur).

Kod Arena ayrı bir sitedir ve tarayıcıdan başka sitelere izin vermez (CORS).
Bu yüzden panel, sıralamayı buradan okur: adres sabittir, kullanıcıdan adres
ya da parametre alınmaz ve yalnız ekranda gösterilen alanlar geri döner.
"""
import asyncio
import logging
import time
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deps import get_current_active_user
from app.models.user import User

log = logging.getLogger(__name__)

router = APIRouter(prefix="/kod-arena", tags=["Kod Arena"])

KOD_ARENA_URL = "https://kodarena-wk2j.onrender.com"
# Arena da ücretsiz sunucudadır; uyanması zaman alabilir.
BEKLEME_SN = 40.0
SAKLAMA_SN = 60.0
# Arena kapalıyken bekleyen her istek ayrıca 40 sn beklemesin.
HATA_BEKLEME_SN = 15.0

SIRALAMA_ALANLARI = ("rank", "username", "avatar", "skillLevel", "totalScore")
DUYURU_ALANLARI = ("id", "title", "message", "pinned")

_onbellek: dict[str, Any] = {"sonraki": 0.0, "veri": None}
_kilit = asyncio.Lock()


def _sec(kayitlar: Any, alanlar: tuple[str, ...], sinir: int) -> list[dict[str, Any]]:
    if not isinstance(kayitlar, list):
        return []
    return [
        {alan: k.get(alan) for alan in alanlar}
        for k in kayitlar
        if isinstance(k, dict) and not k.get("banned")
    ][:sinir]


async def _arenadan_oku() -> dict[str, Any]:
    async with httpx.AsyncClient(base_url=KOD_ARENA_URL, timeout=BEKLEME_SN) as istemci:
        siralama, ayar = await asyncio.gather(
            istemci.get("/api/leaderboard"), istemci.get("/api/club/config")
        )
    siralama.raise_for_status()
    s = siralama.json()
    a = ayar.json() if ayar.is_success else {}
    s = s if isinstance(s, dict) else {}
    a = a if isinstance(a, dict) else {}
    return {
        "leaderboard": _sec(s.get("leaderboard"), SIRALAMA_ALANLARI, 10),
        "announcements": _sec(a.get("announcements"), DUYURU_ALANLARI, 3),
        "motd": a.get("motd"),
        "maintenanceMode": bool(a.get("maintenanceMode")),
        "maintenanceMessage": a.get("maintenanceMessage"),
    }


@router.get("")
async def kod_arena_ozeti(_user: User = Depends(get_current_active_user)):
    """Sıralama + duyurular; bir dakika saklanır ki her üye arenayı yormasın."""
    async with _kilit:
        simdi = time.monotonic()
        if simdi >= _onbellek["sonraki"]:
            try:
                _onbellek["veri"] = await _arenadan_oku()
            except (httpx.HTTPError, ValueError) as hata:
                # Eldeki son sıralama (varsa) gösterilmeye devam eder.
                log.warning("Kod Arena okunamadi: %s", type(hata).__name__)
                _onbellek["sonraki"] = time.monotonic() + HATA_BEKLEME_SN
            else:
                _onbellek["sonraki"] = time.monotonic() + SAKLAMA_SN
        if _onbellek["veri"] is None:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Kod Arena şu an cevap vermiyor",
            )
        return _onbellek["veri"]
