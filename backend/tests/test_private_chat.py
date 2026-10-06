"""Kişiler arası özel sohbet (DM): gönderme, okundu işareti, gizlilik.

Talep: "kişilerin kendi arasında konuşabilmesi veya öğrencilerin kendi
içinde konuşabilmesi". Kurallar:
  - Yalnızca gönderen ve alıcı okuyabilir (üçüncü kişi boş liste alır).
  - Alıcı mesajları görünce `read_at` dolar; okunmamış sayaçı sıfırlanır.
  - Haftalık sohbet süngeri özel mesajlara DOKUNMAZ.
"""
import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


async def _login(client: AsyncClient, username: str) -> dict:
    r = await client.post(
        "/api/v1/auth/login",
        data={"username": username, "password": "StrongPass123"},
    )
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


async def register(client: AsyncClient, username: str, role: str = "junior"):
    """Test kullanıcısı: register (pasif) -> DB'den rol+aktif ata -> login."""
    from sqlalchemy import text
    from app.db.session import engine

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
async def test_private_chat_send_and_read_receipt():
    """Gönder/al, okundu işareti, okunmamış sayaç doğru çalışır."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        alice_h, alice_id = await register(client, "dm_alice")
        bob_h, bob_id = await register(client, "dm_bob")

        # Alice -> Bob özel mesaj.
        sent = await client.post(
            f"/api/v1/chat/private/{bob_id}",
            json={"content": "Toplantı 18:00'de"},
            headers=alice_h,
        )
        assert sent.status_code == 201, sent.text
        body = sent.json()
        assert body["is_mine"] is True
        assert body["content"] == "Toplantı 18:00'de"
        assert body["read_at"] is None

        # Bob henüz okumadı: konuşmada 1 okunmamış.
        convs = await client.get("/api/v1/chat/private/conversations", headers=bob_h)
        assert convs.status_code == 200
        row = next(c for c in convs.json() if c["user_id"] == alice_id)
        assert row["unread_count"] == 1
        assert row["last_message"] == "Toplantı 18:00'de"

        # Alice kendi listesinde okunmamış görmez (kendi mesajı).
        convs_a = await client.get("/api/v1/chat/private/conversations", headers=alice_h)
        row_a = next(c for c in convs_a.json() if c["user_id"] == bob_id)
        assert row_a["unread_count"] == 0

        # Bob mesajları açar → okundu işareti düşer.
        thread = await client.get(f"/api/v1/chat/private/{alice_id}", headers=bob_h)
        assert thread.status_code == 200
        msgs = thread.json()
        assert len(msgs) == 1
        assert msgs[0]["is_mine"] is False
        assert msgs[0]["read_at"] is not None

        convs2 = await client.get("/api/v1/chat/private/conversations", headers=bob_h)
        row2 = next(c for c in convs2.json() if c["user_id"] == alice_id)
        assert row2["unread_count"] == 0


@pytest.mark.asyncio
async def test_private_chat_privacy_third_party():
    """Üçüncü kişi bu konuşmayı göremez; kendine/olmayana mesaj yazamaz."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        alice_h, alice_id = await register(client, "pv_alice")
        _bob_h, bob_id = await register(client, "pv_bob")
        carol_h, carol_id = await register(client, "pv_carol")

        await client.post(
            f"/api/v1/chat/private/{bob_id}",
            json={"content": "sır"},
            headers=alice_h,
        )

        # Carol, Alice-Bob diyaloğunu boş görür (kendi satırı yok).
        thread = await client.get(f"/api/v1/chat/private/{alice_id}", headers=carol_h)
        assert thread.status_code == 200
        assert thread.json() == []
        thread_b = await client.get(f"/api/v1/chat/private/{bob_id}", headers=carol_h)
        assert thread_b.json() == []

        # Carol'un konuşma listesinde Alice/Bob yoktur.
        convs = await client.get("/api/v1/chat/private/conversations", headers=carol_h)
        ids = {c["user_id"] for c in convs.json()}
        assert alice_id not in ids and bob_id not in ids

        # Kendine mesaj: 400.
        self_msg = await client.post(
            f"/api/v1/chat/private/{carol_id}",
            json={"content": "kendime"},
            headers=carol_h,
        )
        assert self_msg.status_code == 400

        # Olmayan kullanıcı: 404.
        ghost = await client.post(
            "/api/v1/chat/private/999999",
            json={"content": "hayalet"},
            headers=carol_h,
        )
        assert ghost.status_code == 404

        # Boş mesaj: 422 (Pydantic min_length).
        empty = await client.post(
            f"/api/v1/chat/private/{bob_id}", json={"content": ""}, headers=alice_h
        )
        assert empty.status_code == 422


@pytest.mark.asyncio
async def test_private_chat_not_purged_by_weekly_sweep():
    """Haftalık sohbet süngeri (`_purge_expired`) özel mesajı silmez."""
    from datetime import datetime, timezone

    from sqlalchemy import text
    from app.api.v1.chat import _purge_expired, week_start
    from app.core.config import get_settings
    from app.db.session import engine
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        alice_h, alice_id = await register(client, "sw_alice")
        _bob_h, bob_id = await register(client, "sw_bob")

        sent = await client.post(
            f"/api/v1/chat/private/{bob_id}",
            json={"content": "kalıcı hatıra"},
            headers=alice_h,
        )
        assert sent.status_code == 201

        # Mesajı bilinçli olarak geçmişe çek (süpürge onu yakalamalıydı
        # EĞER yanlış tabloyu siliyorsa).
        async with engine.begin() as conn:
            await conn.execute(
                text(
                    "UPDATE private_messages SET created_at = :eski "
                    "WHERE content = :ic"
                ),
                {"eski": "2020-01-01 00:00:00", "ic": "kalıcı hatıra"},
            )

        # Gerçek süpürgeyi çağır: yalnızca ChatMessage siler.
        engine2 = create_async_engine(get_settings().DATABASE_URL)
        Session = async_sessionmaker(engine2, expire_on_commit=False)
        async with Session() as db:
            await _purge_expired(db, now=datetime.now(timezone.utc))
            await db.commit()
        await engine2.dispose()

        thread = await client.get(f"/api/v1/chat/private/{bob_id}", headers=alice_h)
        assert any(m["content"] == "kalıcı hatıra" for m in thread.json()), (
            "Haftalık süpürge özel sohbeti silmemeli"
        )
        # week_start referansı da doğru hesaplanır (regresyon emniyeti).
        assert week_start(datetime(2026, 4, 8, tzinfo=timezone.utc)).weekday() == 0


@pytest.mark.asyncio
async def test_private_dialog_limit_trims_oldest():
    """Diyalog `PRIVATE_DIALOG_LIMIT` içinde kalır; EN ESKİ mesajlar silinir.

    Depolama sıkıntısı için: özel sohbet haftalık silinmediğinden sınırsız
    büyüyebilir. Sınır aşılırsa en yeniler korunur (kullanıcı kayıp yaşamaz).
    """
    from app.api.v1.chat import PRIVATE_DIALOG_LIMIT

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        alice_h, _alice_id = await register(client, "lim_alice")
        _bob_h, bob_id = await register(client, "lim_bob")

        toplam = PRIVATE_DIALOG_LIMIT + 5
        for n in range(toplam):
            r = await client.post(
                f"/api/v1/chat/private/{bob_id}",
                json={"content": f"mesaj-{n}"},
                headers=alice_h,
            )
            assert r.status_code == 201, r.text

        thread = await client.get(
            f"/api/v1/chat/private/{bob_id}", headers=alice_h
        )
        msgs = thread.json()
        # Sınırın üstüne asla çıkmaz.
        assert len(msgs) == PRIVATE_DIALOG_LIMIT
        # En yenisi duruyor...
        assert msgs[-1]["content"] == f"mesaj-{toplam - 1}"
        # ...en eskiler silinmiş (ilk 5 gitmiş).
        assert msgs[0]["content"] == f"mesaj-{5}"