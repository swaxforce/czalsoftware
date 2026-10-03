import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { useOnline } from './hooks'
import { initPointerSpotlight } from './ui/Spotlight'
import App from './App.tsx'

/**
 * PWA: servis worker'ı kaydet (yalnızca üretimde; geliştirmede SW cache eskir).
 * Böylece site ana ekrana eklenebilir ve çevrimdışı açılışta kabuk görünür.
 */
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return
  if (import.meta.env.DEV) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* SW kaydı başarısız olursa site normal çalışmaya devam eder */
    })
  })
}

/** Çevrimdışı şeridi: bağlantı kopunca üstte turuncu uyarı. */
function OfflineBanner() {
  const online = useOnline()
  if (online) return null
  return (
    <div className="offline-banner" role="status" aria-live="polite">
      📡 İnternet bağlantısı yok — veriler güncel olmayabilir. Bağlantı geri gelince otomatik yenilenir.
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <>
      <OfflineBanner />
      <App />
    </>
  </StrictMode>,
)

registerServiceWorker()

/**
 * Kartların üzerine gelince imlecin olduğu yeri aydınlatan global efekt.
 * Erişilebilirlik: kullanıcı "azaltılmış hareket" tercihi verdiyse kurulmaz.
 */
if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
  initPointerSpotlight()
}
