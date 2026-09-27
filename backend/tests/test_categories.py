import pytest
from httpx import AsyncClient, ASGITransport
from sqlalchemy import text

from app.main import app
from app.db.session import engine


async def _login(client: AsyncClient, username: str) -> dict:
    """Onayli kullaniciya login olup auth header don."""
    response = await client.post(
        "/api/v1/auth/login",
        data={"username": username, "password": "StrongPass123"},
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


async def _register_and_approve(client: AsyncClient, username: str) -> None:
    register_payload = {
        "username": username,
        "email": f"{username}@example.com",
        "password": "StrongPass123",
    }

    register_response = await client.post("/api/v1/auth/register", json=register_payload)
    assert register_response.status_code == 201, register_response.text
    user_id = register_response.json()["id"]

    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role = 'ADMIN', active = true WHERE id = :uid"),
            {"uid": user_id},
        )


@pytest.mark.asyncio
async def test_category_crud_flow():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        await _register_and_approve(client, "admincat")
        headers = await _login(client, "admincat")

        create_response = await client.post(
            "/api/v1/categories",
            json={"name": "Mikrodenetleyici", "description": "Denetleyici kartlar"},
            headers=headers,
        )
        assert create_response.status_code == 201, create_response.text
        created = create_response.json()
        assert created["name"] == "Mikrodenetleyici"
        assert created["description"] == "Denetleyici kartlar"

        list_response = await client.get("/api/v1/categories", headers=headers)
        assert list_response.status_code == 200, list_response.text
        data = list_response.json()
        assert any(item["name"] == "Mikrodenetleyici" for item in data)

        category_id = created["id"]
        update_response = await client.put(
            f"/api/v1/categories/{category_id}",
            json={"name": "Mikrodenetleyici Geliştirme", "description": "Geliştirici kartlar"},
            headers=headers,
        )
        assert update_response.status_code == 200, update_response.text
        assert update_response.json()["name"] == "Mikrodenetleyici Geliştirme"

        delete_response = await client.delete(f"/api/v1/categories/{category_id}", headers=headers)
        assert delete_response.status_code == 204, delete_response.text
