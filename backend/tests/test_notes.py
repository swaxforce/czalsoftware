"""Kullanıcıya özel notlar: CRUD, yalıtım (başkasının notu görünmez) ve filtre."""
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


async def register(client: AsyncClient, username: str, role: str = "junior") -> dict:
    response = await client.post(
        "/api/v1/auth/register",
        json={
            "username": username,
            "email": f"{username}@example.com",
            "password": "StrongPass123",
        },
    )
    assert response.status_code == 201, response.text
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role = :r, active = true WHERE id = :uid"),
            {"r": role, "uid": response.json()["id"]},
        )
    return await _login(client, username)


@pytest.mark.asyncio
async def test_notes_crud_and_ownership_isolation():
    """Not ekle/güncelle/sil; diğer üyenin notu 404, listeler ayrık."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        alice = await register(client, "notealice")
        bob = await register(client, "notebob")

        # Anonim erişim kapalı.
        anon = await client.get("/api/v1/notes")
        assert anon.status_code in (401, 403)

        created = await client.post(
            "/api/v1/notes",
            json={"title": "Toplantı notu", "content": "Raf düzeni konuşuldu.", "kind": "note"},
            headers=alice,
        )
        assert created.status_code == 201, created.text
        note_id = created.json()["id"]

        # Bob listesinde Alice'in notu yok.
        bob_list = await client.get("/api/v1/notes", headers=bob)
        assert bob_list.status_code == 200
        assert all(n["id"] != note_id for n in bob_list.json())

        # Bob o nota yazamaz/silemez (404 — varlık sızıntısı yok).
        assert (await client.put(f"/api/v1/notes/{note_id}", json={"title": "hack"}, headers=bob)).status_code == 404
        assert (await client.delete(f"/api/v1/notes/{note_id}", headers=bob)).status_code == 404

        # Alice günceller: parçalı alan değişimi.
        updated = await client.put(
            f"/api/v1/notes/{note_id}", json={"done": True}, headers=alice
        )
        assert updated.status_code == 200
        assert updated.json()["done"] is True
        assert updated.json()["title"] == "Toplantı notu"

        # Silme 204; listeden düşer.
        deleted = await client.delete(f"/api/v1/notes/{note_id}", headers=alice)
        assert deleted.status_code == 204
        after = await client.get("/api/v1/notes", headers=alice)
        assert all(n["id"] != note_id for n in after.json())


@pytest.mark.asyncio
async def test_notes_kind_filter_and_plan_items():
    """kind=plan filtresi yalnızca plan maddelerini döndürür."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        user = await register(client, "noteplan")

        note = await client.post(
            "/api/v1/notes", json={"title": "Serbest not"}, headers=user
        )
        assert note.status_code == 201
        plan = await client.post(
            "/api/v1/notes",
            json={"title": "Stok sayımı", "kind": "plan"},
            headers=user,
        )
        assert plan.status_code == 201

        plans = await client.get("/api/v1/notes?kind=plan", headers=user)
        assert plans.status_code == 200
        assert [n["id"] for n in plans.json()] == [plan.json()["id"]]
        assert plans.json()[0]["kind"] == "plan"

        notes = await client.get("/api/v1/notes?kind=note", headers=user)
        assert [n["id"] for n in notes.json()] == [note.json()["id"]]

        # Geçersiz kind değeri 422 (şema doğrulaması).
        bad = await client.get("/api/v1/notes?kind=yok", headers=user)
        assert bad.status_code == 422