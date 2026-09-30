"""Eski adların yeni terminolojiye taşınması (veri düzeltmesi) testleri.

Kullanıcı isteği: "Sarf Malzemeleri" artık "Mekanik Eşya". Veri kaybı olmasın:
kategori/konum adı güncellenir, ürünler kategorisiz kalmaz.
"""
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.core import bootstrap
from app.db.session import engine
from app.main import app


async def _login(client: AsyncClient, username: str) -> dict:
    response = await client.post(
        "/api/v1/auth/login",
        data={"username": username, "password": "StrongPass123"},
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


async def _register_and_promote(client: AsyncClient, username: str) -> None:
    register_payload = {
        "username": username,
        "email": f"{username}@example.com",
        "password": "StrongPass123",
    }
    response = await client.post("/api/v1/auth/register", json=register_payload)
    assert response.status_code == 201, response.text
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role = 'admin', active = true WHERE id = :uid"),
            {"uid": response.json()["id"]},
        )


@pytest.mark.asyncio
async def test_legacy_names_are_renamed_without_losing_items():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        await _register_and_promote(client, "legacy-admin")
        headers = await _login(client, "legacy-admin")

        category = await client.post(
            "/api/v1/categories", json={"name": "Sarf Malzemeleri"}, headers=headers
        )
        assert category.status_code == 201, category.text
        category_id = category.json()["id"]

        location = await client.post(
            "/api/v1/locations",
            json={"name": "Sarf Malzemeler", "kind": "bin"},
            headers=headers,
        )
        assert location.status_code == 201, location.text

        item = await client.post(
            "/api/v1/items",
            json={"name": "Tornavida seti", "category_id": category_id, "quantity": 0},
            headers=headers,
        )
        assert item.status_code == 201, item.text
        item_id = item.json()["id"]

        await bootstrap.migrate_legacy_names()

        # Kategori yeni adı taşıyor, ürün hâlâ o kategoriye bağlı.
        detail = await client.get(f"/api/v1/items/{item_id}", headers=headers)
        assert detail.status_code == 200, detail.text
        assert detail.json()["category_id"] == category_id

        categories = await client.get("/api/v1/categories", headers=headers)
        names = [c["name"] for c in categories.json()]
        assert "Mekanik Eşya" in names
        assert "Sarf Malzemeleri" not in names

        locations = await client.get("/api/v1/locations", headers=headers)
        location_names = [loc["name"] for loc in locations.json()]
        assert "Mekanik Eşya" in location_names
        assert "Sarf Malzemeler" not in location_names

        # Idempotent: ikinci kez çalıştırmak hata vermez, ad bozulmaz.
        await bootstrap.migrate_legacy_names()
        again = await client.get("/api/v1/categories", headers=headers)
        assert [c["name"] for c in again.json()].count("Mekanik Eşya") == 1


@pytest.mark.asyncio
async def test_legacy_rename_merges_into_existing_target_category():
    """Yeni ad zaten varsa eski kategori silinir, ürünler yeni kayda taşınır."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        await _register_and_promote(client, "merge-admin")
        headers = await _login(client, "merge-admin")

        old = await client.post(
            "/api/v1/categories", json={"name": "Sarf Malzeme"}, headers=headers
        )
        new = await client.post(
            "/api/v1/categories", json={"name": "Mekanik Eşya"}, headers=headers
        )
        assert old.status_code == 201 and new.status_code == 201
        new_id = new.json()["id"]

        item = await client.post(
            "/api/v1/items",
            json={"name": "Pense", "category_id": old.json()["id"], "quantity": 0},
            headers=headers,
        )
        assert item.status_code == 201, item.text

        await bootstrap.migrate_legacy_names()

        detail = await client.get(f"/api/v1/items/{item.json()['id']}", headers=headers)
        assert detail.json()["category_id"] == new_id
        categories = await client.get("/api/v1/categories", headers=headers)
        assert "Sarf Malzeme" not in [c["name"] for c in categories.json()]
