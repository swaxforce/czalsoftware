"""Site içeriği: herkes okur, yalnız admin yazar; her alan sunucuda denetlenir."""
import json
from pathlib import Path

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.db.session import engine
from app.main import app
from app.schemas.site_content import BOLUMLER

ADRES = "/api/v1/site-content"
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 64
SPONSOR = {"name": "Örnek Çelik", "text": "Gövde malzemesi", "href": "https://ornek.com/"}


async def _giris(client: AsyncClient, ad: str, rol: str) -> dict:
    r = await client.post("/api/v1/auth/register", json={
        "username": ad, "email": f"{ad}@example.com", "password": "StrongPass123",
    })
    assert r.status_code == 201, r.text
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role = :r, active = true WHERE id = :uid"),
            {"r": rol, "uid": r.json()["id"]},
        )
    r = await client.post("/api/v1/auth/login", data={"username": ad, "password": "StrongPass123"})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest_asyncio.fixture()
async def client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c


@pytest.mark.asyncio
async def test_sponsor_eklenir_cikarilir_ve_baslangica_doner(client):
    assert (await client.get(ADRES)).json() == {}
    admin = await _giris(client, "icerikadmin", "admin")

    r = await client.put(f"{ADRES}/sponsors", headers=admin, json={"data": [SPONSOR], "version": 0})
    assert r.status_code == 200, r.text
    assert (await client.get(ADRES)).json()["sponsors"] == {"data": [SPONSOR], "version": 1}

    # Boş liste "sponsor yok" demektir; başlangıç içeriğine dönmez.
    r = await client.put(f"{ADRES}/sponsors", headers=admin, json={"data": [], "version": 1})
    assert r.status_code == 200
    assert (await client.get(ADRES)).json()["sponsors"] == {"data": [], "version": 2}

    assert (await client.delete(f"{ADRES}/sponsors", headers=admin)).status_code == 204
    assert (await client.get(ADRES)).json() == {}

    kayitlar = (await client.get("/api/v1/audit-logs", headers=admin)).json()
    assert [k["action"] for k in kayitlar if k["entity_type"] == "site_content"].count("update") == 2


@pytest.mark.asyncio
async def test_yalniz_admin_degistirir(client):
    govde = {"data": [SPONSOR], "version": 0}
    dosya = {"dosya": ("a.png", PNG, "image/png")}
    assert (await client.put(f"{ADRES}/sponsors", json=govde)).status_code == 401
    assert (await client.post(f"{ADRES}/images", files=dosya)).status_code == 401
    assert (await client.get(f"{ADRES}/full")).status_code == 401
    for ad, rol in (("icerikuye", "junior"), ("icerikkidemli", "senior")):
        uye = await _giris(client, ad, rol)
        assert (await client.put(f"{ADRES}/sponsors", headers=uye, json=govde)).status_code == 403
        assert (await client.delete(f"{ADRES}/sponsors", headers=uye)).status_code == 403
        assert (await client.post(f"{ADRES}/images", headers=uye, files=dosya)).status_code == 403
    assert (await client.get(ADRES)).json() == {}


@pytest.mark.asyncio
@pytest.mark.parametrize("bozuk", [
    {**SPONSOR, "href": "javascript:alert(1)"},
    {**SPONSOR, "href": "https://ornek.com/\" onclick=\"x"},
    {**SPONSOR, "href": "https://ornek.com@kotu.example/"},
    {**SPONSOR, "logo": "data:image/svg+xml,<svg onload=alert(1)>"},
    {**SPONSOR, "logo": "vitrin/../../gizli.png"},
    {**SPONSOR, "name": "   "},
    {**SPONSOR, "name": "a" * 161},
    {**SPONSOR, "gizli": "alan"},
    "metin",
])
async def test_bozuk_sponsor_reddedilir(client, bozuk):
    admin = await _giris(client, "icerikadmin", "admin")
    r = await client.put(f"{ADRES}/sponsors", headers=admin, json={"data": [bozuk], "version": 0})
    assert r.status_code == 422, r.text
    assert (await client.get(ADRES)).json() == {}


@pytest.mark.asyncio
async def test_bilinmeyen_bolum_ve_tekrar_eden_kayit(client):
    admin = await _giris(client, "icerikadmin", "admin")
    r = await client.put(f"{ADRES}/baska", headers=admin, json={"data": [], "version": 0})
    assert r.status_code == 404
    r = await client.put(f"{ADRES}/sponsors", headers=admin, json={"data": [SPONSOR, SPONSOR], "version": 0})
    assert r.status_code == 422


@pytest.mark.asyncio
async def test_eski_surumun_ustune_yazilmaz(client):
    admin = await _giris(client, "icerikadmin", "admin")
    govde = {"data": [SPONSOR], "version": 0}
    assert (await client.put(f"{ADRES}/sponsors", headers=admin, json=govde)).status_code == 200
    r = await client.put(f"{ADRES}/sponsors", headers=admin, json={"data": [], "version": 0})
    assert r.status_code == 409
    assert (await client.get(ADRES)).json()["sponsors"]["data"] == [SPONSOR]


@pytest.mark.asyncio
async def test_gizli_proje_ziyaretciye_gitmez(client):
    admin = await _giris(client, "icerikadmin", "admin")
    proje = {
        "id": "acik", "name": "Açık", "tagline": "t", "visitorDetail": "d",
        "kind": "robotik", "status": "aktif", "stack": ["Arduino"], "public": True,
    }
    gizli = {**proje, "id": "gizli", "name": "Gizli", "public": False}
    r = await client.put(f"{ADRES}/projects", headers=admin, json={"data": [proje, gizli], "version": 0})
    assert r.status_code == 200, r.text
    acik = (await client.get(ADRES)).json()["projects"]["data"]
    assert [p["id"] for p in acik] == ["acik"]
    hepsi = (await client.get(f"{ADRES}/full", headers=admin)).json()["projects"]["data"]
    assert [p["id"] for p in hepsi] == ["acik", "gizli"]


@pytest.mark.asyncio
async def test_gorsel_yukleme(client):
    admin = await _giris(client, "icerikadmin", "admin")
    r = await client.post(f"{ADRES}/images", headers=admin, files={"dosya": ("logo.png", PNG, "image/png")})
    assert r.status_code == 201, r.text
    src = r.json()["src"]
    gorsel = await client.get(src)
    assert gorsel.content == PNG
    assert gorsel.headers["content-type"] == "image/png"
    assert gorsel.headers["x-content-type-options"] == "nosniff"
    r = await client.put(
        f"{ADRES}/sponsors", headers=admin, json={"data": [{**SPONSOR, "logo": src}], "version": 0}
    )
    assert r.status_code == 200, r.text

    # Uzantı ve bildirilen tür görsel dese de içerik görsel değilse girmez.
    sahte = {"dosya": ("logo.png", b"<svg onload=alert(1)>", "image/png")}
    assert (await client.post(f"{ADRES}/images", headers=admin, files=sahte)).status_code == 422
    buyuk = {"dosya": ("b.png", PNG + b"0" * (2 * 1024 * 1024), "image/png")}
    assert (await client.post(f"{ADRES}/images", headers=admin, files=buyuk)).status_code == 413
    assert (await client.get(f"{ADRES}/images/999999")).status_code == 404


@pytest.mark.asyncio
async def test_sitenin_baslangic_icerigi_semaya_uyar(client):
    """Her bölüm panelde hiç değiştirilmeden kaydedilebilmeli ve aynen dönmeli."""
    icerik = json.loads((Path(__file__).parent / "veri" / "site_icerigi.json").read_text("utf-8"))
    assert set(icerik) == set(BOLUMLER)
    admin = await _giris(client, "icerikadmin", "admin")
    for bolum, veri in icerik.items():
        r = await client.put(f"{ADRES}/{bolum}", headers=admin, json={"data": veri, "version": 0})
        assert r.status_code == 200, f"{bolum}: {r.text}"
    hepsi = (await client.get(f"{ADRES}/full", headers=admin)).json()
    for bolum, veri in icerik.items():
        if isinstance(veri, list):
            assert len(hepsi[bolum]["data"]) == len(veri)
            for gelen, asil in zip(hepsi[bolum]["data"], veri):
                assert gelen.items() >= {k: v for k, v in asil.items() if not isinstance(v, (dict, list))}.items()


@pytest.mark.asyncio
async def test_aydinlatma_metni_yayinlanana_kadar_gizli(client):
    admin = await _giris(client, "icerikadmin", "admin")
    uye = await _giris(client, "icerikuye", "junior")
    metin = {"published": False, "sections": [{"title": "Taslak", "text": ["deneme"]}]}
    r = await client.put(f"{ADRES}/privacy", headers=admin, json={"data": metin, "version": 0})
    assert r.status_code == 200, r.text
    assert "privacy" not in (await client.get(ADRES)).json()
    assert "privacy" not in (await client.get(f"{ADRES}/full", headers=uye)).json()
    assert "privacy" in (await client.get(f"{ADRES}/full", headers=admin)).json()
    await client.put(
        f"{ADRES}/privacy", headers=admin, json={"data": {**metin, "published": True}, "version": 1}
    )
    assert (await client.get(ADRES)).json()["privacy"]["data"]["sections"][0]["title"] == "Taslak"


def test_kod_arena_sorusunun_cevabi_siklarda_olmali():
    import json
    from pathlib import Path

    import pytest
    from pydantic import ValidationError

    arena = json.loads((Path(__file__).parent / "veri" / "site_icerigi.json").read_text("utf-8"))["arena"]
    BOLUMLER["arena"].validate_python(arena)
    BOLUMLER["arena"].validate_python({**arena, "code": None, "answer": None, "options": []})
    with pytest.raises(ValidationError):
        BOLUMLER["arena"].validate_python({**arena, "answer": "12"})


@pytest.mark.asyncio
async def test_kuzgun_indirme_bolumu_acilana_kadar_gizli(client):
    admin = await _giris(client, "kuzgunadmin", "admin")
    uye = await _giris(client, "kuzgunuye", "junior")
    veri = json.loads((Path(__file__).parent / "veri" / "site_icerigi.json").read_text("utf-8"))["kuzgun"]
    acik = {**veri, "show": True}
    r = await client.put(f"{ADRES}/kuzgun", headers=admin, json={"data": acik, "version": 0})
    assert r.status_code == 422
    adresli = {**veri, "href": "https://ornek.test/Kuzgun-Kurulum.exe", "web": "https://kuzgun.ornek.test/"}
    r = await client.put(f"{ADRES}/kuzgun", headers=admin, json={"data": adresli, "version": 0})
    assert r.status_code == 200
    assert "kuzgun" not in (await client.get(ADRES)).json()
    assert "kuzgun" not in (await client.get(f"{ADRES}/full", headers=uye)).json()
    r = await client.put(f"{ADRES}/kuzgun", headers=admin, json={"data": {**adresli, "show": True}, "version": 1})
    assert r.status_code == 200
    # Bölüm herkese görünür ama dosyanın adresi yalnız girişli üyeye verilir.
    indirme = "/api/v1/kuzgun/indirme"
    acik_yanit = await client.get(ADRES)
    assert acik_yanit.json()["kuzgun"]["data"]["show"] is True
    assert acik_yanit.json()["kuzgun"]["data"]["web"] == "https://kuzgun.ornek.test/"
    assert ".exe" not in acik_yanit.text
    assert ".exe" not in (await client.get(f"{ADRES}/full", headers=uye)).text
    assert (await client.get(f"{ADRES}/full", headers=admin)).json()["kuzgun"]["data"]["href"].endswith(".exe")
    assert (await client.get(indirme)).status_code == 401
    for kim in (uye, admin):
        r = await client.get(indirme, headers=kim)
        assert r.json() == {"adres": adresli["href"]}
        assert r.headers["cache-control"] == "no-store"
    async with engine.begin() as conn:
        await conn.execute(text("UPDATE users SET active = false WHERE username = 'kuzgunuye'"))
    assert (await client.get(indirme, headers=uye)).status_code == 403
    r = await client.put(f"{ADRES}/kuzgun", headers=admin, json={"data": {**adresli, "show": False}, "version": 2})
    assert r.status_code == 200
    assert (await client.get(indirme, headers=admin)).status_code == 404
