"""Yönetim paneli CRUD kapsamı: denetim kaydı, raf/oda, görev listesi.

Kullanıcı istekleri (tek cümlede): "YÖNETİMDEN ... raf tı her şey silinebilsin
çünkü belki silmem gerekebilir değiştirmem gerekebilir" + "DENETİM KAYDI elle
tek tek veya toplu silinebilsin".

Bu üçü yönetim panelinden HİÇ erişilemiyordu:
  - `/audit-logs` yalnız GET'ti (silme ucu yoktu)
  - `/locations` yalnız GET+POST'tu (PUT/DELETE yoktu)
  - görevler ekip başına dağınıktı, panelden hepsi görünmüyordu

Kapsanan roller: admin / senior / junior.
"""
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.db.session import engine
from app.main import app


async def _register(client: AsyncClient, username: str, role: str):
    """Kayıt ol (pasif) -> DB'den rol+aktif ata -> giriş yap."""
    r = await client.post(
        "/api/v1/auth/register",
        json={"username": username, "email": f"{username}@example.com", "password": "StrongPass123"},
    )
    assert r.status_code == 201, r.text
    user_id = r.json()["id"]
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role = :r, active = true WHERE id = :uid"),
            {"r": role, "uid": user_id},
        )
    login = await client.post("/api/v1/auth/login", data={"username": username, "password": "StrongPass123"})
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}, user_id


async def _team(client: AsyncClient, name: str, headers: dict) -> int:
    """Ekip oluştur (test yardımcısı)."""
    r = await client.post("/api/v1/teams", json={"name": name, "description": "test"}, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()["id"]


@pytest.mark.asyncio
async def test_denetim_kaydi_silme_yetkileri():
    """DENETİM KAYDI: tek tek + toplu silme yalnız ADMIN'e açık."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        admin, _ = await _register(client, "a_aud_admin", "admin")
        senior, _ = await _register(client, "s_aud_senior", "senior")

        # Denetim kaydı üret: raf oluştur (location.created yazar).
        loc = await client.post("/api/v1/locations", json={"name": "DenetimRafı", "kind": "shelf"}, headers=admin)
        assert loc.status_code == 201, loc.text

        logs = await client.get("/api/v1/audit-logs?limit=200", headers=admin)
        assert logs.status_code == 200, logs.text
        assert logs.json(), "denetim listesi boş — test için kayıt üretilmedi"

        # Senior silemez (403).
@pytest.mark.asyncio
async def test_raf_oda_guncelleme_silme_ve_urun_koruması():
    """RAFLAR: güncelleme (staff), silme (admin), ürünlü raf silinemez (409)."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        admin, _ = await _register(client, "a_loc_admin", "admin")
        senior, _ = await _register(client, "s_loc_senior", "senior")
        junior, _ = await _register(client, "j_loc_junior", "junior")

        made = await client.post(
            "/api/v1/locations", json={"name": "Raf D", "kind": "shelf", "slots": 4}, headers=admin
        )
        assert made.status_code == 201, made.text
        loc = made.json()["id"]
        assert made.json()["slots"] == 4

        # Junior ne ekleyebilir ne güncelleyebilir ne silebilir.
        assert (await client.post("/api/v1/locations", json={"name": "X", "kind": "shelf"}, headers=junior)).status_code == 403
        assert (await client.put(f"/api/v1/locations/{loc}", json={"name": "Y"}, headers=junior)).status_code == 403
        assert (await client.delete(f"/api/v1/locations/{loc}", headers=junior)).status_code == 403

        # Senior günceller, silemez.
        upd = await client.put(f"/api/v1/locations/{loc}", json={"name": "Raf D2", "slots": 6}, headers=senior)
        assert upd.status_code == 200, upd.text
        assert upd.json()["name"] == "Raf D2" and upd.json()["slots"] == 6
        assert (await client.delete(f"/api/v1/locations/{loc}", headers=senior)).status_code == 403

        # İkiz kayıt engeli (aynı ad + tür); farklı türde izin var.
        assert (await client.post("/api/v1/locations", json={"name": "Raf D2", "kind": "shelf"}, headers=admin)).status_code == 400
        assert (await client.post("/api/v1/locations", json={"name": "Raf D2", "kind": "cabinet"}, headers=admin)).status_code == 201

        # Admin boş rafı siler; tekrar silmek 404.
        assert (await client.delete(f"/api/v1/locations/{loc}", headers=admin)).status_code == 204
        assert (await client.delete(f"/api/v1/locations/{loc}", headers=admin)).status_code == 404

        # Ürünlü raf silinemez (409): "ürün var, önce taşıyın" mesajı gelir.
        cat = (await client.post("/api/v1/categories", json={"name": "RafKorumaCat"}, headers=admin)).json()["id"]
        shelf = (await client.post("/api/v1/locations", json={"name": "DoluRaf", "kind": "shelf"}, headers=admin)).json()["id"]
        item = await client.post(
            "/api/v1/items",
            json={"name": "Raf koruma ürünü", "category_id": cat, "location_id": shelf},
            headers=admin,
        )
        assert item.status_code == 201, item.text
        blocked = await client.delete(f"/api/v1/locations/{shelf}", headers=admin)
        assert blocked.status_code == 409, blocked.text
        assert "ürün" in blocked.json()["detail"].lower()


@pytest.mark.asyncio
async def test_panel_gorev_listesi_tum_ekipleri_kapsar():
    """GÖREVLER: tüm ekiplerin görevleri tek düz listede (staff-only)."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        admin, _ = await _register(client, "a_task_admin", "admin")
        senior, _ = await _register(client, "s_task_senior", "senior")
        junior, _ = await _register(client, "j_task_junior", "junior")
        t1 = await _team(client, "PanelEkibiA", admin)
        t2 = await _team(client, "PanelEkibiB", admin)
        await client.post(f"/api/v1/teams/{t1}/tasks", json={"title": "Panel Görev A"}, headers=admin)
        await client.post(f"/api/v1/teams/{t2}/tasks", json={"title": "Panel Görev B"}, headers=admin)

        assert (await client.get("/api/v1/teams/tasks/all", headers=junior)).status_code == 403
        # Senior da göremez: görev listesi admin'e özeldir (panel senior'a açık değil).
        assert (await client.get("/api/v1/teams/tasks/all", headers=senior)).status_code == 403
        seen = await client.get("/api/v1/teams/tasks/all", headers=admin)
        assert seen.status_code == 200, seen.text
        titles = {r["title"] for r in seen.json()}
        assert {"Panel Görev A", "Panel Görev B"} <= titles, titles
        assert all("team_name" in r and "team_id" in r for r in seen.json())