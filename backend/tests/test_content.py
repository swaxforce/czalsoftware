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


@pytest.mark.asyncio
async def test_public_content_and_privileged_code_management():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/api/v1/announcements",
            json={
                "title": "Robot yarışması",
                "summary": "Başvuru başladı",
                "date": "2026-09-27",
                "status": "published",
            },
        )
        assert response.status_code == 401

        response = await client.get("/api/v1/announcements")
        assert response.status_code == 200
        assert response.json() == []

        registration = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "contentadmin",
                "email": "contentadmin@example.com",
                "password": "StrongPass123",
            },
        )
        assert registration.status_code == 201
        user_id = registration.json()["id"]
        async with engine.begin() as conn:
            await conn.execute(
                text("UPDATE users SET role = 'admin', active = true WHERE id = :uid"),
                {"uid": user_id},
            )
        headers = await _login(client, "contentadmin")

        response = await client.post(
            "/api/v1/code-archive",
            headers=headers,
            json={
                "title": "Line follower",
                "description": "Kulüp projesi",
                "repository_url": "https://github.com/example/line-follower",
                "language": "Python",
                "version": "1.0",
                "published": False,
            },
        )
        assert response.status_code == 201
        assert "source" not in response.json()
        assert (await client.get("/api/v1/code-archive")).status_code == 401
        assert (await client.get("/api/v1/code-archive", headers=headers)).json() == []
