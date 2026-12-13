"""Yetki sertlestirme: rol yukseltme engeli, disa aktarma yetkisi, urun miktar butunlugu."""
import time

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
    """Test kullanicisi: register (pasif) -> DB'den rol+aktif ata -> login."""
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
    return await _login(client, username), user_id


@pytest.mark.asyncio
async def test_senior_cannot_escalate_or_touch_admin():
    """Senior rol atayamaz, sifre degistiremez, admin hesabina dokunamaz."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        senior, _ = await register(client, "hardsenior", "senior")
        junior, junior_id = await register(client, "hardjunior", "junior")

        # 1) Senior bir junior'a admin rolü veremez.
        role_change = await client.put(
            f"/api/v1/auth/users/{junior_id}",
            json={"role": "admin"},
            headers=senior,
        )
        assert role_change.status_code == 403, role_change.text

        # 2) Senior baska bir kullanicinin sifresini degistiremez.
        pw = await client.put(
            f"/api/v1/auth/users/{junior_id}",
            json={"password": "HackedPass123"},
            headers=senior,
        )
        assert pw.status_code == 403, pw.text
        # Eski sifre hala calisiyor olmali.
        await _login(client, "hardjunior")

        # 3) Senior bir admin hesabini guncelleyemez / pasifleştiremez.
        _, admin_id = await register(client, "hardadmin", "admin")
        admin_edit = await client.put(
            f"/api/v1/auth/users/{admin_id}",
            json={"full_name": "Ele gecirilen Admin"},
            headers=senior,
        )
        assert admin_edit.status_code == 403, admin_edit.text

        admin_disable = await client.delete(
            f"/api/v1/auth/users/{admin_id}", headers=senior
        )
        assert admin_disable.status_code == 403, admin_disable.text

        # 4) Admin yine de rol degistirebilir (pozitif kontrol).
        admin_headers = await _login(client, "hardadmin")
        promote = await client.put(
            f"/api/v1/auth/users/{junior_id}",
            json={"role": "senior"},
            headers=admin_headers,
        )
        assert promote.status_code == 200, promote.text
        assert promote.json()["role"] == "senior"

        # 5) Rol degisikligi denetim kaydina dusmeli.
        logs = await client.get("/api/v1/audit-logs", headers=admin_headers)
        assert logs.status_code == 200
        assert any(
            row.get("action") == "user.role_changed" and row.get("entity_id") == junior_id
            for row in logs.json()
        ), "Rol degisikligi audit-log'a yazilmali"


@pytest.mark.asyncio
async def test_member_export_requires_staff_and_protects_csv():
    """Uye listesi CSV'si junior'a kapali; formul enjeksiyonu engellenir."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        junior, _ = await register(client, "expjunior", "junior")
        senior, _ = await register(client, "expsenior", "senior")

        # Junior tum uyelerin e-postasini indiremez.
        denied = await client.get("/api/v1/exports/members.csv", headers=junior)
        assert denied.status_code == 403

        # Envanter indirmesi junior'a acik kalmali (rol disi degil).
        inv = await client.get("/api/v1/exports/inventory.csv", headers=junior)
        assert inv.status_code == 200

        # Admin, formil enjeksiyonu deneyen bir uye olusturur.
        admin, _ = await register(client, "expadmin", "admin")
        created = await client.post(
            "/api/v1/auth/users",
            json={
                "username": "formulauser",
                "email": "formula@example.com",
                "password": "StrongPass123",
                "full_name": "=1+1",
            },
            headers=admin,
        )
        assert created.status_code == 201, created.text

        exported = await client.get("/api/v1/exports/members.csv", headers=senior)
        assert exported.status_code == 200
        assert "formulauser" in exported.text

        # Envanter CSV'inde ad alanindaki formul engellenmeli.
        item = await client.post(
            "/api/v1/items",
            json={"name": "=2+2"},
            headers=senior,
        )
        assert item.status_code == 201, item.text
        inv_csv = await client.get("/api/v1/exports/inventory.csv", headers=senior)
        assert inv_csv.status_code == 200
        body = inv_csv.text
        assert "'=2+2" in body, "Excel formul enjeksiyonu onlenmeli"
        assert ",=2+2" not in body and "\n=2+2" not in body


@pytest.mark.asyncio
async def test_member_directory_is_open_but_leaks_nothing():
    """Uye dizini herkese acik; e-posta/telefon/kullanici adi sizmaz."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        junior, junior_id = await register(client, "dirjunior", "junior")
        await register(client, "dirsenior", "senior")

        # Onay bekleyen (pasif) kullanici dizinde gorunmemeli.
        anon = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "dirpending",
                "email": "dirpending@example.com",
                "password": "StrongPass123",
            },
        )
        assert anon.status_code == 201

        response = await client.get("/api/v1/auth/directory", headers=junior)
        assert response.status_code == 200, response.text
        names = [row["full_name"] for row in response.json()]
        assert junior_id in [row["id"] for row in response.json()]
        assert "dirpending" not in names
        # Sizinti yok: ne anahtar ne de deger icinde e-posta/telefon gecer.
        raw = response.text
        assert "dirsenior@example.com" not in raw
        assert "email" not in raw and "phone" not in raw and "username" not in raw


@pytest.mark.asyncio
async def test_assignment_due_date_and_partial_return():
    """Zimmette iade tarihi saklanir; kismi iade kalan adedi birakir."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        senior, _ = await register(client, "dueitemsenior", "senior")
        _, member_id = await register(client, "duemember", "junior")

        item = await client.post(
            "/api/v1/items", json={"name": "Projeksiyon", "quantity": 4}, headers=senior
        )
        assert item.status_code == 201, item.text
        item_id = item.json()["id"]

        assignment = await client.post(
            f"/api/v1/assignments/items/{item_id}",
            json={"user_id": member_id, "quantity": 3, "due_date": "2026-05-01"},
            headers=senior,
        )
        assert assignment.status_code == 201, assignment.text
        assert assignment.json()["due_date"] == "2026-05-01"
        assignment_id = assignment.json()["id"]

        # Kismi iade: 1 adet doner, kayit acik kalir.
        partial = await client.post(
            f"/api/v1/assignments/{assignment_id}/return",
            json={"quantity": 1},
            headers=senior,
        )
        assert partial.status_code == 200, partial.text
        assert partial.json()["returned_quantity"] == 1
        assert partial.json()["returned_at"] is None

        # Kalan 2 adet doner, kayit kapanir.
        rest = await client.post(
            f"/api/v1/assignments/{assignment_id}/return",
            json={"quantity": 2},
            headers=senior,
        )
        assert rest.status_code == 200, rest.text
        assert rest.json()["returned_at"] is not None

        # Tam iade (miktar gondermeden) calismaya devam eder.
        again = await client.post(
            f"/api/v1/assignments/items/{item_id}",
            json={"user_id": member_id, "quantity": 1},
            headers=senior,
        )
        assert again.status_code == 201, again.text
        full = await client.post(
            f"/api/v1/assignments/{again.json()['id']}/return",
            json={},
            headers=senior,
        )
        assert full.status_code == 200, full.text
        assert full.json()["returned_at"] is not None


@pytest.mark.asyncio
async def test_item_quantity_only_changes_via_movements():
    """PUT /items quantity'yi dogrudan yazamaz; stok yalnizca hareketle oynar."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        senior, _ = await register(client, "qtysenior", "senior")

        created = await client.post(
            "/api/v1/items",
            json={"name": "HDMI Kablo", "quantity": 5},
            headers=senior,
        )
        assert created.status_code == 201, created.text
        item_id = created.json()["id"]
        assert created.json()["quantity"] == 5

        # quantity PUT ile gonderilirse yok sayilir (999'a cikmamali).
        updated = await client.put(
            f"/api/v1/items/{item_id}",
            json={"quantity": 999, "min_quantity": 1},
            headers=senior,
        )
        assert updated.status_code == 200, updated.text
        assert updated.json()["quantity"] == 5
        assert updated.json()["min_quantity"] == 1

        # Stok disi cikis ile azalir ve hareket kaydi duser.
        out = await client.post(
            "/api/v1/stock-movements",
            json={"item_id": item_id, "movement_type": "stock_out", "quantity": 2,
                  "reason": "Kulup kullanimi"},
            headers=senior,
        )
        assert out.status_code in (200, 201), out.text
        listed = await client.get(f"/api/v1/items/{item_id}", headers=senior)
        assert listed.json()["quantity"] == 3


@pytest.mark.asyncio
async def test_role_permission_matrix():
    """Üç rolün yetki tablosu tek yerde doğrulanır.

    "Admin ve senior ekip kuramıyor" şikâyeti üzerine eklendi: asıl mesele
    yetki değil, erişilebilirlikti. Buradaki tablo, senior'ın staff
    işlemlerinin HEPSİNE açık olduğunu ve junior'ın hiçbirine açık
    olmadığını sabitler. Yazma yetkisi = 201/403, okuma = 200/403.
    """
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin = await register(client, "mat_admin", "admin")
        senior = await register(client, "mat_senior", "senior")
        junior = await register(client, "mat_junior", "junior")
        # register() bu dosyada (headers, user_id) tuple'ı döndürür.
        h = {"junior": junior[0], "senior": senior[0], "admin": admin[0]}

        # Bu test kendi kayıtlarını üretir; DB testler arası sıfırlanmadığı için
        # önceki koşuların bıraktığı satırları temizle. Aksi halde "zaten var"
        # 400'ü çakışma yaratıyordu.
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM teams WHERE name LIKE 'Matris %'"))
            await conn.execute(text("DELETE FROM categories WHERE name LIKE 'Matris %'"))

        # Üç rol AYNI kaydı denediği için gövde rol başına değişmeli.
        def uniq(ad: str, rol: str) -> str:
            return f"Matris {ad} ({rol})"

        # Yazma işlemlerinin gövdesi role göre üretilir: üç rol aynı kaydı
        # denediği için tek bir sabit gövde "zaten var" 400'ü üretirdi.
        yazma = {
            "ekip kur": lambda r: {"name": uniq("Ekip", r)},
            "kategori ekle": lambda r: {"name": uniq("Kat", r)},
            "ürün ekle": lambda r: {"name": uniq("Ürün", r)},
        }

        # (ad, metot, yol, junior, senior, admin)
        matris = [
            ("ekip kur", "POST", "/api/v1/teams", 403, 201, 201),
            ("kategori ekle", "POST", "/api/v1/categories", 403, 201, 201),
            ("ürün ekle", "POST", "/api/v1/items", 403, 201, 201),
            ("sohbet yaz", "POST", "/api/v1/chat/messages", 201, 201, 201),
            ("audit görüntüle", "GET", "/api/v1/audit-logs", 403, 200, 200),
            ("kullanıcıları gör", "GET", "/api/v1/auth/users", 403, 200, 200),
            ("bekleyen başvurular", "GET", "/api/v1/auth/users/pending", 403, 200, 200),
        ]

        for ad, metot, yol, jun, sen, adm in matris:
            beklenen = {"junior": jun, "senior": sen, "admin": adm}
            for rol, kod in beklenen.items():
                govde = yazma[ad](rol) if ad in yazma else (
                    {"content": "merhaba"} if metot == "POST" else None
                )
                r = await client.request(metot, yol, json=govde, headers=h[rol])
                assert r.status_code == kod, (
                    f"{ad} [{rol}]: beklenen {kod}, gelen {r.status_code} — {r.text[:120]}"
                )


@pytest.mark.asyncio
async def test_avatar_url_rejects_javascript_scheme():
    """avatar_url yalnizca http/https kabul eder; javascript: gibi XSS protokollere 422 doner."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        junior, _ = await register(client, "avatarjunior", "junior")
        bad_update = await client.put(
            "/api/v1/auth/me",
            json={"avatar_url": "javascript:alert(1)"},
            headers=junior,
        )
        assert bad_update.status_code == 422, bad_update.text

        bad_reg = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "avatarbadreg",
                "email": "avatarbadreg@example.com",
                "password": "StrongPass123",
                "avatar_url": "data:text/html,<script>alert(1)</script>",
            },
        )
        assert bad_reg.status_code == 422, bad_reg.text


@pytest.mark.asyncio
async def test_manage_endpoints_and_item_assignments_enforce_permissions():
    """/manage uclari junior'a 403 doner; /items/{id}/assignments junior'a yalnizca kendi zimmetini gosterir."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        senior, _ = await register(client, "idorsenior", "senior")
        junior1, j1_id = await register(client, "idorjunior1", "junior")
        junior2, j2_id = await register(client, "idorjunior2", "junior")

        # 1) Junior /manage uclarina erisemez
        assert (await client.get("/api/v1/announcements/manage", headers=junior1)).status_code == 403
        assert (await client.get("/api/v1/achievements/manage", headers=junior1)).status_code == 403
        assert (await client.get("/api/v1/code-archive/manage", headers=junior1)).status_code == 403
        assert (await client.get("/api/v1/code-archive/manage", headers=senior)).status_code == 200

        # 2) /items/{id}/assignments IDOR engeli
        item = await client.post(
            "/api/v1/items",
            json={"name": "Osiloskop", "quantity": 5},
            headers=senior,
        )
        assert item.status_code == 201, item.text
        item_id = item.json()["id"]

        a1 = await client.post(
            f"/api/v1/assignments/items/{item_id}",
            json={"user_id": j1_id, "quantity": 1},
            headers=senior,
        )
        assert a1.status_code == 201
        a2 = await client.post(
            f"/api/v1/assignments/items/{item_id}",
            json={"user_id": j2_id, "quantity": 1},
            headers=senior,
        )
        assert a2.status_code == 201

        j1_hist = await client.get(f"/api/v1/items/{item_id}/assignments", headers=junior1)
        assert j1_hist.status_code == 200
        assert all(row["user_id"] == j1_id for row in j1_hist.json())
        assert len(j1_hist.json()) == 1

        senior_hist = await client.get(f"/api/v1/items/{item_id}/assignments", headers=senior)
        assert senior_hist.status_code == 200
        assert {row["user_id"] for row in senior_hist.json()} >= {j1_id, j2_id}
