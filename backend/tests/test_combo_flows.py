"""Yaz-ve-sec combo akislarinin backend karsiligi.

Arayuzde kategori/konum alanina "yeni deger" yazildiginda tek pencerede kayit
acilir. Bu testler o akisin (senior yetkisi, ikiz kayit engeli, urunle eslesme)
backend karsiligini dogrular.
"""
import pytest
from httpx import AsyncClient, ASGITransport
from sqlalchemy import text

from app.main import app
from app.db.session import engine


async def _register_and_set_role(client: AsyncClient, username: str, role: str) -> None:
    register_response = await client.post(
        "/api/v1/auth/register",
        json={
            "username": username,
            "email": f"{username}@example.com",
            "password": "StrongPass123",
        },
    )
    assert register_response.status_code == 201, register_response.text
    user_id = register_response.json()["id"]

    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role = :role, active = true WHERE id = :uid"),
            {"role": role, "uid": user_id},
        )


async def _login(client: AsyncClient, username: str) -> dict:
    response = await client.post(
        "/api/v1/auth/login",
        data={"username": username, "password": "StrongPass123"},
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.mark.asyncio
async def test_senior_can_create_category_for_combo():
    """Urun formunda yazilan yeni kategori senior tarafindan olusturulabilir."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        await _register_and_set_role(client, "combo_senior", "senior")
        headers = await _login(client, "combo_senior")

        create = await client.post(
            "/api/v1/categories",
            json={"name": "Yeni Combo Kategori", "description": "formdan olustu"},
            headers=headers,
        )
        assert create.status_code == 201, create.text
        category_id = create.json()["id"]

        # Ikiz kategori adi engellenmeli (ayni pencereden tekrar deneme).
        duplicate = await client.post(
            "/api/v1/categories",
            json={"name": "Yeni Combo Kategori"},
            headers=headers,
        )
        assert duplicate.status_code == 400, duplicate.text

        # Denetim kaydi dusmeli (kim, ne zaman ekledi).
        audit = await client.get("/api/v1/audit-logs?limit=50", headers=headers)
        assert audit.status_code == 200, audit.text
        assert any(
            row.get("action") == "category.created"
            and (row.get("details") or {}).get("name") == "Yeni Combo Kategori"
            for row in audit.json()
        )

        # Yeni kategoriyle urun olusturulabilmeli (tek formun devami).
        item = await client.post(
            "/api/v1/items",
            json={
                "name": "Combo ile eklenen urun",
                "category_id": category_id,
                "quantity": 3,
                "min_quantity": 1,
                "status": "available",
            },
            headers=headers,
        )
        assert item.status_code == 201, item.text
        assert item.json()["category_id"] == category_id

        listed = await client.get("/api/v1/items?limit=500", headers=headers)
        assert listed.status_code == 200, listed.text
        assert any(
            row["id"] == item.json()["id"] for row in listed.json()
        ), "Eklenen urun listede gorunmeli"


@pytest.mark.asyncio
async def test_junior_cannot_create_category():
    """Uye (junior) kategori/konum olusturamaz; yetki sinirlari korunmali."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        await _register_and_set_role(client, "combo_junior", "junior")
        headers = await _login(client, "combo_junior")

        category = await client.post(
            "/api/v1/categories", json={"name": "Yetkisiz Kategori"}, headers=headers
        )
        assert category.status_code == 403, category.text

        location = await client.post(
            "/api/v1/locations",
            json={"name": "Yetkisiz Konum", "kind": "room"},
            headers=headers,
        )
        assert location.status_code == 403, location.text


@pytest.mark.asyncio
async def test_senior_can_create_location_and_duplicate_blocked():
    """Konum alani da "yaz & sec" ile acilir; ikiz ad+tur engellenir."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        await _register_and_set_role(client, "combo_loc", "senior")
        headers = await _login(client, "combo_loc")

        create = await client.post(
            "/api/v1/locations",
            json={"name": "Combo Depo", "kind": "cabinet"},
            headers=headers,
        )
        assert create.status_code == 201, create.text

        duplicate = await client.post(
            "/api/v1/locations",
            json={"name": "Combo Depo", "kind": "cabinet"},
            headers=headers,
        )
        assert duplicate.status_code == 400, duplicate.text

        # Ayni ad, farkli tur olabilmeli (dolap ve raf ayni adi tasuyabilir).
        other_kind = await client.post(
            "/api/v1/locations",
            json={"name": "Combo Depo", "kind": "shelf"},
            headers=headers,
        )
        assert other_kind.status_code == 201, other_kind.text

        audit = await client.get("/api/v1/audit-logs?limit=50", headers=headers)
        assert audit.status_code == 200, audit.text
        assert any(
            row.get("action") == "location.created" for row in audit.json()
        )