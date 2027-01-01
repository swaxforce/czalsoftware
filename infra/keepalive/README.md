# Siteyi gün içinde uyanık tutmak

Render'ın ücretsiz planı, 15 dakika istek gelmeyen sunucuyu uyutur; sonra
giren ilk kişi 30-60 saniye bekler. Bunu önlemek için dışarıdan düzenli istek
atılır.

## Kurulu düzen: cron-job.org

| İş | Adres | Saat (Europe/Istanbul) |
| --- | --- | --- |
| `czal_site` | `https://klup-envanter-api.onrender.com/healthz` | 07:00-23:59, 10 dakikada bir |
| `uyanik_tutma_kodarena` | Kod Arena sitesi | 16:00-20:59, 10 dakikada bir |

`/healthz` veritabanına dokunmaz, yalnız `OK` döner.

## Neden gece çalışmıyor?

Render ayda **750 saat** ücretsiz çalışma verir ve bu süre hesaptaki bütün
sunucuların **ortak** bütçesidir. İki sunucu bütün gün açık kalsa ayda yaklaşık
1.490 saat eder; bütçe ay ortasında biter ve iki site de ay sonuna kadar
kapanır. Yukarıdaki saatler ayda en fazla 690 saat tutar. Yeni bir iş
eklemeden ya da saatleri uzatmadan önce bu toplamı hesapla.

Statik siteler (`czal-software`, `czal-stok`) bu bütçeyi kullanmaz.

## Bir iş kendiliğinden kapandıysa

cron-job.org üst üste hata alan işi devre dışı bırakır. Aralık 2026'da iki iş
de böyle kapanmıştı. cron-job.org → iş → **History** hatayı gösterir; adres
`200 OK` dönüyorsa işi yeniden etkinleştirmek yeterlidir.

## Yedek: Cloudflare Worker

Bu klasördeki `worker.js` aynı işi yapar ama kurulu değildir. cron-job.org ile
**birlikte çalıştırma**: 5 dakikada bir, gece dahil istek atar ve bütçeyi aşar.
