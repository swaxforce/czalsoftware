"""EKİP SİLME ve ekip mesajları — şema/model uyumsuzluğu regresyonu.

Kullanıcı geri bildirimi: "EKİP Sİlerken hala hata var" ve konsolda
    GET /api/v1/teams/2/messages -> 500
görüldü.

KÖK NEDEN: `k7l8m9n0o1p2` migration'ı `pinned_until` / `edited_at`
kolonlarını YALNIZCA `chat_messages` tablosuna eklemişti. Oysa
`TeamMessage` modeli aynı kolonları kullanıyor. Sonuç: ekip mesajları
okunurken "column does not exist" (500) ve ekip silme akışı da aynı modeli
yüklediği için patlıyordu.

Bu dosya iki şeyi sabitler:
  1) Eksik kolon migration'ı mevcut ve doğru tabloyu hedefliyor.
  2) Ekip silme, bağlı görev/mesaj/üyelik kayıtları varken de çalışıyor.
"""
import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.db.session import engine
from app.main import app


async def _kayit(client: AsyncClient, username: str, role: str = "admin"):
    r = await client.post("/api/v1/auth/register", json={
        "username": username, "email": f"{username}@example.com",
        "password": "StrongPass123",
    })
    assert r.status_code == 201, r.text
    uid = r.json()["id"]
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role = :r, active = true WHERE id = :uid"),
            {"r": role, "uid": uid},
        )
    login = await client.post("/api/v1/auth/login", data={
        "username": username, "password": "StrongPass123",
    })
    return {"Authorization": f"Bearer {login.json()['access_token']}"}, uid


def test_pinned_kolonlari_team_messages_icin_de_migration_da_var():
    """`pinned_until`/`edited_at` yalnız chat_messages'a değil, TEAM_MESSAGES'a
    da eklenmiş olmalı (yoksa ekip sohbeti 500 verir)."""
    config = Config("alembic.ini")
    revisions = list(ScriptDirectory.from_config(config).walk_revisions())

    fix = next(r for r in revisions if r.revision == "n2o3p4q5r6s7")
    assert "team_messages" in fix.doc
    assert "pinned_until" in fix.doc

    # Yeni head bu migration OLMALIydı; özel sohbet (private_messages)
    # eklendikten sonra head ilerledi: sabitleme migration'ı hâlâ zincirde
    # ve `alembic upgrade head` ona kadar geçiyor.
    head = revisions[0]
    assert head.revision == "p4q5r6s7t8u9"  # email_verification_tokens + users.email_verified
    assert len(revisions) == 24
    # n2o3p4q5r6s7 hâlâ head'e giden zincirin parçası:
    assert any(r.revision == "n2o3p4q5r6s7" for r in revisions)


@pytest.mark.asyncio
async def test_ekip_silme_bagli_kayitlarla_calisir():
    """Bağlı görev/mesaj/üyelik varken ekip silinir (204) ve kayıt gider."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        h, _ = await _kayit(c, "ekip_s_admin")
        _, uyeli = await _kayit(c, "ekip_s_uye", "junior")

        t = await c.post("/api/v1/teams", json={
            "name": "Silinecek Ekip", "description": "x",
        }, headers=h)
        assert t.status_code == 201, t.text
        tid = t.json()["id"]

        # Ekip panosunda her tür kayıt oluştur (pinned kolonları sorgulayan yollar).
        await c.post(f"/api/v1/teams/{tid}/members", json={"user_id": uyeli}, headers=h)
        await c.post(f"/api/v1/teams/{tid}/tasks", json={"title": "Görev"}, headers=h)
        msg = await c.post(f"/api/v1/teams/{tid}/messages", json={
            "content": "ekip mesajı",
        }, headers=h)
        assert msg.status_code == 201, msg.text
        mid = msg.json()["id"]
        # Sabitleme ucu da AYNI kolonu kullanıyor. Adres team_id İÇERMEZ:
        # uçlar `/messages/{id}/pin` şeklinde tanımlı (bkz. club.py).
        pin = await c.post(
            f"/api/v1/teams/messages/{mid}/pin", json={"days": 7}, headers=h
        )
        assert pin.status_code == 200, pin.text
        # Sabitlenen mesaj ekip sohbetinde görünmeye devam etmeli.
        assert pin.json()["pinned"] is True, (
            "pinned_until yazılmamış — kolon eksik olabilir"
        )

        # Mesajlar okunabiliyor mu (500 olmamalı)?
        lst = await c.get(f"/api/v1/teams/{tid}/messages", headers=h)
        assert lst.status_code == 200, lst.text

        # Ekip silinmeli.
        d = await c.delete(f"/api/v1/teams/{tid}", headers=h)
        assert d.status_code == 204, d.text
        assert (await c.get(f"/api/v1/teams/{tid}", headers=h)).status_code == 404

        # Bağlı satırlar da gitmiş olmalı.
        async with engine.connect() as conn:
            for tablo, kolon, deger in (
                ("team_members", "team_id", tid),
                ("team_tasks", "team_id", tid),
                ("team_messages", "team_id", tid),
            ):
                n = (await conn.execute(
                    text(f"SELECT count(*) FROM {tablo} WHERE {kolon} = :v"),
                    {"v": deger},
                )).scalar_one()
                assert n == 0, f"{tablo} tablosunda {n} satır kaldı"


@pytest.mark.asyncio
async def test_ekip_silme_bos_ekipte_calisir():
    """Bağlı kayıt olmayan ekip de silinebilir."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        h, _ = await _kayit(c, "ekip_b_admin")
        t = await c.post("/api/v1/teams", json={"name": "Bos Ekip"}, headers=h)
        assert t.status_code == 201, t.text
        tid = t.json()["id"]
        assert (await c.delete(f"/api/v1/teams/{tid}", headers=h)).status_code == 204

        # Olmayan ekip 404.
        assert (await c.delete(f"/api/v1/teams/{tid}", headers=h)).status_code == 404
