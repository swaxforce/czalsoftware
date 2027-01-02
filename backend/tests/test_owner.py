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
async def test_admin_can_change_another_users_password(bootstrap_test_password, monkeypatch):
    """Admin, başka bir kullanıcının şifresini değiştirebilmeli.

    Gerekçe: "admin her şeye erişebiliyor" — bir üyenin şifresini bilmiyorsa
    (unuttu) yönetici onu kilitlemekten başka yolu kalmıyordu. Backend bu
    yetkiye zaten sahipti; arayüzden erişilemiyordu. Burada sunucu tarafının
    gerçekten çalıştığını sabitliyoruz: yeni şifreyle giriş açılabilmeli,
    eski şifre çalışmamalı.
    """
    async with _client() as client:
        _, owner_headers = await _create_owner(client, bootstrap_test_password, monkeypatch)
        # Panelden açılan bir junior (admin'in şifresini sıfırlayacağı kişi).
        created = await client.post(
            "/api/v1/auth/users",
            json={
                "username": "sifresiunutuldu",
                "email": "unutuldu@example.com",
                "password": "EskiSifre123!",
                "role": "junior",
            },
            headers=owner_headers,
        )
        assert created.status_code == 201, created.text
        user_id = created.json()["id"]

        # Admin şifreyi değiştiriyor.
        changed = await client.put(
            f"/api/v1/auth/users/{user_id}",
            json={"password": "YeniSifre456!"},
            headers=owner_headers,
        )
        assert changed.status_code == 200, changed.text

        # Yeni şifreyle giriş çalışıyor...
        ok = await client.post(
            "/api/v1/auth/login",
            data={"username": "sifresiunutuldu", "password": "YeniSifre456!"},
        )
        assert ok.status_code == 200, ok.text

        # ...eski şifre artık çalışmıyor.
        stale = await client.post(
            "/api/v1/auth/login",
            data={"username": "sifresiunutuldu", "password": "EskiSifre123!"},
        )
        assert stale.status_code == 401, stale.text


@pytest.mark.asyncio
async def test_admin_password_change_leaves_other_fields_untouched(bootstrap_test_password, monkeypatch):
    """Şifre değiştirirken profil/rol bozulmamalı (parçalı güncelleme)."""
    async with _client() as client:
        _, owner_headers = await _create_owner(client, bootstrap_test_password, monkeypatch)
        created = await client.post(
            "/api/v1/auth/users",
            json={
                "username": "parcaliguncelleme",
                "email": "parcali@example.com",
                "password": "EskiSifre123!",
                "role": "junior",
                "full_name": "Parça Güncelleme",
            },
            headers=owner_headers,
        )
        assert created.status_code == 201, created.text
        user_id = created.json()["id"]

        await client.put(
            f"/api/v1/auth/users/{user_id}",
            json={"password": "YeniSifre456!"},
            headers=owner_headers,
        )

        # NOT: Tekil `GET /users/{id}` ucu API'de yok (405); liste ucundan
        # doğruluyoruz.
        listed = await client.get("/api/v1/auth/users", headers=owner_headers)
        assert listed.status_code == 200, listed.text
        body = next((u for u in listed.json() if u["id"] == user_id), None)
        assert body is not None, "kullanıcı listede yok"
        assert body["full_name"] == "Parça Güncelleme"
        assert body["role"] == "junior"
        # Şifre ve HASH'i asla yanıtta dönmemeli.
        assert "password" not in body
        assert "password_hash" not in body
        # Şifre gerçekten değişti.
        relogin = await client.post(
            "/api/v1/auth/login",
            data={"username": "parcaliguncelleme", "password": "YeniSifre456!"},
        )
        assert relogin.status_code == 200, relogin.text


@pytest.mark.asyncio
async def test_junior_cannot_change_someone_elses_password(bootstrap_test_password, monkeypatch):
    """Yetkisiz kullanıcı başkasının şifresini değiştirememeli (yetki sızıntısı)."""
    async with _client() as client:
        _, owner_headers = await _create_owner(client, bootstrap_test_password, monkeypatch)
        victim = await client.post(
            "/api/v1/auth/users",
            json={
                "username": "kurban",
                "email": "kurban@example.com",
                "password": "EskiSifre123!",
                "role": "junior",
            },
            headers=owner_headers,
        )
        assert victim.status_code == 201, victim.text
        victim_id = victim.json()["id"]

        attacker = await client.post(
            "/api/v1/auth/users",
            json={
                "username": "saldirgan",
                "email": "saldirgan@example.com",
                "password": "SaldirganSifre123!",
                "role": "junior",
            },
            headers=owner_headers,
        )
        assert attacker.status_code == 201, attacker.text
        attacker_headers = await _login(client, "saldirgan", "SaldirganSifre123!")

        denied = await client.put(
            f"/api/v1/auth/users/{victim_id}",
            json={"password": "EleGecirildi999!"},
            headers=attacker_headers,
        )
        assert denied.status_code == 403, denied.text

        # Kurbanın şifresi değişmemiş olmalı.
        still_old = await client.post(
            "/api/v1/auth/login",
            data={"username": "kurban", "password": "EskiSifre123!"},
        )
        assert still_old.status_code == 200, still_old.text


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

@pytest.mark.asyncio
async def test_owner_chat_messages_are_protected_from_other_staff(
    bootstrap_test_password, monkeypatch
):
    """Kurucunun sohbet mesajina kimse dokunamaz (kullanici: "ben ana adminim").

    Kullanici yonetimi zaten korumali ("Kurucu hesabi baska bir yonetici
    tarafindan degistirilemez"), ancak SOHBETTE `can_modify = staff` idi: baska
    bir admin kurucunun mesajini duzenleyebiliyor, silebiliyor ve sabitleyebiliyordu.
    Burada ayni kural sohbete de uygulandigi sunucu tarafi sabitlenir.
    """
    async with _client() as client:
        owner, owner_headers = await _create_owner(client, bootstrap_test_password, monkeypatch)
        _, other_headers = await _create_admin(client, owner_headers)

        # Kurucu bir mesaj yaziyor.
        mesaj = (await client.post(
            "/api/v1/chat/messages",
            json={"content": "kurucu duyurusu"},
            headers=owner_headers,
        )).json()
        mesaj_id = mesaj["id"]

        # Kurucunun kendi mesaji: duzenleyebilir (kendisi yazdi).
        own = await client.patch(
            f"/api/v1/chat/messages/{mesaj_id}",
            json={"content": "kurucu duyurusu (guncel)"},
            headers=owner_headers,
        )
        assert own.status_code == 200, own.text

        # BASKA BIR ADMIN: duzenleyemez, silemez, sabitleyemez.
        edit = await client.patch(
            f"/api/v1/chat/messages/{mesaj_id}",
            json={"content": "ele gecirildi"},
            headers=other_headers,
        )
        assert edit.status_code == 403, edit.text

        pin = await client.post(
            f"/api/v1/chat/messages/{mesaj_id}/pin",
            json={"days": 30},
            headers=other_headers,
        )
        assert pin.status_code == 403, pin.text

        delete = await client.delete(
            f"/api/v1/chat/messages/{mesaj_id}", headers=other_headers
        )
        assert delete.status_code == 403, delete.text

        # Mesaj yerinde durmali ve icerigi degismemis olmali.
        listed = await client.get("/api/v1/chat/messages", headers=other_headers)
        assert listed.status_code == 200, listed.text
        kayit = next(m for m in listed.json() if m["id"] == mesaj_id)
        assert kayit["content"] == "kurucu duyurusu (guncel)", "icerik degistirilmemeli"

        # Arayuz dugmeleri GOSTERMEMELI: `can_modify=False` (yetkiyi sunucu belirler).
        assert kayit["can_modify"] is False, "baska admin mesaji duzenleyememeli"
        assert kayit["can_pin"] is False, "baska admin mesaji sabitleyememeli"

        # Kurucu kendi mesajini silebilir (kendi mesaji, sadece o).
        silindi = await client.delete(
            f"/api/v1/chat/messages/{mesaj_id}", headers=owner_headers
        )
        assert silindi.status_code == 204, silindi.text


@pytest.mark.asyncio
async def test_owner_messages_survive_other_admin_chat_cleanup(
    bootstrap_test_password, monkeypatch
):
    """Toplu sohbet temizligi kurucunun mesajlarini silmemeli."""
    async with _client() as client:
        owner, owner_headers = await _create_owner(client, bootstrap_test_password, monkeypatch)
        _, other_headers = await _create_admin(client, owner_headers)

        kurucu_mesaj = (await client.post(
            "/api/v1/chat/messages",
            json={"content": "kurucunun kalici notu"},
            headers=owner_headers,
        )).json()
        diger_mesaj = (await client.post(
            "/api/v1/chat/messages",
            json={"content": "admin mesaji"},
            headers=other_headers,
        )).json()

        temizlik = await client.delete("/api/v1/chat/messages", headers=other_headers)
        assert temizlik.status_code == 204, temizlik.text

        kalan = await client.get("/api/v1/chat/messages", headers=owner_headers)
        ids = [m["id"] for m in kalan.json()]
        assert kurucu_mesaj["id"] in ids, "kurucunun mesaji toplu temizlikte silinmemeli"
        assert diger_mesaj["id"] not in ids, "normal mesaj silinmeliydi"


@pytest.mark.asyncio
async def test_kuruculuk_ayardaki_adrese_gecer(bootstrap_test_password, monkeypatch):
    """Ayardaki adres değişince eski kurucu panelden düşürülebilir; yeni yöneticinin şifresi aynı kalır."""
    from app.core import config as config_module
    from app.core.bootstrap import ensure_bootstrap_admin

    async with _client() as client:
        eski, eski_h = await _create_owner(client, bootstrap_test_password, monkeypatch)
        r = await client.post("/api/v1/auth/users", headers=eski_h, json={
            "username": "yeniyonetici", "email": "yeni@example.com",
            "password": "Baska-Sifre-91x", "role": "admin",
        })
        assert r.status_code == 201, r.text
        monkeypatch.setenv("BOOTSTRAP_ADMIN_EMAIL", "yeni@example.com")
        config_module.get_settings.cache_clear()
        try:
            yeni = await ensure_bootstrap_admin()
        finally:
            config_module.get_settings.cache_clear()
        assert yeni.username == "yeniyonetici" and yeni.is_owner
        yeni_h = await _login(client, "yeniyonetici", "Baska-Sifre-91x")
        r = await client.put(f"/api/v1/auth/users/{eski.id}", headers=yeni_h, json={"role": "junior", "active": False})
        assert r.status_code == 200, r.text
        # Yeniden başlayınca eskisi geri dönmez.
        config_module.get_settings.cache_clear()
        try:
            assert (await ensure_bootstrap_admin()).id == yeni.id
        finally:
            config_module.get_settings.cache_clear()
        liste = (await client.get("/api/v1/auth/users", headers=yeni_h)).json()
        kayit = next(u for u in liste if u["id"] == eski.id)
        assert (kayit["role"], kayit["active"], kayit["is_owner"]) == ("junior", False, False)
