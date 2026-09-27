import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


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
                "role": "admin",
            },
        )
        assert registration.status_code == 201
        headers = {"Authorization": f"Bearer {registration.json()['access_token']}"}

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
        assert (await client.get("/api/v1/code-archive")).json() == []
