"""Uçtan uca duman testi (deploy sonrası doğrulama için).

Kullanım (lokal):
  cd backend && $env:PYTHONPATH='.'; python scripts/smoke.py --base http://127.0.0.1:8000 --bootstrap <bootstrap_password>
Kullanım (canlı):
  python scripts/smoke.py --base https://<render-url> --bootstrap <bootstrap_password>

Not: Bootstrap yöneticisi yalnızca kullanıcı tablosu boşken giriş yapabilir.
Tabloda kullanıcı varsa --admin/--admin-pass ile mevcut bir yönetici ver.
"""
import argparse
import asyncio
import sys
import time

import httpx


PASS, FAIL = "\033[32mOK\033[0m", "\033[31mHATA\033[0m"
results = []


def check(name: str, ok: bool, detail: str = ""):
    results.append(ok)
    print(f"  [{PASS if ok else FAIL}] {name} {('-> ' + detail) if detail and not ok else ''}")


async def call(client, method, path, token=None, json=None, form=None, expect=None):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    r = await client.request(method, path, headers=headers, json=json, data=form)
    if expect is not None and r.status_code != expect:
        print(f"     !! {method} {path} -> {r.status_code} (beklenen {expect}) {r.text[:200]}")
    try:
        return r.status_code, r.json()
    except ValueError:
        return r.status_code, r.text


async def main(base: str, bootstrap: str | None, admin_user: str, admin_pass: str):
    suffix = str(int(time.time()))[-6:]
    async with httpx.AsyncClient(base_url=base, timeout=30) as client:
        print(f"\n=== {base} ===\n")

        # 1) Sağlık kontrolü
        status, body = await call(client, "GET", "/health")
        check("health", status == 200, str(body))

        # 2) Yönetici girişi: bootstrap -> yoksa mevcut admin
        tok_a = None
        if bootstrap:
            status, body = await call(client, "POST", "/api/v1/auth/login",
                                      form={"username": admin_user, "password": bootstrap})
            check("bootstrap admin girişi", status == 200, str(body)[:160])
            tok_a = body.get("access_token") if status == 200 else None
        if not tok_a:
            status, body = await call(client, "POST", "/api/v1/auth/login",
                                      form={"username": admin_user, "password": admin_pass})
            check("admin girişi (mevcut hesap)", status == 200, str(body)[:160])
            tok_a = body.get("access_token") if status == 200 else None
        if not tok_a:
            print("\nYönetici token alınamadı, kalan testler atlanıyor.")
            return
        tok_a = body["access_token"]

        # 3) Kullanıcılar: junior kayıt -> admin onaylar -> junior giriş yapar
        status, body = await call(client, "POST", "/api/v1/auth/register", json={
            "username": f"smoke_junior_{suffix}", "email": f"smoke_j_{suffix}@test.com",
            "password": "StrongPass123"})
        check("kayıt (junior)", status == 201, str(body)[:160])
        jun_id = body.get("id")
        status, body = await call(client, "POST", "/api/v1/auth/login",
                                  form={"username": f"smoke_junior_{suffix}", "password": "StrongPass123"})
        check("onay öncesi giriş engeli", status in (401, 403), f"{status} {str(body)[:120]}")
        status, body = await call(client, "POST", f"/api/v1/auth/users/{jun_id}/approve", tok_a)
        check("onayla (admin)", status == 200, str(body)[:160])
        status, body = await call(client, "POST", "/api/v1/auth/login",
                                  form={"username": f"smoke_junior_{suffix}", "password": "StrongPass123"})
        check("onay sonrası giriş", status == 200, str(body)[:160])
        tok_j = body["access_token"]
        status, body = await call(client, "GET", "/api/v1/auth/me", tok_j)
        check("/auth/me rolü", status == 200 and body.get("role") == "junior", str(body)[:160])


        # 3b) İkinci kullanıcı (atama hedefi): admin oluşturur
        status, body = await call(client, "POST", "/api/v1/auth/users", tok_a, {
            "username": f"smoke_senior_{suffix}", "email": f"smoke_s_{suffix}@test.com",
            "password": "StrongPass123", "role": "senior"})
        check("kullanıcı oluştur (admin)", status in (201, 409), str(body)[:160])
        uid_b = body.get("id")
        status, body = await call(client, "GET", "/api/v1/auth/users?active=true", tok_a)
        check("aktif kullanıcı listesi (admin)", status == 200 and isinstance(body, list), str(body)[:160])

        # 4) Envanter: kategori + kalem + detay + düzenleme
        status, body = await call(client, "GET", "/api/v1/categories", tok_a)
        check("kategoriler listesi", status == 200, str(body)[:120])
        status, body = await call(client, "POST", "/api/v1/categories", tok_a,
                                  {"name": f"Smoke Kat {suffix}"})
        check("kategori oluştur", status == 201, str(body)[:160])
        cat_id = body.get("id")
        status, body = await call(client, "POST", "/api/v1/items", tok_a,
                                  {"name": f"Smoke Lens {suffix}", "quantity": 3,
                                   "category_id": cat_id, "serial_number": f"SMK-{suffix}"})
        check("kalem oluştur (stok 3)", status == 201, str(body)[:200])
        item_id = body.get("id")
        status, body = await call(client, "GET", f"/api/v1/items/{item_id}", tok_a)
        check("kalem detay (id ile tekil)", status == 200 and body.get("id") == item_id, str(body)[:160])
        status, body = await call(client, "PUT", f"/api/v1/items/{item_id}", tok_a,
                                  json={"quantity": 4, "description": "düzenlendi"})
        check("kalem düzenle (admin)", status == 200 and body.get("quantity") == 4, str(body)[:160])

        # 5) Atama + iade (body gonderilmeden) + stok hareketi
        status, body = await call(client, "POST", f"/api/v1/assignments/items/{item_id}", tok_a,
                                  {"user_id": uid_b, "quantity": 1})
        check("atama oluştur (senior)", status == 201, str(body)[:160])
        asg_id = body.get("id")
        status, body = await call(client, "POST", f"/api/v1/assignments/{asg_id}/return", tok_a)
        check("iade (body gonderilmeden)", status == 200, str(body)[:140])
        # Not: zimmet atama/iade stok hareketi yazmaz (ayrı sistemler);
        # stok hareketi manuel giris/cikis ile kayit altina alinir.
        status, body = await call(client, "POST", f"/api/v1/stock-movements/items/{item_id}", tok_a,
                                  {"movement_type": "stock_in", "quantity": 2,
                                   "reason": "smoke stok girişi"})
        check("stok hareketi kaydı (senior)", status == 201, str(body)[:140])
        status, body = await call(client, "GET", f"/api/v1/stock-movements?item_id={item_id}", tok_a)
        check("stok hareketleri listesi", status == 200 and len(body or []) >= 1, str(body)[:140])

        # 5b) Geçmişi olan kalemi silmek 409 dönmeli (500 değil)
        status, body = await call(client, "DELETE", f"/api/v1/items/{item_id}", tok_a)
        check("geçmişli kalem silme -> 409", status == 409, str(body)[:140])
        status, body = await call(client, "POST", f"/api/v1/items/{item_id}/deactivate", tok_a)
        check("kalemi pasife al", status == 200 and body.get("status") == "retired", str(body)[:140])

        # 6) İçerik: yönetim listesi + taslak + yayın + herkese görünürlük
        #     (yönetim listesi GET /announcements/manage, yaratıcı POST /announcements)
        status, body = await call(client, "GET", "/api/v1/announcements/manage", tok_a)
        check("duyuru yönetim listesi (admin)", status == 200, str(body)[:120])
        status, body = await call(client, "POST", "/api/v1/announcements", tok_a,
                                  {"title": "Test duyurusu", "summary": "özet",
                                   "content": "içerik", "date": "2026-09-27", "status": "draft"})
        check("taslak duyuru oluştur (admin)", status == 201, str(body)[:200])
        ann_id = body.get("id")
        status, body = await call(client, "GET", "/api/v1/announcements", tok_j)
        check("taslak junior için görünmez", ann_id not in [a["id"] for a in body], str(body)[:120])
        status, body = await call(client, "PUT", f"/api/v1/announcements/{ann_id}", tok_a,
                                  {"status": "published"})
        check("duyuruyu yayınla", status == 200 and body.get("status") == "published", str(body)[:120])
        status, body = await call(client, "GET", "/api/v1/announcements", tok_j)
        check("yayınlanan duyuru junior için görünür",
              status == 200 and ann_id in [a["id"] for a in body], str(body)[:120])

        # 7) Rol kısıtı: junior yazamaz
        status, body = await call(client, "POST", "/api/v1/items", tok_j, {"name": "junior kalemi"})
        check("junior kalem oluşturamaz", status == 403, str(body)[:120])
        status, body = await call(client, "GET", "/api/v1/audit-logs", tok_j)
        check("junior denetim göremez", status == 403, str(body)[:120])

        # 8) Kod arşivi + özet
        status, body = await call(client, "POST", "/api/v1/code-archive", tok_a,
                                  {"title": "smoke repo", "description": "smoke test depo kaydı",
                                   "repository_url": "https://github.com/x/y",
                                   "language": "Python", "version": "1.0.0", "published": True})
        check("kod arşivi kaydı (admin)", status == 201, str(body)[:160])
        status, body = await call(client, "GET", "/api/v1/code-archive", tok_j)
        check("kod arşivi junior'a açık", status == 200, str(body)[:120])
        status, body = await call(client, "GET", "/api/v1/code-archive")
        check("kod arşivi oturumsuz kapalı", status in (401, 403), str(body)[:120])

        # Kulüp çeşitlilik: planlar (üyeye özel) + ekip panosu (görev/ilerleme/duyuru)
        status, body = await call(client, "GET", "/api/v1/plans")
        check("planlar oturumsuz kapalı", status in (401, 403), str(body)[:160])
        status, body = await call(client, "GET", "/api/v1/plans", tok_j)
        check("planlar uyeye acik", status == 200 and isinstance(body, list), str(body)[:160])
        status, body = await call(client, "POST", "/api/v1/plans", tok_a,
                                  {"title": f"smoke plan {suffix}", "summary": "smoke test planı",
                                   "start_date": "2026-01-01", "status": "planned"})
        check("plan ekle (admin)", status == 201, str(body)[:160])
        plan_id = body.get("id") if isinstance(body, dict) else None
        if plan_id:
            status, body = await call(client, "DELETE", f"/api/v1/plans/{plan_id}", tok_a)
            check("plan sil (admin onayı)", status == 204, str(body)[:160])

        status, body = await call(client, "POST", "/api/v1/teams", tok_a,
                                  {"name": f"smoke ekip {suffix}", "description": "smoke"})
        check("ekip kur (admin)", status == 201, str(body)[:160])
        team_id = body.get("id") if isinstance(body, dict) else None
        if team_id:
            status, body = await call(client, "POST", f"/api/v1/teams/{team_id}/tasks", tok_a,
                                      {"title": "smoke görev", "due_date": "2026-12-31"})
            check("görev ver (son teslim)", status == 201, str(body)[:160])
            task_id = body.get("id") if isinstance(body, dict) else None
            if task_id:
                status, body = await call(client, "PATCH",
                                          f"/api/v1/teams/{team_id}/tasks/{task_id}",
                                          tok_j, {"progress": 50})
                check("ilerleme paylaş (junior)", status == 200, str(body)[:160])
                status, body = await call(client, "GET", f"/api/v1/teams/{team_id}/messages", tok_j)
                ok = status == 200 and any("ilerleme" in (m.get("content") or "") for m in body)
                check("otomatik akış mesajı", ok, str(body)[:160])
            status, body = await call(client, "POST", f"/api/v1/teams/{team_id}/messages", tok_j,
                                      {"content": "smoke duyuru", "kind": "announcement"})
            check("duyuru kısıtı (junior 403)", status == 403, str(body)[:120])
            status, body = await call(client, "DELETE", f"/api/v1/teams/{team_id}", tok_a)
            check("ekip sil (admin onayı)", status == 204, str(body)[:160])

        status, body = await call(client, "POST", "/api/v1/auth/logout", tok_j)
        check("logout (backend JWT stateless)", status in (200, 204, 405), str(body)[:120])

    print(f"\n=== SONUÇ: {sum(results)}/{len(results)} başarılı ===")
    if sum(results) != len(results):
        sys.exit(1)


parser = argparse.ArgumentParser()
parser.add_argument("--base", default="http://127.0.0.1:8000")
parser.add_argument("--bootstrap", default=None, help="bootstrap yönetici şifresi (tablo boşken)")
parser.add_argument("--admin", default="admin")
parser.add_argument("--admin-pass", default="StrongPass123")
args = parser.parse_args()
asyncio.run(main(args.base, args.bootstrap, args.admin, args.admin_pass))
