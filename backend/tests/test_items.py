import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.main import app
from app.db.session import engine


async def _login(client: AsyncClient, username: str) -> dict:
    response = await client.post(
        "/api/v1/auth/login",
        data={"username": username, "password": "StrongPass123"},
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


async def register(client: AsyncClient, username: str, role: str) -> dict:
    """Test kullanicisi olustur: register (pasif) -> DB'den rol+aktif ata -> login."""
    response = await client.post(
        "/api/v1/auth/register",
        json={
            "username": username,
            "email": f"{username}@example.com",
            "password": "StrongPass123",
        },
    )
    assert response.status_code == 201, response.text
    user_id = response.json()["id"]
    enum_role = {"admin": "ADMIN", "yetkili": "YETKILI"}.get(role, "COMEZ")
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role = :r, active = true WHERE id = :uid"),
            {"r": enum_role, "uid": user_id},
        )
    return await _login(client, username)


@pytest.mark.asyncio
async def test_item_crud_and_role_permissions():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yetkili_headers = await register(client, "itemyetkili", "yetkili")
        comez_headers = await register(client, "itemcomez", "çömez")

        forbidden = await client.post(
            "/api/v1/items", json={"name": "Arduino Uno"}, headers=comez_headers
        )
        assert forbidden.status_code == 403

        created = await client.post(
            "/api/v1/items",
            json={"name": "Arduino Uno", "serial_number": "ARD-001"},
            headers=yetkili_headers,
        )
        assert created.status_code == 201, created.text
        item_id = created.json()["id"]

        listed = await client.get("/api/v1/items?search=Arduino", headers=comez_headers)
        assert listed.status_code == 200
        assert listed.json()[0]["id"] == item_id

        updated = await client.put(
            f"/api/v1/items/{item_id}",
            json={"status": "in_use", "quantity": 2, "min_quantity": 3},
            headers=yetkili_headers,
        )
        assert updated.status_code == 200
        assert updated.json()["status"] == "in_use"

        location = await client.post(
            "/api/v1/locations",
            json={"name": "Elektronik Dolabı", "kind": "cabinet"},
            headers=yetkili_headers,
        )
        assert location.status_code == 201, location.text
        location_id = location.json()["id"]

        moved = await client.put(
            f"/api/v1/items/{item_id}",
            json={"location_id": location_id},
            headers=yetkili_headers,
        )
        assert moved.status_code == 200
        assert moved.json()["location_id"] == location_id

        low_stock = await client.get("/api/v1/items/low-stock", headers=comez_headers)
        assert low_stock.status_code == 200
        assert low_stock.json()[0]["id"] == item_id