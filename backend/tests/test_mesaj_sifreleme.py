"""Mesajlar veritabanında şifreli durur, uçlar düz metin görmeye devam eder."""
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.core.config import get_settings
from app.core.mesaj_donusumu import acilista_donustur, donustur
from app.core.mesaj_sifreleme import OKUNAMADI, coz, sifrele
from app.db.session import engine
from app.main import app
from tests.test_private_chat import register


@pytest.fixture()
def anahtar(monkeypatch):
    """Ayar nesnesi önbellekte; değerler test bitince eski hâline döner."""
    ayar = get_settings()
    monkeypatch.setattr(ayar, "MESSAGE_ENCRYPTION_KEY", "test-anahtari-bir")
    monkeypatch.setattr(ayar, "MESSAGE_ENCRYPTION_OLD_KEYS", "")
    monkeypatch.setattr(ayar, "MESSAGE_ENCRYPTION_BACKFILL", "")
    return lambda **d: [monkeypatch.setattr(ayar, f"MESSAGE_ENCRYPTION_{k}", v) for k, v in d.items()]


@pytest_asyncio.fixture()
async def client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c


async def _ham(tablo: str) -> list[str]:
    async with engine.connect() as conn:
        return [r[0] for r in await conn.execute(text(f"SELECT content FROM {tablo} ORDER BY id"))]


def test_sifrele_coz(anahtar):
    a, b = sifrele("Toplantı 18:00'de 🤖", "x.content"), sifrele("Toplantı 18:00'de 🤖", "x.content")
    assert a != b and "Toplantı" not in a
    assert coz(a, "x.content") == "Toplantı 18:00'de 🤖"
    # Eski düz mesaj olduğu gibi okunur.
    assert coz("düz mesaj", "x.content") == "düz mesaj"
    # Başka tablodan kopyalanan ya da kurcalanan kayıt kabul edilmez.
    assert coz(a, "y.content") is None
    assert coz(a[:-6] + "AAAA==", "x.content") is None
    assert coz("enc:v1:bozuk", "x.content") is None


def test_anahtar_degisince_eskiler_okunur(anahtar):
    eski = sifrele("merhaba", "x.content")
    anahtar(KEY="test-anahtari-iki", OLD_KEYS="test-anahtari-bir")
    assert coz(eski, "x.content") == "merhaba"
    assert sifrele("merhaba", "x.content").split(":")[2] != eski.split(":")[2]
    anahtar(OLD_KEYS="")
    assert coz(eski, "x.content") is None


def test_anahtar_yoksa_duz_yazilir(anahtar):
    anahtar(KEY="")
    assert sifrele("merhaba", "x.content") == "merhaba"


@pytest.mark.asyncio
async def test_ozel_mesaj_sohbet_ve_ekip_mesaji(client, anahtar):
    ali, _ = await register(client, "sf_ali", "admin")
    veli, veli_id = await register(client, "sf_veli")
    r = await client.post(f"/api/v1/chat/private/{veli_id}", json={"content": "gizli söz"}, headers=ali)
    assert r.status_code == 201 and r.json()["content"] == "gizli söz"
    r = await client.post("/api/v1/chat/messages", json={"content": "herkese selam"}, headers=ali)
    assert r.status_code == 201, r.text
    mesaj = r.json()["id"]
    ekip = (await client.post("/api/v1/teams", json={"name": "Yazılım Ekibi"}, headers=ali)).json()["id"]
    r = await client.post(f"/api/v1/teams/{ekip}/messages", json={"content": "ekip sözü"}, headers=ali)
    assert r.status_code in (200, 201), r.text

    for tablo in ("private_messages", "chat_messages", "team_messages"):
        ham = await _ham(tablo)
        assert ham and all(h.startswith("enc:v1:") for h in ham), tablo

    # Düzenleme ve sabitleme şifreli kayıtta da çalışır.
    r = await client.patch(f"/api/v1/chat/messages/{mesaj}", json={"content": "herkese merhaba"}, headers=ali)
    assert r.status_code == 200 and r.json()["content"] == "herkese merhaba"
    r = await client.post(f"/api/v1/chat/messages/{mesaj}/pin", json={"days": 7}, headers=ali)
    assert r.status_code == 200, r.text
    assert all(h.startswith("enc:v1:") for h in await _ham("chat_messages"))
    gelen = (await client.get("/api/v1/chat/messages", headers=veli)).json()
    assert "herkese merhaba" in [m["content"] for m in (gelen if isinstance(gelen, list) else gelen["messages"])]


@pytest.mark.asyncio
async def test_eski_mesajlar_sifrelenir_ve_geri_donulur(client, anahtar):
    anahtar(KEY="")
    ali, _ = await register(client, "sf_ali", "admin")
    _, veli_id = await register(client, "sf_veli")
    for i in range(3):
        await client.post(f"/api/v1/chat/private/{veli_id}", json={"content": f"eski {i}"}, headers=ali)
    duz = await _ham("private_messages")
    assert duz == ["eski 0", "eski 1", "eski 2"]

    # Anahtar yokken dönüşüm istenirse hiçbir şey yapılmaz.
    anahtar(BACKFILL="encrypt")
    await acilista_donustur()
    assert await _ham("private_messages") == duz

    anahtar(KEY="test-anahtari-bir")
    await acilista_donustur()
    assert all(h.startswith("enc:v1:") for h in await _ham("private_messages"))
    assert (await donustur("encrypt"))["private_messages"] == 0  # ikinci kez bir şey değişmez
    okunan = (await client.get(f"/api/v1/chat/private/{veli_id}", headers=ali)).json()
    assert [m["content"] for m in (okunan if isinstance(okunan, list) else okunan["messages"])] == duz

    # Geri dönüş: kayıtlar aslına döner, yeni mesaj da düz yazılır.
    anahtar(BACKFILL="decrypt")
    await acilista_donustur()
    await client.post(f"/api/v1/chat/private/{veli_id}", json={"content": "yeni"}, headers=ali)
    assert await _ham("private_messages") == [*duz, "yeni"]


@pytest.mark.asyncio
async def test_anahtar_kaybolursa_site_calisir(client, anahtar):
    ali, _ = await register(client, "sf_ali", "admin")
    _, veli_id = await register(client, "sf_veli")
    await client.post(f"/api/v1/chat/private/{veli_id}", json={"content": "söz"}, headers=ali)
    anahtar(KEY="baska")
    r = await client.get(f"/api/v1/chat/private/{veli_id}", headers=ali)
    assert r.status_code == 200
    assert OKUNAMADI in r.text
    # Açılamayan kayıt düz metne dönüşümde de bozulmaz.
    onceki = await _ham("private_messages")
    await donustur("decrypt")
    assert await _ham("private_messages") == onceki
