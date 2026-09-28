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

Render Free servisleri uzun süre istek gelmezse uykuya geçebilir. İlk istekte soğuk başlangıç gecikmesi normaldir. Dosya sistemi kalıcı değildir; kullanıcı yüklemeleri için ayrıca object storage kullanılmalıdır.

### CORS ayarı (en sık görülen hata)

Tarayıcıda `No 'Access-Control-Allow-Origin' header is present` hatası görüyorsan
backend, frontend adresini tanımıyor demektir. Çözüm:

- `CORS_ORIGINS` env var'ına frontend adresini ekleyin (virgülle birden fazla adres yazılabilir):

```text
CORS_ORIGINS=https://klup-frontend.keremberkboy2.workers.dev,http://localhost:5173
```

- Ek olarak backend, `CORS_ORIGIN_REGEX` sayesinde Cloudflare Workers/Pages
  (`*.workers.dev`, `*.pages.dev`), Vercel, Netlify, Render ve localhost
  adreslerini **otomatik** kabul eder; yani env var girilmese bile bu adresler çalışır.
- CORS değişikliğinden sonra Render'da servisi **Manual Deploy > Deploy latest commit**
  ile yeniden başlatın (env var değişikliği tek başına eski süreci güncellemez).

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
- Şifreyi unuttuysanız `BOOTSTRAP_ADMIN_FORCE_PASSWORD=true` yapıp servisi yeniden
  başlatın; şifre yukarıdaki değere sıfırlanır, sonra bu değişkeni `false` yapın.
- Güvenlik için panelde **Ayarlar > Şifre değiştir** ile kendi şifrenizi belirleyin.
- Sitedeki iletişim e-postası: `ordexastudios@gmail.com` (sadece vitrinde görünür, giriş hesabı değildir).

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
