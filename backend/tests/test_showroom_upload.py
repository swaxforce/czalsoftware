"""Kulüp 3B model YÜKLEME testleri (vitrin).

Kullanıcı talebi: "3B model yüklenebilir hale getirebilir miyiz, bizim
robotların 3B modellerini yükleyip kontrol edelim."

Render'da kalıcı disk olmadığı için model baytları veritabanında
saklanmalı; burada bunun gerçekten çalıştığını doğruluyoruz.
"""
import io

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.db.session import engine
from app.main import app

# Geçerli bir GLB başlığı: "glTF" imzası + sürüm + uzunluk.
GLA_VECIL = b"glTF" + (2).to_bytes(4, "little") + (0).to_bytes(4, "little")

_sayac = iter(range(1, 10_000))


def _ad() -> str:
    """Her teste benzersiz kullanici adi (username UNIQUE; cakisma olmasin)."""
    return f"sm_{next(_sayac)}"


async def _kayit(client: AsyncClient, username: str, role: str = "admin") -> dict:
    """Kayıt ol (pasif) -> DB'den rol+aktif ata -> giriş yap.

    Test ortamı kuralı: kayıt endpoint'i kullanıcıyı `active=false` ve
    `junior` rolüyle açıyor; yönetim uçları için rolü elle atamak gerekiyor
    (diğer test dosyalarıyla aynı desen).
    """
    r = await client.post("/api/v1/auth/register", json={
        "username": username, "email": f"{username}@example.com",
        "password": "StrongPass123",
    })
    assert r.status_code == 201, r.text
    user_id = r.json()["id"]
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role = :r, active = true WHERE id = :uid"),
            {"r": role, "uid": user_id},
        )
    login = await client.post(
        "/api/v1/auth/login", data={"username": username, "password": "StrongPass123"}
    )
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


@pytest.mark.asyncio
async def test_admin_glb_model_yukleyip_servis_edebilir():
    """GLB yüklenir, listelenir ve BYTE BAZINDA aynı şekilde servis edilir."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        h = await _kayit(c, _ad())
        r = await c.post(
            "/api/v1/showroom/uploaded",
            files={"dosya": ("robot.glb", io.BytesIO(GLA_VECIL), "model/gltf-binary")},
            data={"ad": "2026 Robotu", "aciklama": "şasi revizyon 3"},
            headers=h,
        )
        assert r.status_code == 201, r.text
        model_id = r.json()["id"]
        assert r.json()["name"] == "2026 Robotu"

        # Listede görünüyor.
        liste = await c.get("/api/v1/showroom/uploaded", headers=h)
        assert any(m["id"] == model_id for m in liste.json())

        # Servis edilen bayt, yüklenen baytla birebir aynı.
        indir = await c.get(f"/api/v1/showroom/models/{model_id}", headers=h)
        assert indir.status_code == 200, indir.text
        assert indir.content == GLA_VECIL
        assert indir.headers["content-type"] == "model/gltf-binary"


@pytest.mark.asyncio
async def test_yukleme_uzanti_ve_imza_kontrolu_yapar():
    """Geçersiz dosyalar reddedilir: yanlış uzantı ve bozuk GLB imzası."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        h = await _kayit(c, _ad())
        # Yanlış uzantı.
        r1 = await c.post(
            "/api/v1/showroom/uploaded",
            files={"dosya": ("病毒.exe", io.BytesIO(b"MZ"), "application/octet-stream")},
            data={"ad": "kotu"}, headers=h,
        )
        assert r1.status_code == 422, r1.text
        # Doğru uzantı, YANLIŞ içerik (glTF imzası yok).
        r2 = await c.post(
            "/api/v1/showroom/uploaded",
            files={"dosya": ("sahte.glb", io.BytesIO(b"bu bir glb degil"), "model/gltf-binary")},
            data={"ad": "sahte"}, headers=h,
        )
        assert r2.status_code == 422, r2.text
        assert "GLB" in r2.json()["detail"]


@pytest.mark.asyncio
async def test_yukleme_yalnizca_admin_ve_bos_ad_kontrolu():
    """Anonim yükleme reddedilir; boş ad 422 verir."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        r = await c.post(
            "/api/v1/showroom/uploaded",
            files={"dosya": ("r.glb", io.BytesIO(GLA_VECIL), "model/gltf-binary")},
            data={"ad": "anonim"},
        )
        assert r.status_code in (401, 403), r.text

        h = await _kayit(c, _ad())
        bos = await c.post(
            "/api/v1/showroom/uploaded",
            files={"dosya": ("r.glb", io.BytesIO(GLA_VECIL), "model/gltf-binary")},
            data={"ad": "   "}, headers=h,
        )
        assert bos.status_code == 422, bos.text


@pytest.mark.asyncio
async def test_model_silme_ve_yoksa_404():
    """Admin yüklenen modeli silebilir; olmayan model 404 döner."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        h = await _kayit(c, _ad())
        r = await c.post(
            "/api/v1/showroom/uploaded",
            files={"dosya": ("sil.glb", io.BytesIO(GLA_VECIL), "model/gltf-binary")},
            data={"ad": "Silinecek"}, headers=h,
        )
        mid = r.json()["id"]
        assert (await c.delete(f"/api/v1/showroom/uploaded/{mid}", headers=h)).status_code == 204
        assert (await c.get(f"/api/v1/showroom/models/{mid}", headers=h)).status_code == 404
        assert (await c.delete("/api/v1/showroom/uploaded/999999", headers=h)).status_code == 404
