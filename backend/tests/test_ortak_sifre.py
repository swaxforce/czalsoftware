"""Eski ortak şifreyle giren üye, yeni şifre belirlemeden devam edemez."""
import hashlib

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.core import security
from app.db.session import engine
from app.main import app

ORTAK = "Deneme-Ortak-1!"


@pytest.mark.asyncio
async def test_ortak_sifreyle_giren_yeni_sifre_belirler(monkeypatch):
    monkeypatch.setattr(
        security, "_ESKI_ORTAK_SIFRE",
        hashlib.sha256(f"czal-eski-ortak:{ORTAK}".encode()).hexdigest(),
    )
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        async def gir(ad, sifre):
            return await client.post("/api/v1/auth/login", data={"username": ad, "password": sifre})

        for ad in ("ortakli", "normal"):
            r = await client.post("/api/v1/auth/register", json={
                "username": ad, "email": f"{ad}@example.com", "password": "StrongPass123",
            })
            assert r.status_code == 201, r.text
        async with engine.begin() as conn:
            await conn.execute(text("UPDATE users SET active = true"))
            await conn.execute(
                text("UPDATE users SET password_hash = :h WHERE username = 'ortakli'"),
                {"h": security.get_password_hash(ORTAK)},
            )

        # Kendi şifresi olan üye etkilenmez.
        h = {"Authorization": f"Bearer {(await gir('normal', 'StrongPass123')).json()['access_token']}"}
        assert (await client.get("/api/v1/auth/me", headers=h)).json()["must_change_password"] is False
        assert (await client.get("/api/v1/auth/directory", headers=h)).status_code == 200

        r = await gir("ortakli", ORTAK)
        assert r.status_code == 200
        h = {"Authorization": f"Bearer {r.json()['access_token']}"}
        assert (await client.get("/api/v1/auth/me", headers=h)).json()["must_change_password"] is True
        r = await client.get("/api/v1/auth/directory", headers=h)
        assert r.status_code == 403
        assert r.headers["x-auth-reason"] == "password_change_required"
        # Şifre vermeden profil değiştirilemez, aynı ortak şifre yeniden seçilemez.
        assert (await client.put("/api/v1/auth/me", headers=h, json={"phone": "1"})).status_code == 403
        assert (await client.put("/api/v1/auth/me", headers=h, json={"password": ORTAK})).status_code == 400

        r = await client.put("/api/v1/auth/me", headers=h, json={"password": "Kendi-Sifrem-42"})
        assert r.status_code == 200 and r.json()["must_change_password"] is False
        assert (await client.get("/api/v1/auth/directory", headers=h)).status_code == 200
        assert (await gir("ortakli", ORTAK)).status_code == 401
        assert (await gir("ortakli", "Kendi-Sifrem-42")).status_code == 200
