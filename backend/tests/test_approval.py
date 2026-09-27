import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.main import app
from app.db.session import engine


@pytest.mark.asyncio
async def test_register_creates_pending_user_and_approval_flow():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        reg = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "onaybekleyen",
                "email": "onaybekleyen@example.com",
                "password": "StrongPass123",
                "full_name": "Onay Bekleyen",
                "phone": "05000000000",
                "role": "admin",  # guvenlik: yok sayilmali, junior olmali
            },
        )
        assert reg.status_code == 201, reg.text
        body = reg.json()
        assert body["role"] == "junior"
        assert body["active"] is False
        assert "access_token" not in body
        assert body["grade"] is None
        user_id = body["id"]

        # Onaysiz giris 403 vermeli
        denied = await client.post(
            "/api/v1/auth/login",
            data={"username": "onaybekleyen", "password": "StrongPass123"},
        )
        assert denied.status_code == 403, denied.text

        # Bootstrap admin: bu kullaniciyi DB'den admin+aktif yap, giris yap
        async with engine.begin() as conn:
            await conn.execute(
                text("UPDATE users SET role = 'admin', active = true WHERE id = :uid"),
                {"uid": user_id},
            )
        login = await client.post(
            "/api/v1/auth/login",
            data={"username": "onaybekleyen", "password": "StrongPass123"},
        )
        assert login.status_code == 200, login.text
        headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
        approve = await client.post(f"/api/v1/auth/users/{user_id}/approve", headers=headers)
        assert approve.status_code == 200, approve.text
        assert approve.json()["active"] is True