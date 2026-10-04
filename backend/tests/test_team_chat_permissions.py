"""Ekip üyeliği, sohbet sabitleme ve mesaj düzenleme/silme yetkileri.

Bu dosya, "hangi rol ne yapabilir?" sorusunu TEK yerde sabitler. Daha
once ekip üyeliği dolaylı hesaplanıyordu (kim sohbete yazdıysa üyeydi);
böylece "yalnızca o ekipteki kişiler görsün" kuralı test edilebilir
hale geldi.

Kapsanan roller: admin / senior / junior.
"""
from datetime import datetime, timedelta, timezone

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.api.v1.chat import week_start
from app.db.session import engine
from app.main import app


async def _register(client: AsyncClient, username: str, role: str):
    """Kayıt ol (pasif) -> DB'den rol+aktif ata -> giriş yap."""
    r = await client.post(
        "/api/v1/auth/register",
        json={
            "username": username,
            "email": f"{username}@example.com",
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
    login = await client.post(
        "/api/v1/auth/login",
        data={"username": username, "password": "StrongPass123"},
    )
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}, user_id


@pytest.mark.asyncio
async def test_ekip_uyeligi_yonetimi_ve_yetkiler():
    """Üye ekleme/çıkarma, listeleme ve mesaj erişimi kuralları."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin, admin_id = await _register(client, "t_admin", "admin")
        senior, senior_id = await _register(client, "t_senior", "senior")
        junior, junior_id = await _register(client, "t_junior", "junior")
        team = await _team(client, "Test Ekip", admin)

        # 1) Junior ekip üyesi EKLEYEMEZ.
        r = await client.post(
            f"/api/v1/teams/{team}/members",
            json={"user_id": junior_id}, headers=junior,
        )
        assert r.status_code == 403, r.text

        # 2) Senior ekleyebilir.
        r = await client.post(
            f"/api/v1/teams/{team}/members",
            json={"user_id": junior_id}, headers=senior,
        )
        assert r.status_code == 201, r.text
        assert r.json()["user_id"] == junior_id

        # 3) Aynı kişi ikinci kez eklenemez.
        r = await client.post(
            f"/api/v1/teams/{team}/members",
            json={"user_id": junior_id}, headers=admin,
        )
        assert r.status_code == 400, r.text

        # 4) Üye, üye listesini görebilir.
        r = await client.get(f"/api/v1/teams/{team}/members", headers=junior)
        assert r.status_code == 200, r.text
        assert any(m["user_id"] == junior_id for m in r.json())

        # 5) Ekipte OLMAYAN biri üye listesini göremez (403).
        _, yabancı_id = await _register(client, "t_disarida", "junior")
        giris = await client.post(
            "/api/v1/auth/login",
            data={"username": "t_disarida", "password": "StrongPass123"},
        )
        outsider = {"Authorization": f"Bearer {giris.json()['access_token']}"}
        r = await client.get(f"/api/v1/teams/{team}/members", headers=outsider)
        assert r.status_code == 403, r.text

        # 6) Ekip dışındaki kişi ekip sohbetine erişemez / yazamaz.
        r = await client.get(
            "/api/v1/chat/messages", params={"team_id": team}, headers=outsider
        )
        assert r.status_code == 403, r.text
        r = await client.post(
            "/api/v1/chat/messages",
            json={"content": "sızmaya çalışıyorum", "team_id": team},
            headers=outsider,
        )
        assert r.status_code == 403, r.text

        # 7) Üye yazabilir ve kendi mesajını görebilir.
        r = await client.post(
            "/api/v1/chat/messages",
            json={"content": "ekip içi mesaj", "team_id": team},
            headers=junior,
        )
        assert r.status_code == 201, r.text
        mesaj_id = r.json()["id"]
        r = await client.get(
            "/api/v1/chat/messages", params={"team_id": team}, headers=junior
        )
        assert r.status_code == 200
        assert any(m["id"] == mesaj_id for m in r.json())

        # 8) Kulüp geneli sohbet herkese açık (ekip üyeliği gerekmez).
        r = await client.post(
            "/api/v1/chat/messages",
            json={"content": "genel sohbet", "team_id": None},
            headers=outsider,
        )
        assert r.status_code == 201, r.text

        # 9) Admin üyeyi çıkarabilir; çıkarılan kişi erişimini kaybeder.
        r = await client.delete(
            f"/api/v1/teams/{team}/members/{junior_id}", headers=admin
        )
        assert r.status_code == 204, r.text
        r = await client.get(
            "/api/v1/chat/messages", params={"team_id": team}, headers=junior
        )
        assert r.status_code == 403, r.text
async def _team(client, name: str, header: dict) -> int:
    """Ekip oluşturur (yetki gerekir; auth başlığı şart)."""
    r = await client.post("/api/v1/teams", json={"name": name}, headers=header)
    assert r.status_code == 201, r.text
    return r.json()["id"]
@pytest.mark.asyncio
async def test_mesaj_sabit_duzenle_sil_yetkileri():
    """Sabitleme tarihi, düzenleme ve silme kuralları (3 rol)."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin, _ = await _register(client, "p_admin", "admin")
        senior, _ = await _register(client, "p_senior", "senior")
        junior, _ = await _register(client, "p_junior", "junior")
        await _register(client, "p_other", "junior")
        giris = await client.post(
            "/api/v1/auth/login",
            data={"username": "p_other", "password": "StrongPass123"},
        )
        other = {"Authorization": f"Bearer {giris.json()['access_token']}"}

        m1 = (await client.post(
            "/api/v1/chat/messages",
            json={"content": "sabitlenecek duyuru", "team_id": None},
            headers=junior,
        )).json()
        m2 = (await client.post(
            "/api/v1/chat/messages",
            json={"content": "normal mesaj", "team_id": None},
            headers=other,
        )).json()

        # 1) Yazan kişi sabitleyebilir (30 gün).
        r = await client.post(
            f"/api/v1/chat/messages/{m1['id']}/pin",
            json={"days": 30}, headers=junior,
        )
        assert r.status_code == 200, r.text
        assert r.json()["pinned"] is True

        # 2) Başkasının mesajını sabitleyemez.
        r = await client.post(
            f"/api/v1/chat/messages/{m1['id']}/pin",
            json={"days": 30}, headers=other,
        )
        assert r.status_code == 403, r.text

        # 3) Staff her mesajı sabitleyebilir (2 hafta).
        r = await client.post(
            f"/api/v1/chat/messages/{m2['id']}/pin",
            json={"days": 14}, headers=senior,
        )
        assert r.status_code == 200, r.text

        # 4) Elle tarih verilebilir; geçmiş tarih reddedilir.
        gelecek = (datetime.now(timezone.utc) + timedelta(days=60)).isoformat()
        r = await client.post(
            f"/api/v1/chat/messages/{m2['id']}/pin",
            json={"pinned_until": gelecek}, headers=admin,
        )
        assert r.status_code == 200, r.text

        gecmis = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
        r = await client.post(
            f"/api/v1/chat/messages/{m1['id']}/pin",
            json={"pinned_until": gecmis}, headers=admin,
        )
        assert r.status_code == 400, r.text

        # 5) Sabitleme kaldırılabilir.
        r = await client.post(
            f"/api/v1/chat/messages/{m1['id']}/pin", json={}, headers=junior
        )
        assert r.status_code == 200, r.text
        assert r.json()["pinned"] is False

        # 6) Düzenleme: yazan kişi ve staff; başkası değil.
        r = await client.patch(
            f"/api/v1/chat/messages/{m1['id']}",
            json={"content": "düzeltilmiş duyuru"}, headers=junior,
        )
        assert r.status_code == 200, r.text
        assert r.json()["content"] == "düzeltilmiş duyuru"
        assert r.json()["edited"] is True

        r = await client.patch(
            f"/api/v1/chat/messages/{m1['id']}",
            json={"content": "ele geçirme"}, headers=other,
        )
        assert r.status_code == 403, r.text

        # 7) Silme: yazan kişi ve staff; başkası değil.
        assert (await client.delete(
            f"/api/v1/chat/messages/{m2['id']}", headers=other
        )).status_code == 204
        assert (await client.delete(
            f"/api/v1/chat/messages/{m1['id']}", headers=junior
        )).status_code == 204


@pytest.mark.asyncio
async def test_sabitli_mesaj_haftalik_temizlikten_korunur():
    """EN ÖNEMLİ KURAL: sabitli mesaj haftalık silinmeden kurtulur.

    Regresyon riski: temizlik filtresi yeniden yazılırken sabit koşulu
    düşerse bir hafta sonra tüm duyurular sessizce kaybolur.
    """
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin, _ = await _register(client, "s_admin", "admin")
        junior, _ = await _register(client, "s_junior", "junior")

        sabit = (await client.post(
            "/api/v1/chat/messages",
            json={"content": "kalıcı duyuru", "team_id": None}, headers=junior,
        )).json()
        normal = (await client.post(
            "/api/v1/chat/messages",
            json={"content": "geçici mesaj", "team_id": None}, headers=junior,
        )).json()

        await client.post(
            f"/api/v1/chat/messages/{sabit['id']}/pin",
            json={"days": 60}, headers=admin,
        )

        # İki mesajı da geçen haftaya tarihle.
        gecen_pazartesi = week_start(datetime.now(timezone.utc)) - timedelta(days=7)
        async with engine.begin() as conn:
            await conn.execute(
                text(
                    "UPDATE chat_messages SET created_at = :t "
                    "WHERE id IN (:a, :b)"
                ),
                {"t": gecen_pazartesi, "a": sabit["id"], "b": normal["id"]},
            )

        # Sohbet okuması tetikler (her istekte temizlik çalışır).
        r = await client.get("/api/v1/chat/messages", headers=admin)
        assert r.status_code == 200, r.text
        ids = [m["id"] for m in r.json()]
        assert sabit["id"] in ids, "SABİTLİ MESAJ SİLİNMEMELİ"
        assert normal["id"] not in ids, "normal mesaj silinmeliydi"

        # Süresi dolmuş sabit artık normal mesaj gibi temizlenir.
        async with engine.begin() as conn:
            await conn.execute(
                text("UPDATE chat_messages SET pinned_until = :t WHERE id = :i"),
                {
                    "t": datetime.now(timezone.utc) - timedelta(days=1),
                    "i": sabit["id"],
                },
            )
        r = await client.get("/api/v1/chat/messages", headers=admin)
        assert sabit["id"] not in [m["id"] for m in r.json()], (
            "süresi dolmuş sabit temizlenmeli"
        )


@pytest.mark.asyncio
async def test_toplu_temizlik_sabitleri_korumaz():
    """Admin toplu temizlik yapsa bile sabitler kalır."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        admin, _ = await _register(client, "b_admin", "admin")
        junior, _ = await _register(client, "b_junior", "junior")

        sabit = (await client.post(
            "/api/v1/chat/messages",
            json={"content": "korunacak duyuru", "team_id": None}, headers=junior,
        )).json()
        normal = (await client.post(
            "/api/v1/chat/messages",
            json={"content": "silinecek mesaj", "team_id": None}, headers=junior,
        )).json()
        await client.post(
            f"/api/v1/chat/messages/{sabit['id']}/pin",
            json={"days": 90}, headers=admin,
        )

        r = await client.delete("/api/v1/chat/messages", headers=admin)
        assert r.status_code == 204, r.text

        r = await client.get("/api/v1/chat/messages", headers=admin)
        ids = [m["id"] for m in r.json()]
        assert sabit["id"] in ids, "sabitli mesaj toplu temizlikte de korunmalı"
        assert normal["id"] not in ids
