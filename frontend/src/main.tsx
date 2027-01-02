import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { useOnline } from './hooks'
import { gecisiTamamla, gelenGecis, istenenStokSayfasi } from './gecis'
import { kuzgunIste, kuzgunVazgec } from './kuzgunIstegi'
import { STOK_SITESI } from './site'
import { sifreJetonu } from './sifreJetonu'
import { kayitliTema, temaKaydet, tersTema, type Tema } from './tema'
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
  const [theme, setTheme] = useState<Tema>(() => kayitliTema() ?? 'light')
  const girisiAc = () => {
    if (panel) setApp(() => panel)
    else void paneliGetir().then((p) => setApp(() => p)).catch(() => window.location.reload())
  }
  if (App) return <App girisAcik />
  return (
    <Vitrin
      autoplay={oku('autoplay') !== 'off'}
      theme={theme}
      onToggleTheme={() => {
        const yeni = tersTema(theme)
        setTheme(yeni)
        document.documentElement.dataset.theme = yeni
        temaKaydet(yeni)
      }}
      onLogin={() => { kuzgunVazgec(); girisiAc() }}
      onKuzgun={() => { kuzgunIste(); girisiAc() }}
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

const yuklenemedi = () => ciz(
  <p role="alert" style={{ padding: 24 }}>
    Sayfa yüklenemedi. İnternet bağlantını kontrol edip <a href="/">yeniden dene</a>.
  </p>,
)

// Sunucu her adrese bu sayfayı verir. Var olmayan bir adreste ana sayfa çıkmasın:
// vitrin "sayfa bulunamadı" der, stok sitesi kendi açılışına döner.
const yol = window.location.pathname
if (!yol.endsWith('/') && !yol.endsWith('/index.html') && !window.location.hash) {
  window.history.replaceState(null, '', STOK_SITESI ? '/' : '/#/sayfa-yok')
}

const jeton = sifreJetonu(window.location.hash)
const gelen = STOK_SITESI ? gelenGecis(window.location.hash) : null
if (gelen) {
  // Belirteç adreste ve geçmişte kalmasın.
  window.history.replaceState(null, '', `${window.location.pathname}${gelen.sayfa && `#${gelen.sayfa}`}`)
  ciz(<p role="status" style={{ padding: 24 }}>Stok takip açılıyor…</p>)
  void Promise.all([paneliGetir(), gecisiTamamla(gelen.belirtec)]).then(([App]) => ciz(<App />)).catch(yuklenemedi)
} else if (jeton) {
  void import('./panel/SifreYenile').then(({ SifreYenile }) => ciz(
    <SifreYenile
      jeton={jeton}
      onGiris={() => {
        // Jeton adreste ve geçmişte kalmasın.
        window.history.replaceState(null, '', window.location.pathname)
        void paneliGetir().then((App) => ciz(<App girisAcik />)).catch(yuklenemedi)
      }}
    />,
  )).catch(yuklenemedi)
} else if (STOK_SITESI || oku('access_token')) {
  void paneliGetir().then((App) => ciz(<App />)).catch(yuklenemedi)
} else if (istenenStokSayfasi(window.location.hash) !== null) {
  // Stok sitesinden geldi ama burada da oturumu yok: önce giriş.
  void paneliGetir().then((App) => ciz(<App girisAcik />)).catch(yuklenemedi)
} else {
  ciz(<Kok />)
  const bosta = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 2000))
  window.addEventListener('load', () => bosta(() => { void paneliGetir().catch(() => {}) }))
}

registerServiceWorker()
