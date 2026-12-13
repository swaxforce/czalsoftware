# klup-keepalive — cold start "üçkağıdı"

## Sorun

Render **Free** plan, ~15 dakika istek gelmezse konteyneri uyutur. Konteyner
uyuduğunda siteye giren ilk kişi 30-60 sn bekler (cold start). Bu platform
kısıtı; kodla **tamamen** kaldırılamaz — ama konteyneri **hiç uyutmak**
kaldırılabilir.

## Çözüm (ücretsiz)

Cloudflare Worker'ın ücretsiz **cron trigger**'ı 5 dakikada bir backend'in
`/healthz` ucuna çok ucuz bir GET atar (yalnızca `200 OK` / `"OK"` döner,
DB'ye dokunmaz). Render bunu trafik sayar, konteyner sıcak kalır, cold
start gerçekleşmez.

```
*/5 * * * *   →   GET https://klup-envanter-api.onrender.com/healthz
```

Maliyet: **$0** (Cloudflare Workers free plan).

## Kurulum (bir kez, ~2 dakika)

```powershell
cd infra\keepalive
npx wrangler login
npx wrangler deploy
```

Dağıtımdan sonra Worker panelinde (Workers & Pages → klup-keepalive →
Triggers) cron'un aktif olduğunu görürsün.

## Alternatif (kod çalıştırmadan)

- **[cron-job.org](https://cron-job.org)** → **Create cronjob** → URL:
  `https://klup-envanter-api.onrender.com/healthz`, Execution schedule:
  **Every 5 minutes**, Method: **GET**.
- **[UptimeRobot](https://uptimerobot.com)** → **Add Monitor** → HTTP(s),
  URL `https://klup-envanter-api.onrender.com/healthz`, interval **5 dakika**.
  Ücretsiz plan 50 monitör destekler; aynı işi panelden yapar.

## Sınır ve güvenlik notları

- `/health` istekleri DB'ye dokunmaz (ucuz); Render'ın `healthCheckPath`
  ile aynı uçtur.
- Uçlar 5 dakikada bir uyandırmaz, yalnızca sıcak tutar; backend'e yük binmez.
- Konteyner yine de **deploy sırasında** bir kez yeniden başlar; o anda
  tek bir cold start yaşanır (normaldir).
- Alternatif olarak Render **Starter** plana geçmek cold start'ı tamamen
  kaldırır ($7/ay) — ama bu çözüm ücretsizdir.