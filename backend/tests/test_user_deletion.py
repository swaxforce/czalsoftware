"""Kullanıcı SİLME ve BAŞVURU REDDİ davranışı.

Kullanıcı geri bildirimi (iki ayrı hata):
  1) "Kullanıcı silerken kayıt silindi diyor ama kullanıcılardan
     silinmiyor ve başvurular kısmına düşüyor."
     -> `DELETE /users/{id}` eskiden sadece `active=False` yapıyordu
        (pasifleştirme) ama 204 döndüğü için "silindi" diyordu.
  2) "Reddet dersem de kabul olmuyor: 'Bu başvuru silinemiyor çünkü kişi
     kayıtlarda: not: 1.'"
     -> Not/mesaj engel kabul edilmemeliydi; bunlar zaten otomatik siliniyordu.
"""
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.db.session import engine
from app.main import app


async def _kayit(client: AsyncClient, username: str, role: str = "admin"):
    """Kayıt ol -> rol ata -> giriş. (Authorization, user_id) doner."""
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
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}, uid


async def _var_mi(user_id: int) -> bool:
    async with engine.connect() as conn:
        n = (await conn.execute(
            text("SELECT count(*) FROM users WHERE id = :i"), {"i": user_id}
        )).scalar_one()
    return n > 0


@pytest.mark.asyncio
async def test_kullanici_silme_KALICI_siler_pasiflestirme_degil():
    """REGRESYON 1: DELETE /users/{id} artık kaydı VERİTABANINDAN siler.

    Eskiden `active=False` yapıp 204 döndüğü için arayüz "silindi" diyordu
    ama kayıt duruyor ve pasif hesap "başvurular" listesinde görünüyordu.
    """
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        h, _ = await _kayit(c, "sil_admin")
        _, hedef = await _kayit(c, "sil_hedef", "junior")

        assert await _var_mi(hedef), "hedef başta mevcut olmalı"

        r = await c.delete(f"/api/v1/auth/users/{hedef}", headers=h)
        assert r.status_code == 204, r.text

        # Kayıt GERÇEKTEN silinmiş olmalı (pasif de olsa MEVCUT OLMAZ).
        assert not await _var_mi(hedef), (
            "kullanıcı hâlâ veritabanında — 'silindi' mesajı yalan söylüyor"
        )

        # Giriş artık mümkün değil.
        login = await c.post("/api/v1/auth/login", data={
            "username": "sil_hedef", "password": "StrongPass123",
        })
        assert login.status_code in (400, 401, 403, 404), login.text


@pytest.mark.asyncio
async def test_pasiflestirme_ayri_uc_kaydi_korur():
    """Yeni `POST /users/{id}/deactivate` kaydı korur, giriş kapatır."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        h, _ = await _kayit(c, "pas_admin")
        _, hedef = await _kayit(c, "pas_hedef", "junior")

        r = await c.post(f"/api/v1/auth/users/{hedef}/deactivate", headers=h)
        assert r.status_code == 204, r.text

        # Kayıt DURUYOR ama pasif.
        assert await _var_mi(hedef), "pasifleştirme kaydı SİLMEMELİ"
        async with engine.connect() as conn:
            aktif = (await conn.execute(
                text("SELECT active FROM users WHERE id = :i"), {"i": hedef}
            )).scalar_one()
        assert not aktif, "pasifleştirilen hesap active=false olmalı"


@pytest.mark.asyncio
async def test_basvuru_reddi_NOT_OLSA_DA_calisir():
    """REGRESYON 2: notu olan başvuru reddedilebilmeli.

    Eski kural "not: 1" diye 409 veriyordu — ama o not zaten reddetme
    sırasında otomatik silindiği için kullanıcıyı sonsuz döngüye sokuyordu.
    """
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        h, _ = await _kayit(c, "rj_admin")
        r = await c.post("/api/v1/auth/register", json={
            "username": "notlu_basvuru", "email": "notlu@example.com",
            "password": "StrongPass123",
        })
        uid = r.json()["id"]

        # Başvuruya bağlı bir not ekle.
        # Kolon adları models/note.py'den: title (zorunlu), content, kind.
        async with engine.begin() as conn:
            await conn.execute(text(
                "INSERT INTO notes (user_id, title, content, kind, done, created_at,"
                " updated_at) VALUES (:u, 'Basvuru notu', 'not', 'NOTE', 0,"
                " CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
            ), {"u": uid})

        r2 = await c.post(f"/api/v1/auth/users/{uid}/reject", headers=h)
        assert r2.status_code == 204, (
            f"Notu olan başvuru reddedilmeliydi, {r2.status_code}: {r2.text}"
        )
        assert not await _var_mi(uid), "reddedilen başvuru silinmeli"


@pytest.mark.asyncio
async def test_basvuru_reddi_ekip_uyeliginde_409_verir_ve_ne_yapilacagini_soyler():
    """Ekip üyeliği GERÇEK engeldir: 409 + ne yapılacağı açıkça yazılır."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        h, _ = await _kayit(c, "ekip_admin")
        _, uyeli = await _kayit(c, "ekip_uye", "junior")

        team = await c.post("/api/v1/teams", json={
            "name": "Engel Ekip", "description": "x",
        }, headers=h)
        assert team.status_code == 201, team.text
        tid = team.json()["id"]
        await c.post(f"/api/v1/teams/{tid}/members", json={"user_id": uyeli}, headers=h)

        r = await c.post(f"/api/v1/auth/users/{uyeli}/reject", headers=h)
        assert r.status_code == 409, r.text
        detail = r.json()["detail"]
        assert "ekip üyeliği" in detail
        # Kullanıcıya NE YAPMASI gerektiği söyleniyor.
        assert "çıkarın" in detail or "kaldırın" in detail
        # Ve kullanıcı hâlâ duruyor (veri kaybı yok).
        assert await _var_mi(uyeli)
