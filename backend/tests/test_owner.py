"""Kurucu (owner) admin koruması testleri.

Kural özeti:
- Bootstrap admini kurucu olarak işaretlenir (`is_owner=true`).
- Tüm adminler aynı yetkilere sahiptir; ancak hiçbir yönetici kurucuyu
  düşüremez, pasifleştiremez veya profilini değiştiremez.
- Kurucu kendi rolünü/aktifliğini de düşüremez (kazara kilitleme olmasın).
"""

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


def _client() -> AsyncClient:
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


async def _login(client: AsyncClient, username: str, password: str = "StrongPass123") -> dict:
    response = await client.post(
        "/api/v1/auth/login", data={"username": username, "password": password}
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


async def _create_owner(client: AsyncClient, bootstrap_test_password, monkeypatch):
    """Bootstrap (kurucu) admini oluştur; hesabı ve oturum başlığını döndür."""
    from app.core import config as config_module
    from app.core.bootstrap import ensure_bootstrap_admin

    monkeypatch.setenv("BOOTSTRAP_ADMIN_EMAIL", "kurucu@example.com")
    config_module.get_settings.cache_clear()
    try:
        owner = await ensure_bootstrap_admin()
    finally:
        config_module.get_settings.cache_clear()
    assert owner is not None
    return owner, await _login(client, owner.username, bootstrap_test_password)


async def _create_admin(client: AsyncClient, headers: dict, username: str = "ikinciadmin"):
    """Kurucu, panelden ikinci bir admin açar (eşit yetki, owner değil)."""
    response = await client.post(
        "/api/v1/auth/users",
        json={
            "username": username,
            "email": f"{username}@example.com",
            "password": "StrongPass123",
            "role": "admin",
        },
        headers=headers,
    )
    assert response.status_code == 201, response.text
    return response.json(), await _login(client, username)


@pytest.mark.asyncio
async def test_bootstrap_admin_is_marked_as_owner(bootstrap_test_password, monkeypatch):
    async with _client() as client:
        owner, headers = await _create_owner(client, bootstrap_test_password, monkeypatch)
        me = await client.get("/api/v1/auth/me", headers=headers)

    assert me.status_code == 200, me.text
    assert me.json()["is_owner"] is True
    assert owner.role.value == "admin"
    assert owner.active is True


@pytest.mark.asyncio
async def test_panel_admin_is_not_owner(bootstrap_test_password, monkeypatch):
    async with _client() as client:
        _, owner_headers = await _create_owner(client, bootstrap_test_password, monkeypatch)
        second, _ = await _create_admin(client, owner_headers)

    assert second["role"] == "admin"
    assert second["is_owner"] is False


@pytest.mark.asyncio
async def test_other_admin_cannot_demote_deactivate_or_edit_owner(
    bootstrap_test_password, monkeypatch
):
    async with _client() as client:
        owner, owner_headers = await _create_owner(client, bootstrap_test_password, monkeypatch)
        _, other_headers = await _create_admin(client, owner_headers)

        demote = await client.put(
            f"/api/v1/auth/users/{owner.id}", json={"role": "junior"}, headers=other_headers
        )
        assert demote.status_code == 403, demote.text
        assert "Kurucu" in demote.json()["detail"]

        deactivate = await client.delete(f"/api/v1/auth/users/{owner.id}", headers=other_headers)
        assert deactivate.status_code == 403, deactivate.text

        rename = await client.put(
            f"/api/v1/auth/users/{owner.id}",
            json={"full_name": "Ele Geçirildi"},
            headers=other_headers,
        )
        assert rename.status_code == 403, rename.text

        # Kurucu hâlâ aktif admin ve profili değişmemiş olmalı.
        still = await client.get("/api/v1/auth/me", headers=owner_headers)
        assert still.status_code == 200, still.text
        assert still.json()["role"] == "admin"
        assert still.json()["active"] is True
        assert still.json()["full_name"] != "Ele Geçirildi"


@pytest.mark.asyncio
async def test_owner_cannot_demote_itself_but_can_update_profile(
    bootstrap_test_password, monkeypatch
):
    async with _client() as client:
        owner, owner_headers = await _create_owner(client, bootstrap_test_password, monkeypatch)

        self_demote = await client.put(
            f"/api/v1/auth/users/{owner.id}", json={"role": "senior"}, headers=owner_headers
        )
        assert self_demote.status_code == 403, self_demote.text

        self_off = await client.put(
            f"/api/v1/auth/users/{owner.id}", json={"active": False}, headers=owner_headers
        )
        assert self_off.status_code == 403, self_off.text

        profile = await client.put(
            f"/api/v1/auth/users/{owner.id}",
            json={"full_name": "Kurucu Kisi"},
            headers=owner_headers,
        )
        assert profile.status_code == 200, profile.text
        assert profile.json()["full_name"] == "Kurucu Kisi"
        assert profile.json()["is_owner"] is True


@pytest.mark.asyncio
async def test_admins_keep_equal_powers_over_regular_members(
    bootstrap_test_password, monkeypatch
):
    """Kurucu koruması, diğer adminlerin normal üyeler üzerindeki yetkisini kısmaz."""
    async with _client() as client:
        _, owner_headers = await _create_owner(client, bootstrap_test_password, monkeypatch)
        _, other_headers = await _create_admin(client, owner_headers)

        junior = await client.post(
            "/api/v1/auth/users",
            json={
                "username": "duzuye",
                "email": "duzuye@example.com",
                "password": "StrongPass123",
                "role": "junior",
            },
            headers=other_headers,
        )
        assert junior.status_code == 201, junior.text

        promoted = await client.put(
            f"/api/v1/auth/users/{junior.json()['id']}",
            json={"role": "senior"},
            headers=other_headers,
        )
        assert promoted.status_code == 200, promoted.text
        assert promoted.json()["role"] == "senior"

        # Rol değişikliği denetim kaydına düşmeli (yetki kaybı yok).
        audit = await client.get("/api/v1/audit-logs", headers=other_headers)
        assert audit.status_code == 200, audit.text