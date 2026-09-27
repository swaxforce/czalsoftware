import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


async def register(client: AsyncClient, username: str, role: str) -> dict:
    response = await client.post(
        "/api/v1/auth/register",
        json={
            "username": username,
            "email": f"{username}@example.com",
            "password": "StrongPass123",
            "role": role,
        },
    )
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.mark.asyncio
async def test_stock_movements_update_quantity_and_audit_log():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        writer = await register(client, "stockwriter", "yetkili")
        reader = await register(client, "stockreader", "çömez")
        created = await client.post(
            "/api/v1/items", json={"name": "Kablo", "quantity": 2}, headers=writer
        )
        item_id = created.json()["id"]

        incoming = await client.post(
            "/api/v1/stock-movements",
            json={
                "item_id": item_id,
                "movement_type": "stock_in",
                "quantity": 3,
                "reason": "Yeni satın alma",
            },
            headers=writer,
        )
        assert incoming.status_code == 201, incoming.text
        assert incoming.json()["previous_quantity"] == 2
        assert incoming.json()["new_quantity"] == 5

        outgoing = await client.post(
            f"/api/v1/stock-movements/items/{item_id}",
            json={"movement_type": "stock_out", "quantity": 2, "reason": "Dağıtım"},
            headers=writer,
        )
        assert outgoing.status_code == 201
        assert (await client.get(f"/api/v1/items/{item_id}", headers=reader)).json()[
            "quantity"
        ] == 3

        adjusted = await client.post(
            f"/api/v1/items/{item_id}/stock-movements",
            json={"movement_type": "adjustment", "quantity": 0, "reason": "Sayım"},
            headers=writer,
        )
        assert adjusted.status_code == 201
        assert adjusted.json()["new_quantity"] == 0

        insufficient = await client.post(
            f"/api/v1/stock-movements/items/{item_id}",
            json={"movement_type": "stock_out", "quantity": 4, "reason": "Hatalı çıkış"},
            headers=writer,
        )
        assert insufficient.status_code == 400

        logs = await client.get(
            f"/api/v1/audit-logs?item_id={item_id}", headers=reader
        )
        assert logs.status_code == 200
        assert any(log["action"] == "stock_movement.created" for log in logs.json())
        assert any(log["action"] == "item.created" for log in logs.json())


@pytest.mark.asyncio
async def test_stock_write_requires_admin_or_yetkili():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        reader = await register(client, "stockreader2", "çömez")
        response = await client.post(
            "/api/v1/stock-movements",
            json={
                "item_id": 1,
                "movement_type": "adjustment",
                "quantity": 1,
                "reason": "Nope",
            },
            headers=reader,
        )
        assert response.status_code == 403
