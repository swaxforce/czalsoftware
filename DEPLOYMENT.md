# Ücretsiz yayınlama

Önerilen yapı:

- Frontend: Cloudflare Pages veya Vercel
- Backend: Render Free Web Service
- Veritabanı: Render Free PostgreSQL, Neon veya Supabase

## Render ile backend

1. Projeyi GitHub'a push edin.
2. Render'da **New > Blueprint** seçin.
3. Repository'yi seçin ve kökteki `render.yaml` dosyasını kullandırın.
4. Oluşan API adresini not edin.
5. Render dashboard'da `CORS_ORIGINS` değerini gerçek frontend adresiyle değiştirin.

### İki site: `czal-software` ve `czal-stok`

`render.yaml` üç servis tanımlar: API (`klup-envanter-api`), ana site
(`czal-software`) ve stok sitesi (`czal-stok`). İki site de ücretsiz statik
sitedir; aynı API'yi ve aynı üye hesaplarını kullanır, veri taşınmaz.

Dosya `main`'e girince Blueprint yeni servisi kendisi açar. Otomatik senkron
kapalıysa Render'da **Blueprints > (bu depo) > Manual sync** deyin. Sonra
`czal-stok` servisinin adresine bakın: `czal-stok.onrender.com` değilse yeni
adresi `render.yaml` (`VITE_STOK_SITE_URL`, `CORS_ORIGINS`) ve
`backend/app/core/config.py` içine yazın.

### Alembic migration (unutulursa site "no such column" ile açılır)

Backend **Docker** ile kurulduğu için migration'ı `backend/Dockerfile` içindeki
CMD otomatik olarak **her deploy'da** çalıştırır:

```bash
alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} ...
```

Bu yüzden normalde dashboard'dan hiçbir şey yapmanız gerekmez (ve
`render.yaml`'a `dockerCommand` **eklemeyin** — Render onu shell sanıp
status 127 verir, aşağıda açıklanıyor). Elle doğrulamak veya migration'ı ayrı
çalıştırmak isterseniz **Render → backend servisi → Shell**:

```bash
cd backend
alembic upgrade head
alembic current     # beklenen: `alembic heads` ile aynı
```

> **Sonuç beklenmeyen bir sürüm çıkarsa** şemayı elle yamalamayın; önce
> `alembic history` ile başlangıç revizyonunu kontrol edin. Depoda tek head
> vardır (`k7l8m9n0o1p2`), doğru veritabanı Render/Neon PostgreSQL'idir —
> yerel SQLite'a `alembic upgrade head` çalıştırmak eski bir migration ile
> çakışır.

`team_members` tablosu ve `chat_messages.pinned_until` sütunu bu adımla oluşur;
migration çalışmazsa üye ekleme ve sabit mesaj sessizce bozulur.

### Deploy sonrası doğrulama

```bash
curl https://<RENDER-ADRESI>/health
curl https://<RENDER-ADRESI>/api/v1/showroom/models
```

İkincisi `{"models":["toycar","helmet","avocado","boombox"]}` dönmeli.
Aralık boşsa veya 503 alıyorsanız backend henüz migration'ı bitirmemiştir
(ilk istek 30-60 sn sürebilir). Vitrin tarayıcıda "Model yüklenemedi" diyorsa
**önce `/api/v1/showroom/models` adresini elle açın**: sorun model dosyası
değil, backend'in ayakta olmamasıdır.

### E-posta: Render ücretsiz planda Gmail ÇALIŞMAZ (ücretsiz çözüm: Resend)

Render ücretsiz planda **SMTP çıkışını engelliyor**. Gmail'e bağlanma denemesi
şu hatayla biter:

```text
OSError: [Errno 101] Network is unreachable
```

Bu bir **parola hatası değildir** (parola hatası SMTP 535'tir ve `login`
aşamasında oluşur). Burada bağlantı **kimlik doğrulamadan önce**, ağ
katmanında kesiliyor; bu yüzden parolayı defalarca değiştirmek işe yaramaz.
Kod bu iki durumu `SmtpUnreachable` ile ayırır.

**Çözüm (ücretsiz, kredi kartı gerekmez): Resend**

Resend HTTP API kullandığı için Render'ın açık bıraktığı HTTPS (443)
portundan gider — SMTP portlarının engellenmesi onu etkilemez.

1. <https://resend.com> → ücretsiz kayıt (3.000 e-posta/ay).
2. **Domains → Add Domain** → alan adınızı ekleyin (örn. `czalsoftware.com`)
   ve verilen DNS kayıtlarını yayıncınıza ekleyin.
3. **API Keys → Create API Key** → `re_...` değerini kopyalayın.
4. Render → backend servisi → **Environment** → iki değişken:

   | Değişken | Değer |
   | --- | --- |
   | `RESEND_API_KEY` | `re_...` |
   | `RESEND_FROM` | `KLUP <onay@alan-adiniz>` |

5. **Save & Deploy**.

`RESEND_API_KEY` dolduğunda uygulama SMTP'ye **hiç bağlanmaz**; Gmail parolası
gerekmez. Doğrulamak için: Yönetim → E-posta testi.

Alternatif (SMTP): yalnız ücretli Render planında veya SMTP'yi engellemeyen
bir platformda `SMTP_USER` + `SMTP_PASSWORD` (Gmail'de 16 haneli **uygulama
parolası**, hesap şifresi değil) yeterlidir.

E-posta hiç yapılandırılmamışsa uygulama **sorunsuz açılır**; yalnız "şifremi
unuttum" e-postası gönderilmez ve arayüz bunu kullanıcıya söyler.

### Deploy logunda `sh: 1: ... not found` (status 127)

`render.yaml` içinde `dockerCommand` **yazmayın**. Render bunu shell değil tek
bir çalıştırılabilir sanıp şu hatayı verir:

```text
sh: 1: alembic upgrade head && exec uvicorn ...: not found
==> Exited with status 127
```

Backend Docker ile kurulduğu için **ek başlangıç komutu gerekmez**:
`backend/Dockerfile` içindeki CMD zaten `alembic upgrade head && uvicorn ...`
çalıştırır. Migration her deploy'da otomatik yapılır.

### Deploy logunda `ModuleNotFoundError: No module named 'httpx'`

Vitrin model proxy'si `httpx` kullanır; bu paket `requirements.txt` içinde
YOKSA backend import sırasında çöker ve Render "Exited with status 1" ile
deploy'u düşürür. `backend/requirements.txt` içinde `httpx` satırı
bulunmalıdır. Elle doğrulama:

```powershell
Select-String -Path backend/requirements.txt -Pattern '^httpx'
```

Render Free servisleri uzun süre istek gelmezse uykuya geçebilir. İlk istekte soğuk başlangıç gecikmesi normaldir. Dosya sistemi kalıcı değildir; kullanıcı yüklemeleri için ayrıca object storage kullanılmalıdır.

### CORS ayarı (en sık görülen hata)

Tarayıcıda `No 'Access-Control-Allow-Origin' header is present` hatası görüyorsan
backend, frontend adresini tanımıyor demektir. Çözüm:

- `CORS_ORIGINS` env var'ına frontend adresini ekleyin (virgülle birden fazla adres yazılabilir):

```text
CORS_ORIGINS=https://klup-frontend.keremberkboy2.workers.dev,http://localhost:5173
```

- Ek olarak backend, `CORS_ORIGIN_REGEX` sayesinde **yalnızca kendi** Cloudflare
  adresini (`https://klup-frontend.keremberkboy2.workers.dev`) ve `localhost`
  adreslerini kabul eder. Genel `*.workers.dev` / `*.github.io` kalıpları
  bilerek kullanılmaz; başka bir domain eklemek isterseniz `CORS_ORIGINS`
  env var'ına yazmanız yeterlidir.
- CORS değişikliğinden sonra Render'da servisi **Manual Deploy > Deploy latest commit**
  ile yeniden başlatın (env var değişikliği tek başına eski süreci güncellemez).

### Güvenlik (bu depoda uygulanan kurallar)

| Konu | Durum |
| --- | --- |
| `SECRET_KEY` | Postgres'te varsayılan değerle **açılış reddedilir**; Render'dan `generateValue: true` gelir. |
| Giriş/kayıt hız sınırı | `slowapi`: IP başına `LOGIN_RATE_LIMIT` (varsayılan 30/dk) ve `REGISTER_RATE_LIMIT` (10/dk). Lokal SQLite'da otomatik kapalı. |
| Rol yükseltme | Senior rol/şifre/aktiflik değiştiremez, admin hesabına dokunamaz; son aktif admin pasifleştirilemez. |
| Üye listesi | `GET /api/v1/exports/members.csv` yalnızca staff; hücreler Excel formül enjeksiyonuna karşı korunur. |
| Üye dizini | `GET /api/v1/auth/directory` herkese açık ama **e-posta/telefon/kullanıcı adı içermez**. |
| Stok bütünlüğü | `PUT /items/{id}` miktarı değiştiremez; miktar yalnızca `/stock-movements` ile oynanır. |
| Denetim kaydı | Onay/red, rol değişikliği, pasifleştirme, zimmet ve iade `AuditLog`'a yazılır; ekranda **Yönetim > Denetim kaydı**. |
| Hata sızıntısı | 500 yanıtlarında ve `/ready` çıktısında iç hata metni dışarı verilmez. |
| Kapteyner | Backend `appuser`, frontend `nginx` kullanıcısı ile root olmadan çalışır. |
| CI | `.github/workflows/ci.yml`: her push'ta `pytest` + `npm run build`. |

- Testler: `cd backend && pip install -r requirements-dev.txt && python -m pytest -q`
- Canlı güvenlik duman testi: `python -m scripts.verify_security` (geçici SQLite kullanır, siler)


### Yeni modüller (chat, ödünç, bakım, harita)

| Modül | Davranış |
| --- | --- |
| 💬 Sohbet | Kulüp geneli + her ekip için ayrı oda. Mesajlar **her pazartesi 00:00'da (UTC) otomatik silinir**; arayüzdeki geri sayım sıradaki pazartesiye işaret eder. Ekip odasına yalnız o ekibe atanmış üyeler ve staff yazabilir. Admin her odayı temizleyebilir. |
| 🎒 Ödünç talepleri | Üye stoktaki ürünü ister → senior/admin onaylar (onayda stok düşer, zimmet açılır) veya gerekçeyle reddeder. Üye kendi talebini iptal edebilir. |
| 🔧 Bakım günlüğü | Arıza kaydı açılınca ürün "bakımda" durumuna geçer (zimmetlenemez). Bakım bitince ürün otomatik kullanılabilir olur. |
| 🗺️ Oda haritası | Konumlar SVG haritaya yerleştirilir; dolap tıklanınca raflar ve içindeki ürünler görünür. |
| 📊 Pano istatistikleri | Kategori dağılımı, en çok zimmetlenenler, aylık stok hareketi (harici grafik kütüphanesi yok). |
| 📜 Kaydırma animasyonu | `IntersectionObserver` ile kutu kutu belirir; **Ayarlar > Animasyonlar** kapalıysa veya `prefers-reduced-motion` açıksa devre dışı. |

İlk açılışta tablolar boşsa örnek içerik (3 plan, 2 ekip, 4 konum, 2 sohbet mesajı) otomatik eklenir.

### Kalıcı admin hesabı (bootstrap)

Backend her açılışta, aşağıdaki env değerlerine göre admin hesabının var
olduğundan emin olur (yoksa oluşturur, varsa rolünü `admin` + `active=true` yapar):

```text
BOOTSTRAP_ADMIN_USERNAME=Admin
BOOTSTRAP_ADMIN_EMAIL=<kendi e-postan, Render dashboard'a girilecek>
BOOTSTRAP_ADMIN_PASSWORD=<Render dashboard'a girilecek, repoya yazılmaz>
BOOTSTRAP_ADMIN_FULL_NAME=Site Yöneticisi
```

- E-posta ve şifrenin kodda varsayılanı **yoktur** (ikisi de boş). Biri bile boşsa
  hesap oluşturulmaz/atlanır. İkisini de **Render dashboard > Environment**
  üzerinden girin — kişisel e-postan GitHub'a düşmez.
- Şifreyi unuttuysanız giriş ekranındaki "Şifremi unuttum" bağlantısını kullanın.
- Yöneticiyi değiştirmek için yeni hesabı panelden yönetici yapıp `BOOTSTRAP_ADMIN_EMAIL`
  değerine onun mailini yazın; eski hesabın kurucu koruması kalkar.
- Güvenlik için panelde **Ayarlar > Şifre değiştir** ile kendi şifrenizi belirleyin.

### Teşhis: `/ready` endpoint'i

Deploy bittikten sonra tarayıcıdan şu adresi açın:

```text
https://<RENDER-ADRESI>/ready
```

- `{"status":"ready", ...}` → veritabanı ve tablolar hazır.
- `{"status":"not_ready", "detail":"..."}` → veritabanı bağlantısı sorunlu.
- `bootstrap_admin` alanı admin hesabının durumunu söyler:
  - `olusturuldu: <kullanici>` → admin bu açılışta oluşturuldu.
  - `hazir: <kullanici>` → admin zaten vardı.
  - `atlandi: ...` → `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD`
    env değişkenlerinden biri boş; Render dashboard'dan girin.
  - `hata: ...` → veritabanı hatası; Render loglarına bakın.

Giriş yaparken `401 Unauthorized` alıyorsanız bu alanı **mutlaka** kontrol edin;
admin hesabı oluşmamışsa giriş yapılamaz.

### Roller

| Rol | Yetki |
| --- | --- |
| `admin` | Tüm sistem yönetimi, kullanıcı/rol atama |
| `senior` | Envanter, zimmet, içerik ekleme-düzenleme (eski adı `yetkili`) |
| `junior` | Görüntüleme, arama, filtreleme (eski adı `çömez`) |

### Ekip sohbeti, üyelik ve mesaj sabitleme

**Üyelik artık açıkça tutulur.** Daha önce üyelik "kim görev aldı / kim
mesaj yazdı" diye *dolaylı* hesaplanıyordu; bu yüzden "yalnızca o ekipteki
kişiler görsün" kuralı hiçbir zaman garanti edilemiyordu (sohbete bir kez
yazan herkes kendini üye yapabiliyordu). Artık `team_members` tablosu var.

| İşlem | junior | senior | admin |
| --- | --- | --- | --- |
| Ekip sohbetini **görmek/yazmak** | yalnız üye olduğu ekipte | tüm ekipler | tüm ekipler |
| Ekip **üyesi ekleme/çıkarma** | ✗ | ✓ | ✓ |
| Ekip **adını/açıklamasını** değiştirme | ✗ | ✓ | ✓ |
| Mesaj **sabitleme** (kendi mesajı) | ✓ | ✓ | ✓ |
| Mesaj **sabitleme** (başkasının) | ✗ | ✓ | ✓ |
| Mesaj **düzenleme/silme** (kendi) | ✓ | ✓ | ✓ |
| Mesaj **düzenleme/silme** (başkasının) | ✗ | ✓ | ✓ |
| Sohbeti **toplu temizleme** | ✗ | ✗ | ✓ |

Yönetim (admin/senior): **Ekip panosu → ekip seç → "Ekip üyesi ekle"**.

**Mesaj sabitleme.** Sohbet her pazartesi 00:00'da temizlenir, ama
sabitlenen mesaj **belirlenen tarihe kadar korunur**:

- Hazır seçenekler: 2 hafta / 1 ay / 2 ay / 3 ay (ya da kaldır).
- API elle de tarih kabul eder (`pinned_until`, ISO 8601).
- Tarih geçince mesaj bir sonraki temizlikte kendiliğinden silinir.
- Admin'in toplu temizliği sabitleri **silmez**.

Sabit mesajlar sohbetin en üstünde 📌 rozetiyle ve altın çerçeveyle
gösterilir; hangi tarihe kadar sabit olduğu üzerine gelince yazar.

**Yanlış mesaj düzeltme.** Kendi mesajını ✏️ ile düzenleyebilir veya 🗑️
ile silebilirsin (düzenlenen mesajda "· düzenlendi" rozeti görünür).
Staff her mesajı düzenleyip silebilir.

### Hoca kullanım akışı

1. **Ekip panosu → + Ekip kur** (ad + kısa açıklama).
2. Ekip seçiliyken **+ Ekip üyesi ekle** → öğrencileri ekle.
3. **+ Görev ver** → sorumlu, son teslim tarihi.
4. Öğrenci **✓ Tamamlandı** düğmesiyle görevi bitirir (görev panodan düşer,
   durumu `done` olarak kaydedilir ve ekip akışına mesaj düşer).
5. Ekip sohbetinden ekibe özel duyuru yaz. Önemliyse 📌 ile sabitle
   (sabit duyuru haftalık temizlikte gitmez).

### Ekip üyeliği / yetki matrisi denetimi

`backend/scripts/audit_permissions.py` tüm uç noktaları tarar ve
admin/senior/junior tablosunu basar — yetkiyi tek tek aramaya gerek yok:

```bash
py backend/scripts/audit_permissions.py
```

Bir uç nokta yanlış yetkiye bağlanırsa hem bu betik hem de
`tests/test_permission_audit.py` kırmızıya döner. Bu denetim
`PATCH /teams/{team_id}` (ekip adı düzenleme) eksikliğini buldu ve
eklendi.

### E-posta (Gmail / SMTP) — mesaj gelmiyorsa

Parola sıfırlama e-postası **yalnızca** SMTP yapılandırılmışsa gider.
Render'da **API servisine** (frontend'e DEĞİL) şu **dört** değişkeni ekleyin:

| Değişken | Değer |
| --- | --- |
| `SMTP_USER` | Gmail adresiniz, ör. `kulup@gmail.com` |
| `SMTP_PASSWORD` | **16 haneli uygulama parolası** (hesap şifresi DEĞİL) |
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `587` |

`SMTP_HOST` ve `SMTP_PORT` için kodda varsayılan değerler vardır; bu
yüzden çoğu durumda **bu ikisini ayarlamanız gerekmez**. Ancak Render'da
`SMTP_HOST` bilerek boş bırakılırsa e-posta bilerek kapanır — bu yüzden
değeri açıkça yazmak en güvenlisidir.

**En sık yapılan hata:** Gmail hesap **şifresi** giriliyor. Gmail şifre
sıfırlamayı/üçüncü taraf uygulama erişimini reddeder. Şunları yapın:

1. Google hesabı → **Güvenlik** → **2 Adımlı Doğrulama**'yı AÇIN.
2. Google Hesabı → **Güvenlik** → **Uygulama parolaları**.
3. "Mail" için yeni bir parola üretin → **16 karakter**, ör. `abcd efgh ijkl mnop`.
   Boşlukları silip **4'lü gruplar hâlinde** girin: `abcdefghijklmnop`.
4. Bu değeri `SMTP_PASSWORD` olarak kaydedin.

**Doğrulama (canlı ortamda tek yer):** Yönetici olarak
**Ayarlar → Test e-postası gönder** düğmesine basın. Bu düğme
`send_mail_detailed()`'ı çağırır ve Gmail'in **gerçek hata metnini**
gösterir — en sık `535 5.7.8 Username and Password not accepted`
(parola yanlış/yetki yok) ve `550 5.7.1` (gönderen adres doğrulanmamış).

**Değişiklikten sonna:** Render'da **Manual Deploy → Deploy latest commit**
ile servisi yeniden başlatın. Env değişikliği tek başına çalışan süreci
güncellemez. Ayrıca Render Free servisleri uykudayken uyanması ~1 dk
sürer; ilk deneme başarısız olursa bir kez daha deneyin.

### Vitrin (3B) modelleri neden sunucudan geliyor?

Modeller Khronos deposundan (`raw.githubusercontent.com`) doğrudan
çekiliyordu; mobil operatör / kurum ağı / VPN kullanıcılarında bu adrese
bağlantı `net::ERR_CONNECTION_RESET` ile **kopuyor** ve vitrin boş
kalıyordu. Artık modeller backend tarafından indirilip disk önbelleğinden
sunulur (`GET /api/v1/showroom/models/<id>`), böylece kullanıcının ağı ne
olursa olsun aynı dosya gelir.

Render Free'da dosya sistemi kalıcı olmadığı için ilk istekte model
uzaktan indirilir (birkaç saniye), sonraki istekler önbellekten anında
gelir. Model güncellenirse önbellek temizlenir. Render instance'ı
yeniden başladığında ilk açılış biraz yavaş olabilir — normal.

## Cloudflare Pages ile frontend

1. Cloudflare Pages > **Create a project** ile GitHub repository'yi bağlayın.
2. Root directory: `frontend`
3. Build command: `npm run build`
4. Output directory: `dist`
5. Environment variable ekleyin:

```text
VITE_API_URL=https://YOUR-RENDER-API.onrender.com
```

## Vercel alternatifi

- Root directory: `frontend`
- Build command: `npm run build`
- Output directory: `dist`
- `VITE_API_URL` değerini Render API adresi yapın.

## Production öncesi

- `SECRET_KEY` değerini değiştirmeyin; Render generateValue bunu üretir.
- CORS'u yalnızca gerçek frontend domain'i ile sınırlandırın.
- Admin hesabını ilk kurulumdan sonra oluşturun.
- Veritabanı yedeği ve özel domain/HTTPS ayarlarını kontrol edin.

---

## Lokal uçtan uca doğrulama (Docker ile, 3 komut)

Docker Desktop **çalışırken**:

```powershell
cd <project-root>
docker compose up -d --build db backend         # Postgres + API -> http://localhost:8000
cd backend; python scripts/smoke.py --base http://127.0.0.1:8000 --bootstrap change-this-bootstrap-password
```

- Beklenen çıktı: `=== SONUÇ: 32/32 başarılı ===`
- Kapatmak için: `docker compose down` (veritabanını da silmek için `docker compose down -v`)
- docker-compose'te migration `alembic upgrade head` Dockerfile CMD'sinde çalışır; bu yüzden `db` healthy olmadan API açılmaz.
- Docker Desktop kapalıysa (`failed to connect to the docker API ... dockerDesktopLinuxEngine`) önce Docker Desktop'ı başlat.

Canlıya karşı aynı test:

```powershell
cd backend; python scripts/smoke.py --base https://<render-adresi>.onrender.com --bootstrap <BOOTSTRAP_ADMIN_PASSWORD>
```

---

## Ücretsiz domain / adres seçenekleri

### 1) Para harcamadan (önerilen)

| Katman | Servis | Adres örneği | Nasıl |
| --- | --- | --- | --- |
| Frontend | Cloudflare Pages | `klup.pages.dev` | Pages > Create project > repo > Root dir `frontend`, build `npm run build`, output `dist` |
| Frontend (alt.) | Vercel | `klup.vercel.app` | Import repo, aynı build ayarları |
| Backend | Render | `klup-envanter-api.onrender.com` | Zaten `render.yaml` ile kurulu |
| "Gerçek domain" görünümlü, ücretsiz | eu.org | `klup.eu.org` | eu.org > Request > ücretsiz alt alan adı; onay 1–7 gün sürebilir |
| Geliştirici alt alan adı | is-a.dev | `klup.is-a.dev` | GitHub'da kayıt PR'ı; sonra Cloudflare'de CNAME ile yönlendir |

Backend + frontend ücretsiz adreslerle çalışır: backend `CORS_ORIGIN_REGEX` sayesinde
`*.pages.dev`, `*.workers.dev`, `*.vercel.app`, `*.netlify.app` ve `*.onrender.com`
adreslerini env var gerektirmeden kabul eder. Yine de `CORS_ORIGINS`'e yazmak en temizidir.

### 2) Kendi domain'in (yıllık ücretli) ve Cloudflare'e bağlama

1. **Al:** Namecheap / Porkbun / İsimteslim'den `.com`, `.net`, `.xyz`. Öğrenciysen
   **GitHub Student Developer Pack** ile Namecheap'tan 1 yıl ücretsiz `.me` alabilirsin.
2. **Cloudflare'e taşı:** Cloudflare dashboard > **Add a site** > domain'i gir > **Free plan** >
   Cloudflare sana 2 nameserver verir → registrar'da nameserver'ları bunlarla değiştir
   (yayılması 1–24 saat).
3. **DNS kayıtları:**
   - Frontend: Pages projesi > **Custom domains > Add** → Cloudflare otomatik `CNAME` ekler,
     SSL sertifikasını kendisi üretir (Full/Strict modda).
   - Backend (kendi adresin olsun istersen): `CNAME` `api` → `klup-envanter-api.onrender.com`,
     proxy durumu **Proxied** (turuncu bulut). Render kendi `.onrender.com` adresiyle de çalışır.
4. **İki env var'ı güncelle (en sık atlanan adım):**
   - Cloudflare Pages / Vercel → `VITE_API_URL=https://api.senindomainin.com`
     (değiştirdikten sonra **yeniden deploy** şart; değer build sırasında gömülür)
   - Render → `CORS_ORIGINS=["https://senindomainin.com","https://www.senindomainin.com","http://localhost:5173"]`
     sonra **Manual Deploy → Deploy latest commit** (env değişimi çalışan süreci güncellemez)

### 3) Neden "ücretsiz .com" yok

`.com/.net/.org` gibi uzantılar ICANN akredite registrar üzerinden ücretlidir; "ücretsiz .com"
vaatleri ya 1 yıllık promosyon ya da gizli alt alan adıdır. `.dev` ve `.app` ücretlidir ve
HTTPS'i zorunlu kılar (bizde zaten HTTPS var). Kalıcı ücretsiz olan şey **alt alan adlarıdır**
(`.pages.dev`, `.vercel.app`, `.workers.dev`, `eu.org`, `is-a.dev`).

### 4) Domain sonrası 3 adımda doğrulama

```text
https://<backend-adresi>/ready        -> {"status":"ready", "bootstrap_admin":"hazir"}
tarayıcı F12 > Network > login isteği -> 200 (CORS hatası yoksa kurulum doğru)
python scripts/smoke.py --base https://<backend-adresi> --bootstrap <sifre>
```

## Mesaj şifreleme

Özel mesajlar, kulüp sohbeti ve ekip mesajları veritabanında AES-256-GCM ile
şifreli durur; kod `backend/app/core/mesaj_sifreleme.py` içinde. Sunucu anahtarı
bildiği için bu uçtan uca şifreleme değildir: korunan şey veritabanı kopyası ve
yedekleridir.

- **Anahtar:** Render > `klup-envanter-api` > Environment > `MESSAGE_ENCRYPTION_KEY`.
  Kaybolursa şifreli mesajlar bir daha açılamaz. Bir kopyasını şifre
  yöneticisinde sakla; depoya, mesaja ya da e-postaya yazma.
- **Açık mı?** `/ready` yanıtında `"message_encryption": true`.
- **Anahtar değiştirmek:** eski değeri `MESSAGE_ENCRYPTION_OLD_KEYS` içine ekle
  (birden çoksa virgülle), sonra yenisini `MESSAGE_ENCRYPTION_KEY` yap.
- **Geri dönmek:** `MESSAGE_ENCRYPTION_BACKFILL` değerini `decrypt` yap ve yeniden
  dağıt. Mesajlar düz metne döner, yeniler de düz yazılır. Şifrelemeden önceki
  bir sürüme dönmeden ÖNCE bunu yap; eski kod şifreli mesajı okuyamaz.
