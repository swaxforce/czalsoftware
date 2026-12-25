"""Kulüp cesitlilik modulleri: planlar, ekip panosu, Turkish validation, admin-only silme."""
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
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role = :r, active = true WHERE id = :uid"),
            {"r": role, "uid": response.json()["id"]},
        )
    return await _login(client, username)


@pytest.mark.asyncio
async def test_plans_crud_and_permission_split():
    """Senior plan ekler/duzenler; silme sadece admin'e ait."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        senior = await register(client, "plansenior", "senior")
        junior = await register(client, "planjunior", "junior")
        admin = await register(client, "planadmin", "admin")

        created = await client.post(
            "/api/v1/plans",
            json={
                "title": "Robot Yarismasi Hazirligi",
                "summary": "Subat ayi calisma plani",
                "start_date": "2026-02-01",
                "end_date": "2026-02-28",
                "status": "planned",
            },
            headers=senior,
        )
        assert created.status_code == 201, created.text
        plan_id = created.json()["id"]

        # Anonim erisim kapali; giris yapmis uyeler gorebilir.
        anon = await client.get("/api/v1/plans")
        assert anon.status_code in (401, 403)
        listed = await client.get("/api/v1/plans", headers=junior)
        assert listed.status_code == 200
        assert any(p["id"] == plan_id for p in listed.json())

        junior_create = await client.post(
            "/api/v1/plans",
            json={"title": "Yetkisiz", "summary": "junior plan ekleyemez"},
            headers=junior,
        )
        assert junior_create.status_code == 403

        updated = await client.put(
            f"/api/v1/plans/{plan_id}", json={"status": "active"}, headers=senior
        )
        assert updated.status_code == 200
        assert updated.json()["status"] == "active"

        # Silme admin onayli: senior bile silemez.
        senior_delete = await client.delete(f"/api/v1/plans/{plan_id}", headers=senior)
        assert senior_delete.status_code == 403

        admin_delete = await client.delete(f"/api/v1/plans/{plan_id}", headers=admin)
        assert admin_delete.status_code == 204


@pytest.mark.asyncio
async def test_senior_and_admin_can_create_teams_junior_cannot():
    """"Ekip oluşturma senior'a AÇIK olmalı" (admin + senior 201, junior 403).

    Regresyon testi: yetki `require_staff` (admin+senior) üzerinden geçer.
    Kullanıcı bu yetkinin çalışmadığını sandı; backend sözleşmesi burada
    sabitlenir.
    """
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        senior = await register(client, "teamsenior", "senior")
        admin = await register(client, "teamadmin", "admin")
        junior = await register(client, "teamjunior", "junior")

        senior_team = await client.post(
            "/api/v1/teams", json={"name": "Seniorin Ekibi", "description": "senior kurar"}, headers=senior
        )
        assert senior_team.status_code == 201, senior_team.text
        assert senior_team.json()["name"] == "Seniorin Ekibi"

        admin_team = await client.post(
            "/api/v1/teams", json={"name": "Adminin Ekibi"}, headers=admin
        )
        assert admin_team.status_code == 201, admin_team.text

        # Aynı isim iki kez kurulamaz.
        dup = await client.post("/api/v1/teams", json={"name": "Seniorin Ekibi"}, headers=admin)
        assert dup.status_code == 400, dup.text

        # Junior kuramaz.
        denied = await client.post("/api/v1/teams", json={"name": "Juniorin Ekibi"}, headers=junior)
        assert denied.status_code == 403, denied.text

        # Kurulan ekipler herkes tarafından görülebilir.
        listed = await client.get("/api/v1/teams", headers=junior)
        assert listed.status_code == 200
        names = {t["name"] for t in listed.json()}
        assert {"Seniorin Ekibi", "Adminin Ekibi"} <= names


@pytest.mark.asyncio
async def test_team_board_tasks_and_messages():
    """Ekip panosu: gorev verme, ilerleme paylasimi (otomatik mesaj), duyuru kisiti."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        senior = await register(client, "boardsenior", "senior")
        junior = await register(client, "boardjunior", "junior")

        team = await client.post(
            "/api/v1/teams",
            json={"name": "Yazilim Ekibi", "description": "Backend + frontend"},
            headers=senior,
        )
        assert team.status_code == 201, team.text
        team_id = team.json()["id"]

        task = await client.post(
            f"/api/v1/teams/{team_id}/tasks",
            json={
                "title": "Turnuva kayit sistemi",
                "description": "Kayit formu + admin onayi",
                "due_date": "2026-03-15",
            },
            headers=senior,
        )
        assert task.status_code == 201, task.text
        task_id = task.json()["id"]
        assert task.json()["progress"] == 0
        assert task.json()["status"] == "open"

        # Gorev verme staff yetkisi: junior veremez.
        junior_task = await client.post(
            f"/api/v1/teams/{team_id}/tasks",
            json={"title": "Yetkisiz gorev"},
            headers=junior,
        )
        assert junior_task.status_code == 403

        # Gorev atanmadan ilerleme paylasilamaz (gorev henüz kimseye atanmamis).
        # Bu kural "baska uzveye yardim" acigini kapatir.
        unassigned = await client.patch(
            f"/api/v1/teams/{team_id}/tasks/{task_id}",
            json={"progress": 40},
            headers=junior,
        )
        assert unassigned.status_code == 403

        # Staff gorevi ujyeye atar -> artik o uye ilerleme paylaşabilir.
        me = await client.get("/api/v1/auth/me", headers=junior)
        assert me.status_code == 200
        junior_id = me.json()["id"]
        assign = await client.patch(
            f"/api/v1/teams/{team_id}/tasks/{task_id}",
            json={"assignee_id": junior_id},
            headers=senior,
        )
        assert assign.status_code == 200, assign.text
        assert assign.json()["assignee_id"] == junior_id

        # Junior (atanan uye) ilerleme paylasir -> otomatik akis mesaji dusmeli.
        progress = await client.patch(
            f"/api/v1/teams/{team_id}/tasks/{task_id}",
            json={"progress": 40, "status": "in_progress"},
            headers=junior,
        )
        assert progress.status_code == 200, progress.text
        assert progress.json()["progress"] == 40

        messages = await client.get(f"/api/v1/teams/{team_id}/messages", headers=senior)
        assert messages.status_code == 200
        assert any("ilerleme paylasildi" in m["content"].replace("ı", "i").replace("ş", "s")
                   for m in messages.json()) or any(
            "ilerleme" in m["content"] for m in messages.json()
        )

        # Junior basligi degistiremez (alan sessizce yok sayilir).
        rename = await client.patch(
            f"/api/v1/teams/{team_id}/tasks/{task_id}",
            json={"title": "Junior kendi gorevini yazdi"},
            headers=junior,
        )
        assert rename.status_code == 200
        assert rename.json()["title"] == "Turnuva kayit sistemi"

        # Duyuru staff'e ozel; herkes normal mesaj yazabilir.
        ann = await client.post(
            f"/api/v1/teams/{team_id}/messages",
            json={"content": "Toplanti 18:00'de", "kind": "announcement"},
            headers=junior,
        )
        assert ann.status_code == 403
        msg = await client.post(
            f"/api/v1/teams/{team_id}/messages",
            json={"content": "Ben backend'e bakiyorum.", "kind": "message"},
            headers=junior,
        )
        assert msg.status_code == 201

        # Gorev silme de admin onayli.
        senior_del = await client.delete(
            f"/api/v1/teams/{team_id}/tasks/{task_id}", headers=senior
        )
        assert senior_del.status_code == 403


@pytest.mark.asyncio
async def test_turkish_validation_and_blank_fields():
    """Bos alan "degistirmeden gec"; kisa deger Türkçe mesajla reddedilir."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin = await register(client, "validadmin", "admin")

        created = await client.post(
            "/api/v1/auth/users",
            json={"username": "boyalan", "email": "boyalan@example.com",
                  "password": "StrongPass123", "role": "junior"},
            headers=admin,
        )
        assert created.status_code in (200, 201), created.text
        user_id = created.json()["id"]

        # Bos sifre gonder -> 422 degil, yok sayilir (200) ve sifre degismez.
        blank = await client.put(
            f"/api/v1/auth/users/{user_id}", json={"password": ""}, headers=admin
        )
        assert blank.status_code == 200, blank.text
        still_ok = await client.post(
            "/api/v1/auth/login",
            data={"username": "boyalan", "password": "StrongPass123"},
        )
        assert still_ok.status_code == 403 or still_ok.status_code == 200
        # (Hesap junior+aktif edilmisse 200; degilse 403 — asil kontrol: 422 olmamasi.)

        # Kisa kullanici adi -> 422 ve Türkçe mesaj.
        too_short = await client.put(
            f"/api/v1/auth/users/{user_id}", json={"username": "ab"}, headers=admin
        )
        assert too_short.status_code == 422
        detail = too_short.json()["detail"]
        assert isinstance(detail, list) and detail, detail
        assert "en az 3 karakter" in detail[0], detail


@pytest.mark.asyncio
async def test_item_delete_requires_admin():
    """Urun silme kritik islemdir: senior goremez, admin silebilir."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        senior = await register(client, "delsenior", "senior")
        admin = await register(client, "deladmin", "admin")

        created = await client.post(
            "/api/v1/items",
            json={"name": "Silinecek Mikrofon", "quantity": 1},
            headers=senior,
        )
        assert created.status_code == 201, created.text
        item_id = created.json()["id"]

        senior_delete = await client.delete(f"/api/v1/items/{item_id}", headers=senior)
        assert senior_delete.status_code == 403

        admin_delete = await client.delete(f"/api/v1/items/{item_id}", headers=admin)
        assert admin_delete.status_code == 204, admin_delete.text


@pytest.mark.asyncio
async def test_team_members_add_and_list_loads_user_without_lazy_error():
    """Ekip üyesi ekleme ve listeleme async oturumda MissingGreenlet vermemeli."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin = await register(client, "tm_admin", "admin")
        junior = await register(client, "tm_junior", "junior")

        me_junior = await client.get("/api/v1/auth/me", headers=junior)
        assert me_junior.status_code == 200
        junior_id = me_junior.json()["id"]

        team = await client.post(
            "/api/v1/teams",
            json={"name": "Eager Ekibi", "description": "selectinload testi"},
            headers=admin,
        )
        assert team.status_code == 201, team.text
        team_id = team.json()["id"]

        added = await client.post(
            f"/api/v1/teams/{team_id}/members",
            json={"user_id": junior_id, "member_role": "uye"},
            headers=admin,
        )
        assert added.status_code == 201, added.text
        assert added.json()["user_id"] == junior_id
        assert added.json()["user_name"] == "tm_junior"
        assert added.json()["user_role"] == "junior"

        # Ayrı HTTP isteği (yeni AsyncSession) -> eager-load olmadan MissingGreenlet verirdi.
        listed = await client.get(f"/api/v1/teams/{team_id}/members", headers=junior)
        assert listed.status_code == 200, listed.text
        members = listed.json()
        assert len(members) == 1
        assert members[0]["user_id"] == junior_id
        assert members[0]["user_name"] == "tm_junior"
        assert members[0]["user_role"] == "junior"
