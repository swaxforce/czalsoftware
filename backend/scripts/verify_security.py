"""Canli dogrulama: hiz siniri, uye dizini, denetim kaydi, iade tarihi, kismi iade.

Gecici SQLite dosyasi kullanir; repoya dokunmaz.
Calistirma:  python -m scripts.verify_security
"""
import asyncio
import os
import sys
import uuid

os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./.verify_security.db"
# Hiz sinirini acikca aciyoruz: SQLite'da varsayilan kapalidir.
os.environ["RATE_LIMIT_ENABLED"] = "true"
os.environ["LOGIN_RATE_LIMIT"] = "5/minute"
os.environ["REGISTER_RATE_LIMIT"] = "5/minute"
os.environ["BOOTSTRAP_ADMIN_PASSWORD"] = f"Verify-{uuid.uuid4().hex[:10]}!1"
# E-posta veya sifre bossa bootstrap admin hesabi OLUSMAZ (bkz. bootstrap.py).
os.environ["BOOTSTRAP_ADMIN_EMAIL"] = "verify-admin@example.com"

from httpx import ASGITransport, AsyncClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.core import bootstrap, config as config_module  # noqa: E402
from app.db.session import engine, init_db  # noqa: E402
from app.main import app  # noqa: E402

PASSED: list[str] = []
FAILED: list[str] = []


def check(name: str, ok: bool, extra: str = "") -> None:
    (PASSED if ok else FAILED).append(name)
    print(f"{'PASS' if ok else 'FAIL'} · {name}{(' — ' + extra) if extra else ''}")


async def promote(username: str, role: str) -> None:
    async with engine.begin() as conn:
        await conn.execute(
            text("UPDATE users SET role = :r, active = true WHERE username = :u"),
            {"r": role, "u": username},
        )


async def login(client: AsyncClient, username: str) -> dict:
    r = await client.post(
        "/api/v1/auth/login",
        data={"username": username, "password": os.environ["BOOTSTRAP_ADMIN_PASSWORD"]},
    )
    if "access_token" not in r.json():
        raise SystemExit(f"Login basarisiz ({r.status_code}): {r.text[:300]}")
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


async def main() -> int:
    config_module.get_settings.cache_clear()
    await init_db()
    # Kalici admin hesabi lifespan'da olusur; ASGITransport lifespan'i
    # calistirmadigi icin burada elle olusturuyoruz.
    await bootstrap.ensure_bootstrap_admin()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://verify") as client:
        # 1) Admin bootstrap + uye dizini
        admin_headers = await login(client, os.environ.get("BOOTSTRAP_ADMIN_USERNAME", "Admin"))
        me = await client.get("/api/v1/auth/me", headers=admin_headers)
        check("Admin girisi", me.status_code == 200, me.text[:120])

        junior_pw = "JuniorVerify123!"
        reg = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "verifyjunior", "email": "verifyjunior@example.com",
                "password": junior_pw, "full_name": "Verify Junior",
            },
        )
        check("Uye kaydi (pasif)", reg.status_code == 201, reg.text[:120])
        await promote("verifyjunior", "junior")

        jr = await client.post(
            "/api/v1/auth/login",
            data={"username": "verifyjunior", "password": junior_pw},
        )
        junior_headers = {"Authorization": f"Bearer {jr.json()['access_token']}"}
        refresh_token = jr.json()["refresh_token"]

        directory = await client.get("/api/v1/auth/directory", headers=junior_headers)
        check("Uye dizini herkese acik", directory.status_code == 200)
        check("Dizinde e-posta sizmiyor", "verifyjunior@example.com" not in directory.text)

        # 3) Pasif hesapla refresh reddedilmeli
        await client.put(
            f"/api/v1/auth/users/{reg.json()['id']}",
            json={"active": False},
            headers=admin_headers,
        )
        bad_refresh = await client.post(
            "/api/v1/auth/refresh", json={"refresh_token": refresh_token}
        )
        check("Pasif hesap refresh ile geri donemez", bad_refresh.status_code == 401,
              f"kod: {bad_refresh.status_code}")
        await client.put(
            f"/api/v1/auth/users/{reg.json()['id']}",
            json={"active": True},
            headers=admin_headers,
        )

        # 4) Zimmet iade tarihi + kismi iade + dusuk stok ucu
        item = await client.post(
            "/api/v1/items",
            json={"name": "Verify Kamera", "quantity": 3, "min_quantity": 5},
            headers=admin_headers,
        )
        item_id = item.json()["id"]
        low = await client.get("/api/v1/items/low-stock", headers=junior_headers)
        check("Dusuk stok ucu calisiyor",
              low.status_code == 200 and any(x["id"] == item_id for x in low.json()))

        assignment = await client.post(
            f"/api/v1/assignments/items/{item_id}",
            json={"user_id": reg.json()["id"], "quantity": 2, "due_date": "2026-01-15"},
            headers=admin_headers,
        )
        check("Zimmet iade tarihi saklaniyor",
              assignment.status_code == 201 and assignment.json()["due_date"] == "2026-01-15",
              assignment.text[:120])
        a_id = assignment.json()["id"]
        partial = await client.post(
            f"/api/v1/assignments/{a_id}/return", json={"quantity": 1}, headers=admin_headers
        )
        check("Kismi iade kaydi acik kaliyor",
              partial.status_code == 200
              and partial.json()["returned_quantity"] == 1
              and partial.json()["returned_at"] is None,
              partial.text[:160])
        full = await client.post(
            f"/api/v1/assignments/{a_id}/return", json={}, headers=admin_headers
        )
        check("Tam iade kaydi kapatiyor",
              full.status_code == 200 and bool(full.json()["returned_at"]), full.text[:160])

        # 5) CSV korumalari
        csv = await client.get("/api/v1/exports/inventory.csv", headers=junior_headers)
        check("Envanter CSV junior'a acik", csv.status_code == 200)
        members_csv = await client.get("/api/v1/exports/members.csv", headers=junior_headers)
        check("Uye CSV'si junior'a kapali", members_csv.status_code == 403,
              f"kod: {members_csv.status_code}")

        # 6) Denetim kaydi
        logs = await client.get("/api/v1/audit-logs?limit=200", headers=admin_headers)
        actions = {row["action"] for row in logs.json()}
        check("Denetim kaydi staff'a acik", logs.status_code == 200)
        check("Zimmet/iade/pasifleme kayitlari denetimde",
              {"assignment.created", "user.deactivated"} <= actions,
              f"bulunan: {sorted(actions)}")
        junior_logs = await client.get("/api/v1/audit-logs", headers=junior_headers)
        check("Denetim kaydi junior'a kapali", junior_logs.status_code == 403)

        # 7) Hiz siniri EN SON denenir: 5/dk limiti tum login'leri kapsar.
        codes = []
        for _ in range(8):
            r = await client.post(
                "/api/v1/auth/login",
                data={"username": "yok-boyle-biri", "password": "WrongPass123"},
            )
            codes.append(r.status_code)
        check("Giris hiz siniri 429 donduruyor", 429 in codes, f"kodlar: {codes}")

    print(f"\n{len(PASSED)}/{len(PASSED) + len(FAILED)} kontrol gecti.")
    if FAILED:
        print("Basarisiz:", ", ".join(FAILED))
    return 1 if FAILED else 0


if __name__ == "__main__":
    try:
        sys.exit(asyncio.run(main()))
    finally:
        if os.path.exists(".verify_security.db"):
            os.remove(".verify_security.db")

