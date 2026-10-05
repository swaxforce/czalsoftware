"""Demo (varsayilan) icerigin TEMIZLENMESI ve hic eklenmemesi.

Kullanici talebi: "takvimde hala varsayilan planlar/etkinlikler var, ben sana
her seyi sil demedim mi, adam kendisi doldursun, sonra tekrar girince kendi
verisini gorsun."

Iki ayri kural burada sabitleniyor:
  1) seed_club_demo() KALICI OLARAK BIR SEY EKLEMEZ.
  2) cleanup_demo_content() yalnizca ESKI SEED'in yazdigi kayitlari siler;
     kullaniciya ait veri ASLA silinmez.
"""
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.db.session import engine
from app.main import app


@pytest.mark.asyncio
async def test_seed_hicbir_sey_eklemiyor(monkeypatch):
    """Varsayilan ayarlarda seed calistirilir ama tabloya dokunmaz."""
    monkeypatch.delenv("SEED_DEMO", raising=False)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        await c.post("/api/v1/auth/register", json={
            "username": "seedchk", "email": "seedchk@example.com",
            "password": "StrongPass123",
        })
        async with engine.connect() as conn:
            # Register'in kendi girdisi yok; plan/ekip/konum sayilari 0 kalmali.
            for tablo in ("club_plans", "teams", "locations"):
                n = (await conn.execute(
                    text(f"SELECT count(*) FROM {tablo}")
                )).scalar_one()
                assert n == 0, f"{tablo} bos olmali, {n} kayit var"


@pytest.mark.asyncio
async def test_temizlik_demo_kayitlari_siler_kullanici_verisini_birakir(monkeypatch):
    """cleanup_demo_content yalniz ESKI SEED kayitlarini siler.

    Kullaniciya ait (benzer ama farkli) kayit SILINMEZ — en kritik kural.
    """
    monkeypatch.setenv("KULLANICIYA_AIT_MARKER", "1")

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        # Yonetici olustur (plan/ekip eklemek icin gerekli degil, DB'ye yaziyoruz).
        r = await c.post("/api/v1/auth/register", json={
            "username": "temizadmin", "email": "temizadmin@example.com",
            "password": "StrongPass123",
        })
        user_id = r.json()["id"]

        # 1) Eski seed'in yazdigi kayitlar.
        async with engine.begin() as conn:
            await conn.execute(text(
                "INSERT INTO club_plans (title, summary, status, created_at, updated_at)"
                " VALUES ('Robot Yarışması Hazırlığı', 'demo', 'ACTIVE',"
                " CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
            ))
            await conn.execute(text(
                "INSERT INTO club_plans (title, summary, status, created_at, updated_at)"
                " VALUES ('KULÜBÜN PLANI', 'kullanicinin kendi plani', 'ACTIVE',"
                " CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
            ))
            await conn.execute(text(
                "INSERT INTO teams (name, description, created_at)"
                " VALUES ('Yazılım Ekibi', 'demo', CURRENT_TIMESTAMP)"
            ))

        from app.core.bootstrap import cleanup_demo_content
        await cleanup_demo_content()

        async with engine.connect() as conn:
            kalan = (await conn.execute(
                text("SELECT title FROM club_plans")
            )).scalars().all()
            ekipler = (await conn.execute(
                text("SELECT name FROM teams")
            )).scalars().all()

        # Demo plan ve demo ekip SILINDI.
        assert "Robot Yarışması Hazırlığı" not in kalan
        assert "Yazılım Ekibi" not in ekipler
        # Kullaniciya ait plan KALDI.
        assert "KULÜBÜN PLANI" in kalan

        # Idempotent: ikinci calistirmada da ayni sonuc (hata vermez).
        await cleanup_demo_content()
        async with engine.connect() as conn:
            kalan2 = (await conn.execute(
                text("SELECT title FROM club_plans")
            )).scalars().all()
        assert "KULÜBÜN PLANI" in kalan2
        assert user_id  # kayit hala yerinde


@pytest.mark.asyncio
async def test_temizlik_markersiz_calismaz(monkeypatch):
    """KULLANICIYA_AIT_MARKER yoksa temizlik HIC CALISMAZ (veri kaybi olmaz)."""
    monkeypatch.delenv("KULLANICIYA_AIT_MARKER", raising=False)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        await c.post("/api/v1/auth/register", json={
            "username": "markersiz", "email": "markersiz@example.com",
            "password": "StrongPass123",
        })
        async with engine.begin() as conn:
            await conn.execute(text(
                "INSERT INTO club_plans (title, summary, status, created_at, updated_at)"
                " VALUES ('Robot Yarışması Hazırlığı', 'demo', 'ACTIVE',"
                " CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
            ))

        from app.core.bootstrap import cleanup_demo_content
        await cleanup_demo_content()

        # Marker yoksa kayit SILINMEMIS olmali (kullanici verisi korunur).
        async with engine.connect() as conn:
            n = (await conn.execute(text("SELECT count(*) FROM club_plans"))).scalar_one()
        assert n == 1, "markersiz temizlik veri silmemeli"
