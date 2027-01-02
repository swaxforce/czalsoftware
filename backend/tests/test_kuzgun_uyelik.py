"""Kuzgun'un üyelik sorusu: anahtarsız kapalı, yalnız evet/hayır, liste yok."""
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.core.config import get_settings
from app.db.session import engine
from app.main import app

ADRES = "/api/v1/kuzgun/uyelik"
ANAHTAR = "deneme-" + "a" * 40


@pytest_asyncio.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c


@pytest.fixture
def anahtar(monkeypatch):
    monkeypatch.setattr(get_settings(), "KUZGUN_UYELIK_ANAHTARI", ANAHTAR)
    return {"X-Kuzgun-Anahtar": ANAHTAR}


async def _uye(client, ad, rol="junior", aktif=True, dogru=True):
    r = await client.post("/api/v1/auth/register", json={
        "username": ad, "email": f"{ad}@example.com", "password": "StrongPass123",
    })
    assert r.status_code == 201, r.text
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role=:r, active=:a, email_verified=:d WHERE id=:i"),
            {"r": rol, "a": aktif, "d": dogru, "i": r.json()["id"]},
        )
    return f"{ad}@example.com"


@pytest.mark.asyncio
@pytest.mark.parametrize("deger", ["", "kisa"])
async def test_anahtar_tanimli_degilse_kapali(client, monkeypatch, deger):
    monkeypatch.setattr(get_settings(), "KUZGUN_UYELIK_ANAHTARI", deger)
    r = await client.post(ADRES, json={"email": "a@example.com"}, headers={"X-Kuzgun-Anahtar": deger})
    assert r.status_code == 404


@pytest.mark.asyncio
async def test_yanlis_anahtar_reddedilir(client, anahtar):
    for baslik in ({}, {"X-Kuzgun-Anahtar": "yanlis"}, {"X-Kuzgun-Anahtar": ANAHTAR + "x"}):
        r = await client.post(ADRES, json={"email": "a@example.com"}, headers=baslik)
        assert r.status_code == 401


@pytest.mark.asyncio
async def test_yalniz_onayli_ve_dogrulanmis_uye(client, anahtar):
    async def sor(eposta):
        r = await client.post(ADRES, json={"email": eposta}, headers=anahtar)
        assert r.status_code == 200, r.text
        assert r.headers["cache-control"] == "no-store"
        return r.json()

    hayir = {"uye": False, "yonetici": False}
    assert await sor((await _uye(client, "kzuye")).upper() + " ") == {"uye": True, "yonetici": False}
    assert await sor(await _uye(client, "kzadmin", rol="admin")) == {"uye": True, "yonetici": True}
    assert await sor(await _uye(client, "kzbekleyen", aktif=False)) == hayir
    assert await sor(await _uye(client, "kzdogrulanmamis", dogru=False)) == hayir
    assert await sor("yok@example.com") == hayir
    assert await sor("kz%@example.com") == hayir


@pytest.mark.asyncio
async def test_liste_sorulamaz(client, anahtar):
    for govde in ({"email": ["a@example.com"]}, {"emails": ["a"]}, {"email": "a@example.com", "liste": True}, {}):
        assert (await client.post(ADRES, json=govde, headers=anahtar)).status_code == 422
    assert (await client.get(ADRES, headers=anahtar)).status_code == 405
