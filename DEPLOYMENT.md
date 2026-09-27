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
