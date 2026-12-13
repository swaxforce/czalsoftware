/**
 * klup-keepalive — Render Free konteynerini UYUTMAYAN ücretsiz tetikleyici.
 *
 * SORUN: Render Free, ~15 dakika istek gelmezse konteyneri uyutur (platform
 * kısıtı). Konteyner uyuyunca ilk istek 30-60 sn "cold start" beklemesi yaşar
 * ("ilk girişte bekleme" şikâyetinin tek kaynağı budur).
 *
 * ÇÖZÜM (üçkağıt): konteyneri hiç uyutmak. Cloudflare Worker'ın ücretsiz
 * cron trigger'ı 5 dakikada bir /health'e ucuz bir GET atar; Render bunu
 * "trafik" sayar ve konteyner sıcak kalır. Kullanıcı hiçbir şey görmez.
 *
 * Maliyet: $0 (Cloudflare Workers free plan — cron trigger tüm planlarda
 * ücretsizdir; 5 dk = günde ~288 istek, free limitin çok altında).
 *
 * Kurulum (bir kez, ~2 dakika):
 *   cd infra/keepalive
 *   npx wrangler login          # ücretsiz Cloudflare hesabı
 *   npx wrangler deploy          # Worker'ı yayınla; cron otomatik çalışır
 *
 * Alternatif (kod istemeyen): UptimeRobot.com → Add Monitor → HTTP(s),
 * https://klup-envanter-api.onrender.com/health, interval 5 dk. Aynı işi
 * panelden yapar.
 *
 * NOT: Sınır değer 5 dakika; Render uyku eşiği ~15 dk olduğu için 5 dk
 * güvenli bir pay bırakır. 10 dk da yeterli olurdu ama cron ifadesi
 * zaten 5 dk'da bir — daha fazlası gereksiz.
 */
const API_HEALTH_URL = 'https://klup-envanter-api.onrender.com/healthz'

export default {
  /**
   * Cron tetikleyici: her `/5 * * * *` (5 dakikada bir) çalışır.
   * `ctx.waitUntil` ile yanıt beklemeden Worker sonlanır; istek gecikmez,
   * kaydedilir.
   */
  async scheduled(_event, _env, ctx) {
    ctx.waitUntil(
      fetch(API_HEALTH_URL, { method: 'GET', cf: { cacheTtl: 0 } })
        .then((res) => console.log(`keepalive ping: ${res.status}`))
        .catch((err) => console.log(`keepalive ping başarısız: ${err}`)),
    )
  },
}