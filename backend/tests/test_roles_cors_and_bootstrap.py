"""CORS, junior/senior roller ve kalici (bootstrap) admin testleri.

Bu testler makinede internet/bulut veritabani gerektirmez; SQLite uzerinde
calisir. CORS testleri, Render uzerindeki CORS_ORIGINS env var'i eksik olsa
bile Cloudflare Workers/Pages origin'lerinin kabul edildigini dogrular.
"""

import pytest
from fastapi import HTTPException
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.api.deps import require_staff
from app.core.bootstrap import ensure_bootstrap_admin
from app.core.config import get_settings
from app.db.session import engine
from app.main import app
from app.models.user import User, UserRole

CLOUDFLARE_ORIGIN = "https://klup-frontend.keremberkboy2.workers.dev"


def _client() -> AsyncClient:
    return AsyncClient(transport=ASGITransport(app=app), base_url="http://test")


async def _login(client: AsyncClient, username: str, password: str = "StrongPass123") -> dict:
    response = await client.post(
        "/api/v1/auth/login", data={"username": username, "password": password}
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


async def _register_and_activate(client: AsyncClient, username: str, role: str) -> dict:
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
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role = :r, active = true WHERE id = :uid"),
            {"r": role, "uid": user_id},
        )
    return await _login(client, username)


@pytest.mark.asyncio
async def test_cors_preflight_allows_cloudflare_workers_origin():
    async with _client() as client:
        response = await client.options(
            "/api/v1/items",
            headers={
                "Origin": CLOUDFLARE_ORIGIN,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "authorization,content-type",
            },
        )
    assert response.status_code == 200, response.text
    assert response.headers["access-control-allow-origin"] == CLOUDFLARE_ORIGIN
    assert "POST" in response.headers["access-control-allow-methods"]


@pytest.mark.asyncio
async def test_cors_actual_request_has_allow_origin_header():
    """Preflight olmayan basit istekte de ACAO header'i donmeli (asil CORS hatasi buydu)."""
    async with _client() as client:
        response = await client.get("/health", headers={"Origin": CLOUDFLARE_ORIGIN})
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == CLOUDFLARE_ORIGIN


@pytest.mark.asyncio
async def test_cors_allows_both_sites():
    """Ana site ve stok sitesi ayni API'yi kullanir; ikisinin adresi de taninmali."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        for origin in ("https://czal-software.onrender.com", "https://czal-stok.onrender.com"):
            response = await client.get("/health", headers={"Origin": origin})
            assert response.headers.get("access-control-allow-origin") == origin
        # Benzer gorunen baska bir adres kabul edilmemeli.
        response = await client.get("/health", headers={"Origin": "https://czal-stok.onrender.com.kotu.example"})
        assert "access-control-allow-origin" not in response.headers


@pytest.mark.asyncio
async def test_cors_rejects_unknown_origin():
    async with _client() as client:
        response = await client.options(
            "/api/v1/items",
            headers={
                "Origin": "https://kotu-site.example.com",
                "Access-Control-Request-Method": "GET",
            },
        )
    assert response.status_code == 400
    assert "access-control-allow-origin" not in response.headers


@pytest.mark.asyncio
async def test_cors_preserves_headers_on_server_error():
    """Unhandled 500 yanitlarinda da CORS header'lari korunmali.

    Render'da beklenmeyen bir hata olustugunda tarayici yaniltici bir 'CORS
    hatasi' degil gercek 500 detayini okuyabilmeli (bkz.
    app.main.unhandled_exception_handler).
    """
    from starlette.requests import Request
    from app.main import unhandled_exception_handler

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    request = Request(
        {
            "type": "http",
            "method": "GET",
            "path": "/_test-crash",
            "headers": [
                (b"origin", CLOUDFLARE_ORIGIN.encode()),
                (b"host", b"test"),
            ],
        },
        receive=receive,
    )
    response = await unhandled_exception_handler(request, RuntimeError("beklenen test hatasi"))

    assert response.status_code == 500
    assert response.headers.get("access-control-allow-origin") == CLOUDFLARE_ORIGIN
    assert response.headers.get("access-control-allow-credentials") == "true"
    assert response.headers.get("vary") == "Origin"
    assert "sunucu hatas" in response.body.decode("utf-8")


@pytest.mark.asyncio
async def test_unhandled_handler_maps_operational_error_to_503():
    """DB baglanti hatasi 503 + anlasilir mesaj donmeli (Render teshisi icin)."""
    from sqlalchemy.exc import OperationalError
    from starlette.requests import Request
    from app.main import unhandled_exception_handler

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    request = Request(
        {
            "type": "http",
            "method": "GET",
            "path": "/_test-crash",
            "headers": [
                (b"origin", CLOUDFLARE_ORIGIN.encode()),
                (b"host", b"test"),
            ],
        },
        receive=receive,
    )
    exc = OperationalError(
        "SELECT 1", {}, Exception("connection to server failed: timeout expired")
    )
    response = await unhandled_exception_handler(request, exc)

    assert response.status_code == 503
    assert response.headers.get("access-control-allow-origin") == CLOUDFLARE_ORIGIN
    assert "Veritaban" in response.body.decode("utf-8")


@pytest.mark.asyncio
async def test_cors_server_error_rejects_unknown_origin():
    """Bilinmeyen origin icin 500 yanitinda CORS header'i bulunmamali."""
    from starlette.requests import Request
    from app.main import unhandled_exception_handler

    async def receive():
        return {"type": "http.request", "body": b"", "more_body": False}

    request = Request(
        {
            "type": "http",
            "method": "GET",
            "path": "/_test-crash",
            "headers": [
                (b"origin", b"https://kotu-site.example.com"),
                (b"host", b"test"),
            ],
        },
        receive=receive,
    )
    response = await unhandled_exception_handler(request, RuntimeError("beklenen test hatasi"))

    assert response.status_code == 500
    assert "access-control-allow-origin" not in response.headers


@pytest.mark.asyncio
async def test_bootstrap_admin_skipped_without_password(monkeypatch):
    """E-posta veya sifre verilmemisse hesap olusturulmamali (kisisel veri koda gomulmesin)."""
    from app.core import config as config_module

    monkeypatch.setenv("BOOTSTRAP_ADMIN_EMAIL", "")
    monkeypatch.setenv("BOOTSTRAP_ADMIN_PASSWORD", "")
    config_module.get_settings.cache_clear()
    try:
        assert await ensure_bootstrap_admin() is None
    finally:
        config_module.get_settings.cache_clear()


@pytest.mark.asyncio
async def test_bootstrap_admin_is_created_and_can_login(bootstrap_test_password, monkeypatch):
    from app.core import config as config_module

    monkeypatch.setenv("BOOTSTRAP_ADMIN_EMAIL", "admintest@example.com")
    config_module.get_settings.cache_clear()
    try:
        created = await ensure_bootstrap_admin()
        assert created is not None
        assert created.email == "admintest@example.com"
        username = created.username
    finally:
        config_module.get_settings.cache_clear()
    assert created.role == UserRole.ADMIN
    assert created.active is True

    async with _client() as client:
        headers = await _login(
            client, username, bootstrap_test_password
        )
        me = await client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200, me.text
    assert me.json()["role"] == "admin"
    assert me.json()["email"] == "admintest@example.com"

    # Ikinci cagri ayni hesabi kullanmali (idempotent)
    monkeypatch.setenv("BOOTSTRAP_ADMIN_EMAIL", "admintest@example.com")
    config_module.get_settings.cache_clear()
    try:
        again = await ensure_bootstrap_admin()
    finally:
        config_module.get_settings.cache_clear()
    assert again is not None and again.id == created.id


@pytest.mark.asyncio
async def test_bootstrap_admin_login_is_case_insensitive(bootstrap_test_password, monkeypatch):
    """Kullanici adiyla kucuk harfle de giris yapilabilmeli."""
    from app.core import config as config_module

    monkeypatch.setenv("BOOTSTRAP_ADMIN_EMAIL", "admintest2@example.com")
    config_module.get_settings.cache_clear()
    try:
        created = await ensure_bootstrap_admin()
        username = created.username if created else "Admin"
    finally:
        config_module.get_settings.cache_clear()
    async with _client() as client:
        headers = await _login(
            client,
            username.lower(),
            bootstrap_test_password,
        )
        me = await client.get("/api/v1/auth/me", headers=headers)
    assert me.json()["role"] == "admin"


@pytest.mark.asyncio
async def test_password_strength_endpoint_rejects_common_passwords():
    async with _client() as client:
        weak = await client.get("/api/v1/auth/password-strength", params={"password": "password"})
        assert weak.status_code == 200
        assert weak.json()["score"] == 0

        strong = await client.get(
            "/api/v1/auth/password-strength", params={"password": "Gizli-Kulup-2026!"}
        )
        assert strong.json()["score"] >= 3


@pytest.mark.asyncio
async def test_register_rejects_weak_password():
    async with _client() as client:
        response = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "zayifsifreli",
                "email": "zayifsifreli@example.com",
                "password": "password",
            },
        )
    assert response.status_code == 400
    assert "zayıf" in response.json()["detail"]


@pytest.mark.asyncio
async def test_staff_can_create_user_with_explicit_role(bootstrap_test_password, monkeypatch):
    from app.core import config as config_module

    monkeypatch.setenv("BOOTSTRAP_ADMIN_EMAIL", "admintest3@example.com")
    config_module.get_settings.cache_clear()
    try:
        created_admin = await ensure_bootstrap_admin()
        admin_username = created_admin.username if created_admin else "Admin"
    finally:
        config_module.get_settings.cache_clear()

    async with _client() as client:
        admin_headers = await _login(
            client, admin_username, bootstrap_test_password
        )
        created = await client.post(
            "/api/v1/auth/users",
            json={
                "username": "yenisorunlu",
                "email": "yenisorunlu@example.com",
                "password": "StrongPass123",
                "role": "senior",
                "full_name": "Yeni Sorumlu",
            },
            headers=admin_headers,
        )
        assert created.status_code == 201, created.text
        assert created.json()["role"] == "senior"
        assert created.json()["active"] is True

        # Panelden acilan hesap onay beklemeden giris yapabilmeli
        headers = await _login(client, "yenisorunlu")
        assert "Authorization" in headers


@pytest.mark.asyncio
async def test_junior_cannot_create_users_or_write_items():
    async with _client() as client:
        junior_headers = await _register_and_activate(client, "sadikjunior", "junior")

        forbidden_create = await client.post(
            "/api/v1/auth/users",
            json={
                "username": "olmamali",
                "email": "olmamali@example.com",
                "password": "StrongPass123",
                "role": "admin",
            },
            headers=junior_headers,
        )
        assert forbidden_create.status_code == 403

        forbidden_item = await client.post(
            "/api/v1/items", json={"name": "Yetkisiz urun"}, headers=junior_headers
        )
        assert forbidden_item.status_code == 403


def test_staff_dependency_accepts_admin_and_senior():
    for role in (UserRole.ADMIN, UserRole.SENIOR):
        allowed = require_staff(
            current_user=User(username="t", email="t@example.com", role=role)
        )
        assert allowed.role == role

    with pytest.raises(HTTPException):
        require_staff(
            current_user=User(username="j", email="j@example.com", role=UserRole.JUNIOR)
        )
