import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { useOnline } from './hooks'
import { STOK_SITESI } from './site'
import { Vitrin } from './vitrin/Vitrin'

type Panel = typeof import('./App').default

/**
 * Panel ayrı parçadır: siteye ilk kez bakan ziyaretçi onu beklemez.
 * Boşta indirilir, böylece "Üye girişi"ne basınca hazır olur.
 */
let panel: Panel | null = null
const paneliGetir = () => import('./App').then((m) => (panel = m.default))

const oku = (anahtar: string) => {
  try { return localStorage.getItem(anahtar) } catch { return null }
}

/** Oturumsuz ziyaretçiye yalnız vitrin; oturum ya da giriş isteği varsa panel. */
function Kok() {
  const [App, setApp] = useState<Panel | null>(() => panel)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (oku('theme') === 'light' ? 'light' : 'dark'))
  if (App) return <App girisAcik />
  return (
    <Vitrin
      autoplay={oku('autoplay') !== 'off'}
      theme={theme}
      onToggleTheme={() => {
        const next = theme === 'light' ? 'dark' : 'light'
        setTheme(next)
        document.documentElement.dataset.theme = next
        try { localStorage.setItem('theme', next) } catch { /* gizli mod */ }
      }}
      onLogin={() => {
        if (panel) setApp(() => panel)
        else void paneliGetir().then((p) => setApp(() => p)).catch(() => window.location.reload())
      }}
    />
  )
}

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

/** Çevrimdışı şeridi: bağlantı kopunca üstte uyarı. */
function OfflineBanner() {
  const online = useOnline()
  if (online) return null
  return (
    <div className="offline-banner" role="status" aria-live="polite">
      İnternet bağlantısı yok. Bilgiler güncel olmayabilir.
    </div>
  )
}

const root = createRoot(document.getElementById('root')!)
const ciz = (icerik: React.ReactNode) => root.render(
  <StrictMode>
    <OfflineBanner />
    {icerik}
  </StrictMode>,
)

if (STOK_SITESI || oku('access_token')) {
  void paneliGetir().then((App) => ciz(<App />)).catch(() => ciz(
    <p role="alert" style={{ padding: 24 }}>
      Sayfa yüklenemedi. İnternet bağlantını kontrol edip <a href="/">yeniden dene</a>.
    </p>,
  ))
} else {
  ciz(<Kok />)
  const bosta = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 2000))
  window.addEventListener('load', () => bosta(() => { void paneliGetir().catch(() => {}) }))
}

registerServiceWorker()
