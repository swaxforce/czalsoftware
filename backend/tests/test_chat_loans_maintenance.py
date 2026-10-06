"""Yeni modüller: kısa ömürlü sohbet, ödünç talebi, bakım geçmişi, istatistik."""
from datetime import datetime, timedelta, timezone

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.main import app
from app.db.session import engine
from app.api.v1.chat import next_week_start, week_start


async def _login(client: AsyncClient, username: str) -> dict:
    r = await client.post(
        "/api/v1/auth/login",
        data={"username": username, "password": "StrongPass123"},
    )
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


async def register(client: AsyncClient, username: str, role: str):
    """Test kullanıcısı: register (pasif) -> DB'den rol+aktif ata -> login."""
    r = await client.post(
        "/api/v1/auth/register",
        json={
            "username": username, "email": f"{username}@example.com",
            "password": "StrongPass123",
        },
    )
    assert r.status_code == 201, r.text
    user_id = r.json()["id"]
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role = :r, active = true WHERE id = :uid"),
            {"r": role, "uid": user_id},
        )
    return await _login(client, username), user_id


@pytest.mark.asyncio
async def test_chat_messages_and_weekly_reset():
    """Sohbet çalışır, ekip sohbeti yalnız üyelerine açık, her pazartesi temizlenir."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin, _ = await register(client, "chatadmin", "admin")
        junior, junior_id = await register(client, "chatjunior", "junior")
        outsider, _ = await register(client, "chatoutsider", "junior")

        # Kulüp geneli sohbet: herkes yazabilir.
        sent = await client.post(
            "/api/v1/chat/messages", json={"content": "Bugün toplantı 18:00"}, headers=junior
        )
        assert sent.status_code == 201, sent.text
        assert sent.json()["scope"] == "club"
        assert sent.json()["user_name"] == "chatjunior"

        club = await client.get("/api/v1/chat/messages", headers=outsider)
        assert club.status_code == 200
        assert any(m["content"] == "Bugün toplantı 18:00" for m in club.json())

        rooms = await client.get("/api/v1/chat/rooms", headers=junior)
        assert rooms.status_code == 200
        assert any(r["team_id"] is None and r["message_count"] >= 1 for r in rooms.json())

        # Ekip sohbeti: yalnız ekip ÜYESİ + staff.
        # ÖNCEKİ DAVRANIŞ: üyelik "görev atanmış olmak"tan türetiliyordu.
        # Artık üyelik `team_members` tablosunda açıkça tutulur; görev
        # atamak tek başına sohbet erişimi vermez.
        team = await client.post(
            "/api/v1/teams", json={"name": "Sohbet Ekibi"}, headers=admin
        )
        team_id = team.json()["id"]
        task = await client.post(
            f"/api/v1/teams/{team_id}/tasks",
            json={"title": "Sohbet yetkisi", "assignee_id": junior_id},
            headers=admin,
        )
        assert task.status_code == 201, task.text

        # Görev atanmış olmak TEK BAŞINA üyelik saymaz: sohbet yazamaz.
        denied_task_only = await client.post(
            "/api/v1/chat/messages",
            json={"content": "görevim var ama üye değilim", "team_id": team_id},
            headers=junior,
        )
        assert denied_task_only.status_code == 403, denied_task_only.text

        # Ekipte olmayan da yazamaz.
        denied = await client.post(
            "/api/v1/chat/messages",
            json={"content": "ben dışarıdan", "team_id": team_id},
            headers=outsider,
        )
        assert denied.status_code == 403

        # Admin junior'ı EKİP ÜYESİ yapar; bundan sonra yazabilir.
        add = await client.post(
            f"/api/v1/teams/{team_id}/members",
            json={"user_id": junior_id}, headers=admin,
        )
        assert add.status_code == 201, add.text

        allowed = await client.post(
            "/api/v1/chat/messages",
            json={"content": "ekip içi mesaj", "team_id": team_id},
            headers=junior,
        )
        assert allowed.status_code == 201, allowed.text
        assert allowed.json()["scope"] == "team"

        team_msgs = await client.get(
            f"/api/v1/chat/messages?team_id={team_id}", headers=admin
        )
        assert [m["content"] for m in team_msgs.json()] == ["ekip içi mesaj"]

        # Mesaj bu haftaya aitse (geçen pazartesinden sonra) KALIR.
        this_week_msg = await client.post(
            "/api/v1/chat/messages", json={"content": "bu haftanın mesajı"}, headers=junior
        )
        assert this_week_msg.status_code == 201
        kept = await client.get("/api/v1/chat/messages", headers=junior)
        assert any(m["content"] == "bu haftanın mesajı" for m in kept.json())

        # Geçen pazartesinden eski mesaj otomatik temizlenir (haftalık pencere).
        async with engine.begin() as conn:
            await conn.execute(
                text("UPDATE chat_messages SET created_at = :old"),
                {"old": week_start(datetime.now(timezone.utc)) - timedelta(seconds=1)},
            )
        after = await client.get("/api/v1/chat/messages", headers=junior)
        assert after.status_code == 200
        assert after.json() == []

        # Geri sayım hedefi sıradaki pazartesi (tüm mesajlar aynı anda ölür).
        fresh = await client.post(
            "/api/v1/chat/messages", json={"content": "yeni mesaj"}, headers=junior
        )
        assert fresh.status_code == 201
        expires_in = fresh.json()["expires_in"]
        assert 0 < expires_in <= 7 * 86400
        # Hedef, sıradaki pazartesi 00:00'a denk gelmeli (birkaç saniyelik
        # istek/gecikme toleransi ile: sayaç saniyeye yuvarlanır).
        now = datetime.now(timezone.utc)
        target = now + timedelta(seconds=expires_in)
        assert abs((target - next_week_start(now)).total_seconds()) <= 5, (
            f"sayaç hedefi sıradaki pazartesinden uzakta: {target}"
        )

        # Admin temizleme yetkisi var; junior'da yok.
        assert (await client.delete("/api/v1/chat/messages", headers=junior)).status_code == 403
        assert (await client.delete("/api/v1/chat/messages", headers=admin)).status_code == 204


@pytest.mark.asyncio
async def test_loan_request_flow():
    """Üye talep eder → staff onaylar (stok düşer, zimmet oluşur) veya reddeder."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        senior, _ = await register(client, "loansenior", "senior")
        junior, _ = await register(client, "loanjunior", "junior")

        item = await client.post(
            "/api/v1/items", json={"name": "Drone", "quantity": 2}, headers=senior
        )
        item_id = item.json()["id"]

        # Junior yalnız kendi talebini görür, başkasınınkini göremez.
        other, _ = await register(client, "loanother", "junior")
        other_first = await client.post(
            "/api/v1/loans", json={"item_id": item_id, "quantity": 1}, headers=other
        )
        assert other_first.status_code == 201, other_first.text
        mine = await client.get("/api/v1/loans", headers=junior)
        assert mine.status_code == 200
        assert mine.json() == []
        # Başkasının bekleyen talebini iptal et ki yenisi açılabilsin.
        assert (await client.post(
            f"/api/v1/loans/{other_first.json()['id']}/cancel", headers=other
        )).status_code == 200

        # Aynı ürün için ikinci bekleyen talep açılamaz.
        first = await client.post(
            "/api/v1/loans",
            json={"item_id": item_id, "quantity": 1, "reason": "Tatbikat çekimi"},
            headers=junior,
        )
        assert first.status_code == 201, first.text
        loan_id = first.json()["id"]
        assert first.json()["status"] == "pending"
        duplicate = await client.post(
            "/api/v1/loans", json={"item_id": item_id, "quantity": 1}, headers=junior
        )
        assert duplicate.status_code == 400

        # Junior onaylayamaz.
        assert (await client.post(
            f"/api/v1/loans/{loan_id}/approve", json={}, headers=junior
        )).status_code == 403

        # Senior onaylar: stok 2 → 1, zimmet oluşur.
        approved = await client.post(
            f"/api/v1/loans/{loan_id}/approve",
            json={"note": "Kulüp içi kullanım"}, headers=senior,
        )
        assert approved.status_code == 200, approved.text
        assert approved.json()["status"] == "approved"
        assert approved.json()["assignment_id"] is not None
        assert (await client.get(
            f"/api/v1/items/{item_id}", headers=senior
        )).json()["quantity"] == 1

        # Aynı talep ikinci kez onaylanamaz.
        assert (await client.post(
            f"/api/v1/loans/{loan_id}/approve", json={}, headers=senior
        )).status_code == 400

        # Reddedilen talep stoktan etkilemez.
        second = await client.post(
            "/api/v1/loans", json={"item_id": item_id, "quantity": 1}, headers=other
        )
        rejected = await client.post(
            f"/api/v1/loans/{second.json()['id']}/reject",
            json={"note": "Stok yetmiyor"}, headers=senior,
        )
        assert rejected.status_code == 200
        assert rejected.json()["status"] == "rejected"
        assert (await client.get(
            f"/api/v1/items/{item_id}", headers=senior
        )).json()["quantity"] == 1

        # Sahibi kendi talebini iptal edebilir.
        third = await client.post(
            "/api/v1/loans", json={"item_id": item_id, "quantity": 1}, headers=other
        )
        cancelled = await client.post(
            f"/api/v1/loans/{third.json()['id']}/cancel", headers=other
        )
        assert cancelled.status_code == 200
        assert cancelled.json()["status"] == "cancelled"
        assert (await client.post(
            f"/api/v1/loans/{third.json()['id']}/cancel", headers=other
        )).status_code == 400



@pytest.mark.asyncio
async def test_maintenance_flow_and_stats():
    """Arıza kaydı ürünü bakıma alır, çözümde geri açar; istatistikler döner."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        senior, _ = await register(client, "maintsenior", "senior")
        junior, _ = await register(client, "maintjunior", "junior")
        # Kategori oluşturma admin'e ait (require_admin).
        admin, _ = await register(client, "maintadmin", "admin")

        category = await client.post(
            "/api/v1/categories", json={"name": "Bilgisayar"}, headers=admin
        )
        assert category.status_code == 201, category.text
        item = await client.post(
            "/api/v1/items",
            json={"name": "Masaüstü PC", "quantity": 3, "category_id": category.json()["id"]},
            headers=senior,
        )
        item_id = item.json()["id"]

        # Arıza kaydı yalnız staff açabilir.
        assert (await client.post(
            "/api/v1/maintenance",
            json={"item_id": item_id, "description": "Ekran kartı arızalı"},
            headers=junior,
        )).status_code == 403

        log = await client.post(
            "/api/v1/maintenance",
            json={
                "item_id": item_id, "kind": "repair",
                "description": "Ekran kartı arızalı", "cost": 450,
                "resolved": False, "due_date": "2026-06-01",
            },
            headers=senior,
        )
        assert log.status_code == 201, log.text
        log_id = log.json()["id"]
        assert log.json()["resolved"] is False
        assert log.json()["next_service_at"] is not None

        # Ürün artık bakımda: zimmetlenemez.
        assert (await client.get(
            f"/api/v1/items/{item_id}", headers=senior
        )).json()["status"] == "maintenance"
        _, member_id = await register(client, "maintmember", "junior")
        assert (await client.post(
            f"/api/v1/assignments/items/{item_id}",
            json={"user_id": member_id, "quantity": 1}, headers=senior,
        )).status_code == 400

        # Bakım geçmişi herkese açık.
        history = await client.get(f"/api/v1/maintenance?item_id={item_id}", headers=junior)
        assert history.status_code == 200
        assert len(history.json()) == 1

        # Hatırlatıcısı 30 gün içinde olanlar listelenir.
        soon = await client.get("/api/v1/maintenance?due_soon=true", headers=junior)
        assert any(row["id"] == log_id for row in soon.json())

        resolved = await client.post(
            f"/api/v1/maintenance/{log_id}/resolve", headers=senior
        )
        assert resolved.status_code == 200
        assert resolved.json()["resolved"] is True
        assert (await client.get(
            f"/api/v1/items/{item_id}", headers=senior
        )).json()["status"] == "available"
        assert (await client.post(
            f"/api/v1/maintenance/{log_id}/resolve", headers=senior
        )).status_code == 400

        # İstatistik uç noktası.
        stats = await client.get("/api/v1/stats/overview", headers=junior)
        assert stats.status_code == 200, stats.text
        body = stats.json()
        assert body["totals"]["items"] >= 1
        assert any(c["name"] == "Bilgisayar" for c in body["by_category"])
        assert "monthly_movements" in body and "most_assigned" in body


@pytest.mark.asyncio
async def test_pin_sınırsız_9999_kabul_edilir_ve_korunur():
    """Arayüzün "Sınırsız" seçeneği (`pinned_until`=9999) çalışır ve kalıcıdır.

    Sözleşme: frontend `PIN_PRESETS` içindeki "Sınırsız", `days` yerine
    `pinned_until: 9999-12-31T23:59:59Z` gönderir (backend `days` için 365
    gün sınırı koyar). Uç bu tarihi kabul etmeli, mesaj `pinned=True`
    görünmeli ve haftalık süpürme onu silmemelidir.
    """
    from app.api.v1.chat import _purge_expired
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
    from app.core.config import get_settings

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin, _ = await register(client, "sizpin_admin", "admin")

        sent = await client.post(
            "/api/v1/chat/messages",
            json={"content": "duyuru: kalıcı sabit"},
            headers=admin,
        )
        assert sent.status_code == 201, sent.text
        mid = sent.json()["id"]

        # Sınırsız sabitleme (arayüzün gönderdiği gövde).
        pin = await client.post(
            f"/api/v1/chat/messages/{mid}/pin",
            json={"pinned_until": "9999-12-31T23:59:59Z"},
            headers=admin,
        )
        assert pin.status_code == 200, pin.text
        assert pin.json()["pinned"] is True

        # Süpürme çalışsın: sabit mesaj hayatta kalmalı.
        engine2 = create_async_engine(get_settings().DATABASE_URL)
        Session = async_sessionmaker(engine2, expire_on_commit=False)
        async with Session() as db:
            await _purge_expired(db)
            await db.commit()
        await engine2.dispose()

        thread = await client.get("/api/v1/chat/messages", headers=admin)
        assert any(m["id"] == mid for m in thread.json()), (
            "Sınırsız sabitlenmiş mesaj haftalık süpürmede silinmemeli"
        )
        satir = next(m for m in thread.json() if m["id"] == mid)
        assert satir["pinned"] is True

