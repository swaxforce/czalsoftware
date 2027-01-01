"""Kod Arena özeti: oturum şart, yalnız gereken alanlar döner, hata 502 olur."""
import httpx
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.api.v1 import kod_arena
from app.db.session import engine
from app.main import app

ADRES = "/api/v1/kod-arena"


@pytest.fixture(autouse=True)
def bos_onbellek(monkeypatch):
    monkeypatch.setattr(kod_arena, "_onbellek", {"sonraki": 0.0, "veri": None})


async def _uye(client: AsyncClient) -> dict:
    r = await client.post(
        "/api/v1/auth/register",
        json={"username": "arenauye", "email": "arena@example.com", "password": "StrongPass123"},
    )
    assert r.status_code == 201, r.text
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET active = true WHERE id = :uid"), {"uid": r.json()["id"]}
        )
    r = await client.post(
        "/api/v1/auth/login", data={"username": "arenauye", "password": "StrongPass123"}
    )
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _arena(monkeypatch, cevapla):
    """Arena sunucusunun yerine geçer; gerçek ağa çıkılmaz."""
    asil = httpx.AsyncClient
    monkeypatch.setattr(
        kod_arena.httpx,
        "AsyncClient",
        lambda **kw: asil(transport=httpx.MockTransport(cevapla), **kw),
    )


@pytest.mark.asyncio
async def test_kod_arena_ozeti(monkeypatch):
    istekler = []

    def cevapla(istek: httpx.Request) -> httpx.Response:
        istekler.append(istek.url.path)
        if istek.url.path == "/api/leaderboard":
            return httpx.Response(200, json={"leaderboard": [
                {"rank": 1, "username": "ada", "totalScore": 800, "role": "superadmin", "emailVerified": True},
                {"rank": 2, "username": "yasakli", "totalScore": 5, "banned": True, "banReason": "x"},
            ]})
        return httpx.Response(200, json={"motd": "Merhaba", "announcements": [{"id": "a", "title": "T", "author": "admin"}]})

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        assert (await client.get(ADRES)).status_code == 401
        uye = await _uye(client)
        _arena(monkeypatch, cevapla)
        r = await client.get(ADRES, headers=uye)
        assert r.status_code == 200, r.text
        veri = r.json()
        assert veri["leaderboard"] == [
            {"rank": 1, "username": "ada", "avatar": None, "skillLevel": None, "totalScore": 800}
        ]
        assert veri["motd"] == "Merhaba"
        assert "author" not in veri["announcements"][0]

        # İkinci istek saklanan cevaptan gelir.
        await client.get(ADRES, headers=uye)
        assert len(istekler) == 2


@pytest.mark.asyncio
async def test_kod_arena_kapaliysa_502(monkeypatch):
    def cevapla(istek: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("kapali", request=istek)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        uye = await _uye(client)
        _arena(monkeypatch, cevapla)
        r = await client.get(ADRES, headers=uye)
        assert r.status_code == 502
