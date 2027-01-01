/**
 * Aynı koddan iki site derlenir:
 *  - ana site   (`npm run build`)      → vitrin, duyurular, görevler, defter, uygulamalar
 *  - stok sitesi (`npm run build:stok`) → stok, ödünç, bakım, yerleşim
 *
 * İkisi aynı API'yi, aynı veritabanını ve aynı üye hesaplarını kullanır;
 * taşınan bir veri yoktur. `VITE_SITE` derleme anında sabitlendiği için
 * diğer siteye ait sayfalar pakete girmez.
 */
export const STOK_SITESI = import.meta.env.VITE_SITE === 'stok'

export const SITE_ADI = STOK_SITESI ? 'CZAL Stok' : 'CZAL Software'

const adres = (deger: string | undefined, yedek: string) => (deger || yedek).replace(/\/+$/, '')

export const ANA_SITE_URL = adres(import.meta.env.VITE_ANA_SITE_URL, 'https://czal-software.onrender.com')
export const STOK_SITE_URL = adres(import.meta.env.VITE_STOK_SITE_URL, 'https://czal-stok.onrender.com')

/** Eskiden ana sitedeki "Depo" menüsünde duran, artık stok sitesinde açılan sayfalar. */
export const STOK_GORUNUMLERI = ['inventory', 'loans', 'maintenance', 'map'] as const

export const stokGorunumuMu = (view: string) => (STOK_GORUNUMLERI as readonly string[]).includes(view)

/** Stok sitesindeki bir sayfanın adresi. */
export const stokAdresi = (view: string = 'overview') => `${STOK_SITE_URL}/#panel/${view}`

/** Kulübün kodlama yarışması sitesi (ayrı uygulama, ayrı giriş). */
export const KOD_ARENA_URL = 'https://kodarena-wk2j.onrender.com'
