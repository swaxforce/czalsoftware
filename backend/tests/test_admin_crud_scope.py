"""Yönetim paneli CRUD kapsamı: denetim kaydı, raf/oda, görev listesi.

Kullanıcı istekleri (tek cümlede): "YÖNETİMDEN ... raf tı her şey silinebilsin
çünkü belki silmem gerekebilir değiştirmem gerekebilir" + "DENETİM KAYDI elle
tek tek veya toplu silinebilsin".

Bu üçü yönetim panelinden HİÇ erişilemiyordu:
  - `/audit-logs` yalnız GET'ti (silme ucu yoktu)
  - `/locations` yalnız GET+POST'tu (PUT/DELETE yoktu)
  - görevler ekip başına dağınıktı, panelden hepsi görünmüyordu

Kapsanan roller: admin / senior / junior.
"""
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.db.session import engine
from app.main import app


async def _register(client: AsyncClient, username: str, role: str):
    """Kayıt ol (pasif) -> DB'den rol+aktif ata -> giriş yap."""
    r = await client.post(
        "/api/v1/auth/register",
        json={"username": username, "email": f"{username}@example.com", "password": "StrongPass123"},
    )
    assert r.status_code == 201, r.text
    user_id = r.json()["id"]
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role = :r, active = true WHERE id = :uid"),
            {"r": role, "uid": user_id},
        )
    login = await client.post("/api/v1/auth/login", data={"username": username, "password": "StrongPass123"})
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}, user_id


async def _team(client: AsyncClient, name: str, headers: dict) -> int:
    """Ekip oluştur (test yardımcısı)."""
    r = await client.post("/api/v1/teams", json={"name": name, "description": "test"}, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()["id"]


@pytest.mark.asyncio
async def test_denetim_kaydi_silme_yetkileri():
    """DENETİM KAYDI: tek tek + toplu silme yalnız ADMIN'e açık."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        admin, _ = await _register(client, "a_aud_admin", "admin")
        senior, _ = await _register(client, "s_aud_senior", "senior")

        # Denetim kaydı üret: raf oluştur (location.created yazar).
        loc = await client.post("/api/v1/locations", json={"name": "DenetimRafı", "kind": "shelf"}, headers=admin)
        assert loc.status_code == 201, loc.text

        logs = await client.get("/api/v1/audit-logs?limit=200", headers=admin)
@pytest.mark.asyncio
async def test_urun_gecmisli_olsada_silinebiliyor():
    """ÜRÜN SİLME: stok/zimmet geçmişi olsa da kalıcı silinir.

    Kullanıcı: "ürün silemiyorum silmem lazım site sahibi olarak bana kısıtlama yok".
    Önce geçmiş varsa 409 dönüyordu; tek çıkış "pasife al" idi. Artık geçmiş
    kayıtları ürünle birlikte silinir ve ne silindiği denetim kaydına yazılır.
    """
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        admin, _ = await _register(client, "a_item_admin", "admin")
        junior, _ = await _register(client, "j_item_junior", "junior")

        cat = (await client.post("/api/v1/categories", json={"name": "ZorSilmeCat"}, headers=admin)).json()["id"]
        shelf = (await client.post("/api/v1/locations", json={"name": "ZorSilmeRaf", "kind": "shelf"}, headers=admin)).json()["id"]
        item = (await client.post(
            "/api/v1/items",
            json={"name": "Geçmişli ürün", "category_id": cat, "location_id": shelf},
            headers=admin,
        )).json()
        iid = item["id"]

        # Stok hareketi ekle → geçmiş oluşsun.
        mv = await client.post(
            "/api/v1/stock-movements",
            json={"item_id": iid, "movement_type": "stock_in", "quantity": 5, "reason": "test"},
            headers=admin,
        )
        assert mv.status_code in (200, 201), mv.text

        # Junior silemez (403).
        assert (await client.delete(f"/api/v1/items/{iid}", headers=junior)).status_code == 403

        # Admin artık siler (geçmişe rağmen 204, 409 DEĞİL).
        sil = await client.delete(f"/api/v1/items/{iid}", headers=admin)
        assert sil.status_code == 204, sil.text
        assert (await client.get("/api/v1/items?search=Geçmişli", headers=admin)).json() == []
        # Tekrar silmek 404.
        assert (await client.delete(f"/api/v1/items/{iid}", headers=admin)).status_code == 404

        # Ne silindi? Denetim kaydında kalıcı (geçmiş satırlar silinse bile).
        loglar = (await client.get("/api/v1/audit-logs?limit=200", headers=admin)).json()
        zorla = [r for r in loglar if r["action"] == "item.force_deleted"]
        assert zorla, "zorla silme kaydı denetimde yok"
        assert zorla[0]["details"]["movements"] >= 1
        # Seri numarası boş olabilir; anahtarın VAR olması yeterli (yoksa
        # "hangi üründü" sorusu cevaplanamaz).
        assert "serial_number" in zorla[0]["details"]


@pytest.mark.asyncio
async def test_raf_urunleri_taşinabiliyor():
    """RAF: ürünler başka rafa taşınabilir → raf silme engeli çözülür.

    Kullanıcı: "raf silemiyorum ürün var diye başka raflara taşıma da ekle".
    """
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        admin, _ = await _register(client, "a_move_admin", "admin")
        cat = (await client.post("/api/v1/categories", json={"name": "TasmaCat"}, headers=admin)).json()["id"]
        kaynak = (await client.post("/api/v1/locations", json={"name": "KaynakRaf", "kind": "shelf"}, headers=admin)).json()
        hedef = (await client.post("/api/v1/locations", json={"name": "HedefRaf", "kind": "shelf"}, headers=admin)).json()

        urunler = []
        for i in range(2):
            urunler.append((await client.post(
                "/api/v1/items",
                json={"name": f"Taşınacak {i}", "category_id": cat, "location_id": kaynak["id"]},
                headers=admin,
            )).json())

        # Kaynağa kendisi hedef olamaz.
        assert (await client.post(
            f"/api/v1/locations/{kaynak['id']}/move-items",
            json={"target_location_id": kaynak["id"]}, headers=admin,
        )).status_code == 400

        # Taşı → 2 ürün hedefe geçer.
        mv = await client.post(
            f"/api/v1/locations/{kaynak['id']}/move-items",
            json={"target_location_id": hedef["id"]}, headers=admin,
        )
        assert mv.status_code == 200, mv.text
        assert mv.json()["moved"] == 2 and mv.json()["to"] == "HedefRaf"

        hepsi = (await client.get("/api/v1/items", headers=admin)).json()
        assert all(u["location_id"] == hedef["id"] for u in hepsi if u["id"] in {x["id"] for x in urunler})

        # Artık kaynak raf BOŞ → silinebilir (409 değil).
        assert (await client.delete(f"/api/v1/locations/{kaynak['id']}", headers=admin)).status_code == 204


@pytest.mark.asyncio
async def test_denetim_kaydi_silme_yetkileri():
    """DENETİM KAYDI: tek tek + toplu silme yalnız ADMIN'e açık."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        admin, _ = await _register(client, "a_aud_admin", "admin")
        senior, _ = await _register(client, "s_aud_senior", "senior")

        # Denetim kaydı üret: raf oluştur (location.created yazar).
        await client.post("/api/v1/locations", json={"name": "DenetimRafı", "kind": "shelf"}, headers=admin)
        logs = await client.get("/api/v1/audit-logs?limit=200", headers=admin)
        assert logs.status_code == 200, logs.text
        assert logs.json(), "denetim listesi boş — test için kayıt üretilmedi"

        # Senior silemez (403).
        one = logs.json()[0]["id"]
        assert (await client.delete(f"/api/v1/audit-logs/{one}", headers=senior)).status_code == 403
        assert (await client.delete("/api/v1/audit-logs", headers=senior)).status_code == 403

        # Admin tek tek siler (204) ve kayıt gerçekten kaybolur.
        before = len((await client.get("/api/v1/audit-logs?limit=500", headers=admin)).json())
        assert (await client.delete(f"/api/v1/audit-logs/{one}", headers=admin)).status_code == 204
        after = (await client.get("/api/v1/audit-logs?limit=500", headers=admin)).json()
        assert len(after) == before - 1
        assert not any(r["id"] == one for r in after)

        # Silinmiş kayıt tekrar silinemez (404).
        assert (await client.delete(f"/api/v1/audit-logs/{one}", headers=admin)).status_code == 404

        # Admin toplu siler (204) ve liste boşalır.
        assert (await client.delete("/api/v1/audit-logs", headers=admin)).status_code == 204
        assert (await client.get("/api/v1/audit-logs?limit=500", headers=admin)).json() == []


@pytest.mark.asyncio
async def test_ekip_silme_bagli_kayitlarla_calisir():
    """EKİP SİLME: görev/mesaj/üyelik bağlı olsa da silinir (FK engeli kalktı).

    Kullanıcı canlıda "ekip silerken tablolar bulunamadı / 500" gördü.
    İki ayrı sebep vardı: (a) migration çalışmamışsa tablo yok,
    (b) bağlı satırlar FK'ya takılıyordu. Burada (b) test ediliyor.
    """
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        admin, admin_id = await _register(client, "a_td_admin", "admin")
        team = await _team(client, "SilinecekEkip", admin)
        await client.post(f"/api/v1/teams/{team}/members", json={"user_id": admin_id}, headers=admin)
        await client.post(f"/api/v1/teams/{team}/tasks", json={"title": "Bağlı görev"}, headers=admin)
        await client.post(f"/api/v1/teams/{team}/messages", json={"content": "bağlı mesaj"}, headers=admin)

        r = await client.delete(f"/api/v1/teams/{team}", headers=admin)
        assert r.status_code == 204, r.text
        assert (await client.get(f"/api/v1/teams/{team}", headers=admin)).status_code == 404


@pytest.mark.asyncio
async def test_basvuru_reddi_bagli_kayitvarsa_anlamli_mesaj():
    """BAŞVURU REDDİ: 500 yerine 409 + hangi kayıtlar var diyalogu.

    Kullanıcı: "BAŞVURU REDDEDERKEN ⚠️ İç sunucu hatası oluştu".
    Sebep: bağlı FK satırları varken `db.delete(user)` IntegrityError fırlatıyor,
    global handler 500 döndürüyordu.
    """
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        admin, _ = await _register(client, "a_rj_admin", "admin")
        junior, junior_id = await _register(client, "j_rj_user", "junior")
        team = await _team(client, "RedEkip", admin)

        # Bağlı kayıt yokken reddetme çalışır (204).
        temiz = (await client.post(
            "/api/v1/auth/register",
            json={"username": "rj_temiz", "email": "rj_temiz@x.com", "password": "StrongPass123"},
        )).json()
        r = await client.post(f"/api/v1/auth/users/{temiz['id']}/reject", headers=admin)
        assert r.status_code == 204, r.text

        # Bağlı kayıt varken 500 DEĞİL, 409 + ne var diyalogu.
        await client.post(f"/api/v1/teams/{team}/members", json={"user_id": junior_id}, headers=admin)
        r2 = await client.post(f"/api/v1/auth/users/{junior_id}/reject", headers=admin)
        assert r2.status_code == 409, r2.text
        assert "ekip üyeliği" in r2.json()["detail"]
@pytest.mark.asyncio
async def test_raf_oda_guncelleme_silme_ve_urun_koruması():
    """RAFLAR: güncelleme (staff), silme (admin), ürünlü raf silinemez (409)."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        admin, _ = await _register(client, "a_loc_admin", "admin")
        senior, _ = await _register(client, "s_loc_senior", "senior")
        junior, _ = await _register(client, "j_loc_junior", "junior")

        made = await client.post(
            "/api/v1/locations", json={"name": "Raf D", "kind": "shelf", "slots": 4}, headers=admin
        )
        assert made.status_code == 201, made.text
        loc = made.json()["id"]
        assert made.json()["slots"] == 4

        # Junior ne ekleyebilir ne güncelleyebilir ne silebilir.
        assert (await client.post("/api/v1/locations", json={"name": "X", "kind": "shelf"}, headers=junior)).status_code == 403
        assert (await client.put(f"/api/v1/locations/{loc}", json={"name": "Y"}, headers=junior)).status_code == 403
        assert (await client.delete(f"/api/v1/locations/{loc}", headers=junior)).status_code == 403

        # Senior günceller, silemez.
        upd = await client.put(f"/api/v1/locations/{loc}", json={"name": "Raf D2", "slots": 6}, headers=senior)
        assert upd.status_code == 200, upd.text
        assert upd.json()["name"] == "Raf D2" and upd.json()["slots"] == 6
        assert (await client.delete(f"/api/v1/locations/{loc}", headers=senior)).status_code == 403

        # İkiz kayıt engeli (aynı ad + tür); farklı türde izin var.
        assert (await client.post("/api/v1/locations", json={"name": "Raf D2", "kind": "shelf"}, headers=admin)).status_code == 400
        assert (await client.post("/api/v1/locations", json={"name": "Raf D2", "kind": "cabinet"}, headers=admin)).status_code == 201

        # Admin boş rafı siler; tekrar silmek 404.
        assert (await client.delete(f"/api/v1/locations/{loc}", headers=admin)).status_code == 204
        assert (await client.delete(f"/api/v1/locations/{loc}", headers=admin)).status_code == 404

        # Ürünlü raf silinemez (409): "ürün var, önce taşıyın" mesajı gelir.
        cat = (await client.post("/api/v1/categories", json={"name": "RafKorumaCat"}, headers=admin)).json()["id"]
        shelf = (await client.post("/api/v1/locations", json={"name": "DoluRaf", "kind": "shelf"}, headers=admin)).json()["id"]
        item = await client.post(
            "/api/v1/items",
            json={"name": "Raf koruma ürünü", "category_id": cat, "location_id": shelf},
            headers=admin,
        )
        assert item.status_code == 201, item.text
        blocked = await client.delete(f"/api/v1/locations/{shelf}", headers=admin)
        assert blocked.status_code == 409, blocked.text
        assert "ürün" in blocked.json()["detail"].lower()


@pytest.mark.asyncio
async def test_panel_gorev_listesi_tum_ekipleri_kapsar():
    """GÖREVLER: tüm ekiplerin görevleri tek düz listede (staff-only)."""
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        admin, _ = await _register(client, "a_task_admin", "admin")
        senior, _ = await _register(client, "s_task_senior", "senior")
        junior, _ = await _register(client, "j_task_junior", "junior")
        t1 = await _team(client, "PanelEkibiA", admin)
        t2 = await _team(client, "PanelEkibiB", admin)
        await client.post(f"/api/v1/teams/{t1}/tasks", json={"title": "Panel Görev A"}, headers=admin)
        await client.post(f"/api/v1/teams/{t2}/tasks", json={"title": "Panel Görev B"}, headers=admin)

        assert (await client.get("/api/v1/teams/tasks/all", headers=junior)).status_code == 403
        # Senior da göremez: görev listesi admin'e özeldir (panel senior'a açık değil).
        assert (await client.get("/api/v1/teams/tasks/all", headers=senior)).status_code == 403
        seen = await client.get("/api/v1/teams/tasks/all", headers=admin)
        assert seen.status_code == 200, seen.text
        titles = {r["title"] for r in seen.json()}
        assert {"Panel Görev A", "Panel Görev B"} <= titles, titles
        assert all("team_name" in r and "team_id" in r for r in seen.json())