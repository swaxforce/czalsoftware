# KLUP → Oracle Cloud Always Free Deployment

Bu proje için **cold start'ı tamamen kaldıran** $0 maliyetli deployment yönergesidir.
FastAPI backend, Neon PostgreSQL ve React frontend aynen korunur; sadece deployment
platformu değişir (Render → Oracle Cloud Always Free VM).

**Kod değişikliği yok.** Sadece deployment platformu değişti.

---

## Nasıl çalışır

```text
+-------------------------------+
| Oracle VM (Always Free, 7/24) |
| docker run klup-backend       |
| uvicorn :8000 (uyku YOK)      |
| DB: Neon PostgreSQL (dışarıda)|
+-------------------------------+
```

- Backend: **her zaman çalışır** (uyku yok → giriş anında açılır, bekleme yok)
- Database: Neon PostgreSQL (dışarıda, değişmedi)
- Frontend: aynen (Vercel/Cloudflare Pages veya mevcut yerinde; `VITE_API_URL` VM adresine çevrilir)

Bu klasördeki dosyalar:

| Dosya | Nerede çalışır | Ne yapar |
|---|---|---|
| `setup.sh` | VM üzerinde (Ubuntu bash) | Docker kur → repo klonla/pull → build → run → health check |
| `deploy.ps1` | Windows PC'nizde (PowerShell) | `.env` üret → scp ile VM'ye kopyala → `setup.sh`'yi ssh ile çalıştır |
| `.env.example` | Referans | `/tmp/klup.env` şablonu (gerçek sır yazmayın) |

---

## ADIM 1 — Oracle Cloud hesabı

1. [cloud.oracle.com](https://cloud.oracle.com) → `Start for Free`
2. Ücretsiz hesap oluşturun.
3. Always Free kapsamında: AMD `VM.Standard.E2.1.Micro` (1 OCPU, 1 GB RAM) — bu proje için yeterli
   (ARM `A1.Flex` bulursanız o da olur).

---

## ADIM 2 — VM oluştur

1. Menü → `Compute` → `Instances` → `Create instance`
2. Image: **Ubuntu 22.04** (Canonical)
3. Shape: **AMD `VM.Standard.E2.1.Micro` + Always Free** işaretli olduğundan emin olun
4. Networking: varsayılan VCN (sonradan güvenlik listesine 8000/TCP eklenir, ADIM 4)
5. SSH: yeni key üretin, özel anahtarı PC'nize indirin (örn. `C:\keys\oracle.pem`)
6. `Create` → **public IP'yi not edin** (örn. `123.45.67.89`)

> Ubuntu imajında SSH kullanıcısı **`ubuntu`**'dur (`opc` değil).

---

## ADIM 3 — Deploy (Windows PC'nizden, tek komut)

PowerShell'i bu klasörde açın, ortam değişkenlerini tanımlayın
(değerleri mevcut Render dashboard → Environment'tan alın, buraya yazmayın):

```powershell
$env:KLUP_VM_IP = "123.45.67.89"
$env:KLUP_SSH_KEY = "C:\keys\oracle.pem"
$env:KLUP_DATABASE_URL = "postgresql+psycopg://kullanici:sifre@ep-xxx.neon.tech/klup_envanter?sslmode=require"
$env:KLUP_SECRET_KEY = "uzun-rastgele-deger"
$env:KLUP_CORS_ORIGINS = '["http://123.45.67.89:8000","http://localhost:5173"]'
# İlk kurulumda admin oluşması için (opsiyonel ama önerilir):
$env:KLUP_ADMIN_USER = "Admin"
$env:KLUP_ADMIN_EMAIL = "admin@ornek.com"
$env:KLUP_ADMIN_PASS = "guclu-sifre"
$env:KLUP_ADMIN_FULL_NAME = "Site Yöneticisi"

.\deploy.ps1
```

Script şunu yapar: `/tmp/klup.env` üretir → VM'ye kopyalar → `setup.sh`'yi
ssh ile çalıştırır (Docker kurulumu, `git clone`, `docker build`, `--restart unless-stopped`
ile `docker run`, `/health` kontrolü). Migration (`alembic upgrade head`) imajın
CMD'sinde otomatik çalışır.

Doğrulama:

```powershell
curl http://123.45.67.89:8000/health   # {"status":"ok"} beklenir
```

---

## ADIM 4 — Güvenlik duvarı (port 8000)

VM'ye tarayıcıdan erişim için iki yerde izin gerekir:

1. **Oracle Cloud → VCN → Security List → Ingress**: `0.0.0.0/0`, TCP, port `8000` ekleyin.
2. **VM içi iptables** (Ubuntu imajı girişi kapatır):
   `ssh -i C:\keys\oracle.pem ubuntu@<VM-IP> "sudo iptables -I INPUT -p tcp --dport 8000 -j ACCEPT && sudo netfilter-persistent save"` (yoksa `sudo apt install -y iptables-persistent`).

---

## ADIM 5 — Frontend'i VM'ye bağla

Frontend nerede hosted ise `VITE_API_URL`'i VM adresine çevirip yeniden deploy edin:

```text
VITE_API_URL=http://123.45.67.89:8000
```

(Alan adı + HTTPS'e geçince `https://api.siteniz` yazılır.)

---

## Güncelleme

Kodu push'ladıktan sonra aynı komut yeterli: `.\deploy.ps1`
(VM'de `git pull` + rebuild + restart + health check otomatik yapılır.)

## Rollback

Oracle'da sorun çıkarsa Render yayını aynen duruyorsa oraya dönülür;
kod değişikliği yapılmadığı için iki platform birbirini etkilemez.
