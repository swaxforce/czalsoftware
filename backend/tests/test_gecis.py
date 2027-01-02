"""Ana siteden Kuzgun'a ve stok sitesine geçiş: belirteç yalnız oturumdaki onaylı, doğrulanmış üyeye."""
import base64
import hashlib
import hmac
import json
import time

import pytest
import pytest_asyncio
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.api.v1 import gecis
from app.api.v1.gecis import KUZGUN_KOKENI, belirtec_uret
from app.core.config import get_settings
from app.db.session import engine
from app.main import app

ADRES = "/api/v1/gecis/kuzgun"
STOK = "/api/v1/gecis/stok"
ANAHTAR = "deneme-" + "a" * 40


@pytest_asyncio.fixture
async def client(monkeypatch):
    monkeypatch.setattr(get_settings(), "KUZGUN_UYELIK_ANAHTARI", ANAHTAR)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c


async def _giris(client, ad, rol="junior"):
    r = await client.post("/api/v1/auth/register", json={
        "username": ad, "email": f"{ad}@example.com", "password": "StrongPass123",
    })
    assert r.status_code == 201, r.text
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role=:r, active=true, email_verified=true WHERE id=:i"),
            {"r": rol, "i": r.json()["id"]},
        )
    r = await client.post("/api/v1/auth/login", data={"username": ad, "password": "StrongPass123"})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


async def _web_yaz(client, admin, web, surum=0, show=True):
    r = await client.put("/api/v1/site-content/kuzgun", headers=admin, json={"version": surum, "data": {
        "show": show, "title": "Kuzgun", "text": "x", "label": "İndir",
        "href": "https://ornek.test/K.exe", "web": web,
    }})
    assert r.status_code == 200, r.text


def _coz(parca: str) -> bytes:
    return base64.urlsafe_b64decode(parca + "=" * (-len(parca) % 4))


def _dogrula(belirtec: str) -> dict:
    """Karşı tarafın yapacağı doğrulama, bağımsız HKDF ile."""
    govde, imza = belirtec.split(".")
    anahtar = HKDF(hashes.SHA256(), 32, salt=None, info=b"kuzgun-gecis-v1").derive(ANAHTAR.encode())
    assert hmac.compare_digest(_coz(imza), hmac.new(anahtar, govde.encode(), hashlib.sha256).digest())
    return json.loads(_coz(govde))


@pytest.mark.asyncio
async def test_belirtec_oturumdaki_uyenin_mailiyle_ve_her_seferinde_yeni(client):
    admin = await _giris(client, "gecisadmin", "admin")
    uye = await _giris(client, "GecisUye")
    await _web_yaz(client, admin, KUZGUN_KOKENI + "/")
    jtiler = set()
    for kim, eposta in ((uye, "gecisuye@example.com"), (uye, "gecisuye@example.com"), (admin, "gecisadmin@example.com")):
        # İstekte yazılan e-posta dikkate alınmaz.
        r = await client.post(ADRES, headers=kim, json={"e": "baska@example.com", "email": "baska@example.com"})
        assert r.status_code == 200, r.text
        assert r.headers["cache-control"] == "no-store"
        veri = _dogrula(r.json()["belirtec"])
        assert set(veri) == {"aud", "e", "iat", "exp", "jti"}
        assert (veri["aud"], veri["e"]) == ("kuzgun", eposta)
        assert veri["exp"] - veri["iat"] == 60 and abs(veri["iat"] - time.time()) < 5
        jtiler.add(veri["jti"])
    assert len(jtiler) == 3


@pytest.mark.asyncio
async def test_kime_ve_ne_zaman_verilmez(client, monkeypatch):
    admin = await _giris(client, "kapaliadmin", "admin")
    uye = await _giris(client, "kapaliuye")
    await _web_yaz(client, admin, KUZGUN_KOKENI)
    assert (await client.post(ADRES)).status_code == 401
    assert (await client.get(ADRES, headers=uye)).status_code == 405

    async def kur(sql):
        async with engine.begin() as conn:
            await conn.execute(text(f"UPDATE users SET {sql} WHERE username='kapaliuye'"))

    for sql, geri in (("email_verified=false", "email_verified=true"), ("active=false", "active=true"),
                      ("must_change_password=true", "must_change_password=false")):
        await kur(sql)
        assert (await client.post(ADRES, headers=uye)).status_code == 403, sql
        await kur(geri)
    assert (await client.post(ADRES, headers=uye)).status_code == 200

    # Panelden başka bir adres yazılsa da belirteç o adres için üretilmez.
    for surum, web in enumerate((
        "https://baska.example.com/", "https://kuzgun-web.onrender.com.baska.example.com/",
        "https://baska.example.com/?https://kuzgun-web.onrender.com",
    ), start=1):
        await _web_yaz(client, admin, web, surum)
        assert (await client.post(ADRES, headers=uye)).status_code == 404, web
    await _web_yaz(client, admin, KUZGUN_KOKENI, 4, show=False)
    assert (await client.post(ADRES, headers=uye)).status_code == 404
    await _web_yaz(client, admin, KUZGUN_KOKENI, 5)
    monkeypatch.setattr(get_settings(), "KUZGUN_UYELIK_ANAHTARI", "kisa")
    assert (await client.post(ADRES, headers=uye)).status_code == 404


def test_sozlesmedeki_ornek():
    """Kuzgun tarafı aynı örneği doğrular (GECIS-SOZLESMESI.md)."""
    b = belirtec_uret("ornek-anahtar-" + "0" * 32, "kuzgun", {"e": "uye@example.com"}, 1800000000, "ornek-jti")
    assert b == (
        "eyJhdWQiOiJrdXpndW4iLCJlIjoidXllQGV4YW1wbGUuY29tIiwiaWF0IjoxODAwMDAwMDAwLCJleHAiOjE4MDAwMDAwNjAsImp0aSI6Im9ybmVrLWp0aSJ9"
        ".y2ntEVLGAbYd28OmCNcyeT91th-5qaJttiCZZ6_elyM"
    )


@pytest.mark.asyncio
async def test_stok_belirteci_bir_kez_oturuma_cevrilir(client, monkeypatch):
    uye = await _giris(client, "stokuye", "senior")
    assert (await client.post(STOK)).status_code == 401
    assert (await client.post("/api/v1/gecis/baska", headers=uye)).status_code == 404

    async def al():
        r = await client.post(STOK, headers=uye)
        assert r.status_code == 200, r.text
        return r.json()["belirtec"]

    async def cevir(b):
        return await client.post(f"{STOK}/oturum", json={"belirtec": b})

    b = await al()
    r = await cevir(b)
    assert r.status_code == 200, r.text
    ben = (await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {r.json()['access_token']}"})).json()
    assert (ben["username"], ben["role"]) == ("stokuye", "senior")
    assert (await cevir(b)).status_code == 401, "ikinci kullanım"

    govde, imza = (await al()).split(".")
    veri = json.loads(_coz(govde))
    sahte = base64.urlsafe_b64encode(json.dumps({**veri, "u": 1}).encode()).rstrip(b"=").decode()
    assert (await cevir(f"{sahte}.{imza}")).status_code == 401, "değiştirilmiş"
    # Aynı gizli anahtarla bile başka hedefin belirteci ve süresi geçen kabul edilmez.
    ana, simdi = get_settings().SECRET_KEY, int(time.time())
    for hedef, iat in (("kuzgun", simdi), ("stok", simdi - 61), ("stok", simdi + 30)):
        assert (await cevir(belirtec_uret(ana, hedef, {"u": veri["u"]}, iat, f"j{hedef}{iat}"))).status_code == 401
    # Sunucu yeniden başlamadan önce verilen (kullanıldı mı bilinmiyor).
    b = await al()
    monkeypatch.setattr(gecis, "_basladi", simdi + 5)
    assert (await cevir(b)).status_code == 401
    monkeypatch.setattr(gecis, "_basladi", 0)
    # Belirteç verildikten sonra kapatılan hesap giremez.
    b = await al()
    async with engine.begin() as conn:
        await conn.execute(text("UPDATE users SET active=false WHERE username='stokuye'"))
    assert (await cevir(b)).status_code == 401
