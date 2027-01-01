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
    enum_role = {"admin": "admin", "senior": "senior", "junior": "junior"}.get(role, "junior")
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role = :r, active = true WHERE id = :uid"),
            {"r": enum_role, "uid": user_id},
        )
    return await _login(client, username)


@pytest.mark.asyncio
async def test_stock_movements_update_quantity_and_audit_log():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        writer = await register(client, "stockwriter", "senior")
        reader = await register(client, "stockreader", "junior")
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

        # Denetim kayitlari staff'e ozel: junior goremez (403).
        denied = await client.get(
            f"/api/v1/audit-logs?item_id={item_id}", headers=reader
        )
        assert denied.status_code == 403

        logs = await client.get(
            f"/api/v1/audit-logs?item_id={item_id}", headers=writer
        )
        assert logs.status_code == 200
        assert any(log["action"] == "stock_movement.created" for log in logs.json())
        assert any(log["action"] == "item.created" for log in logs.json())


@pytest.mark.asyncio
async def test_stock_write_requires_senior_or_admin():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        reader = await register(client, "stockreader2", "junior")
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

        # senior rolu yazma yetkisine sahip olmali
        senior = await register(client, "stockwriter2", "senior")
        created = await client.post(
            "/api/v1/items", json={"name": "Multimetre", "quantity": 1}, headers=senior
        )
        assert created.status_code == 201, created.text
        allowed = await client.post(
            "/api/v1/stock-movements",
            json={
                "item_id": created.json()["id"],
                "movement_type": "stock_in",
                "quantity": 2,
                "reason": "Senior testi",
            },
            headers=senior,
        )
        assert allowed.status_code == 201, allowed.text


def _qr_cikisi(item_id: int, anahtar: str, adet: int = 1) -> dict:
    return {
        "item_id": item_id,
        "movement_type": "stock_out",
        "quantity": adet,
        "reason": "QR ile stok çıkışı",
        "client_key": anahtar,
    }


@pytest.mark.asyncio
async def test_qr_ile_ayni_onay_stogu_bir_kez_dusurur():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yetkili = await register(client, "qryetkili", "senior")
        item_id = (
            await client.post("/api/v1/items", json={"name": "QR servo", "quantity": 3}, headers=yetkili)
        ).json()["id"]
        yol = "/api/v1/stock-movements"

        ilk = await client.post(yol, json=_qr_cikisi(item_id, "okutma-0001"), headers=yetkili)
        tekrar = await client.post(yol, json=_qr_cikisi(item_id, "okutma-0001"), headers=yetkili)
        assert ilk.status_code == tekrar.status_code == 201
        assert tekrar.json()["id"] == ilk.json()["id"]
        assert ilk.json()["new_quantity"] == 2
        assert ilk.json()["user_id"]

        async def adet() -> int:
            return (await client.get(f"/api/v1/items/{item_id}", headers=yetkili)).json()["quantity"]

        assert await adet() == 2
        # Aynı anahtar başka miktarla gelirse sessizce "oldu" denmez.
        assert (
            await client.post(yol, json=_qr_cikisi(item_id, "okutma-0001", 2), headers=yetkili)
        ).status_code == 409
        # Yeni okutma yeni harekettir.
        assert (
            await client.post(yol, json=_qr_cikisi(item_id, "okutma-0002"), headers=yetkili)
        ).status_code == 201
        # Sıfırın altına inmez ve reddedilen istek sayıyı değiştirmez.
        assert (
            await client.post(yol, json=_qr_cikisi(item_id, "okutma-0003", 2), headers=yetkili)
        ).status_code == 400
        assert await adet() == 1
        hareketler = (await client.get(f"{yol}?item_id={item_id}", headers=yetkili)).json()
        assert len(hareketler) == 2


@pytest.mark.asyncio
async def test_qr_ile_dusurmek_giris_ve_yetki_ister():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yetkili = await register(client, "qryetkili2", "senior")
        uye = await register(client, "qruye", "junior")
        item_id = (
            await client.post("/api/v1/items", json={"name": "QR sensör", "quantity": 4}, headers=yetkili)
        ).json()["id"]
        govde = _qr_cikisi(item_id, "okutma-yetkisiz")
        assert (await client.post("/api/v1/stock-movements", json=govde)).status_code == 401
        assert (
            await client.post("/api/v1/stock-movements", json=govde, headers=uye)
        ).status_code == 403
        kalan = await client.get(f"/api/v1/items/{item_id}", headers=uye)
        assert kalan.json()["quantity"] == 4
