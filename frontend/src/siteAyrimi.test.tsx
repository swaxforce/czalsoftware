import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import appSource from './App.tsx?raw'

/**
 * Ana site ve stok sitesi aynı koddan derlenir; hangisi olduğunu `VITE_SITE`
 * belirler (bkz. site.ts). Her test modülleri o ayarla baştan yükler.
 */
async function siteyiYukle(site: '' | 'stok') {
  vi.resetModules()
  vi.stubEnv('VITE_SITE', site)
  const [site_, sidebar, pages, palette] = await Promise.all([
    import('./site'), import('./Sidebar'), import('./Pages'), import('./CommandPalette'),
  ])
  return { ...site_, ...sidebar, ...pages, ...palette }
}

const DEPO = ['inventory', 'loans', 'maintenance', 'map']
const gorunumler = (groups: Array<{ items: Array<{ view: string }> }>) => groups.flatMap((g) => g.items.map((i) => i.view))

beforeEach(() => {
  const kayit = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => kayit.get(k) ?? null,
    setItem: (k: string, v: string) => { kayit.set(k, v) },
    removeItem: (k: string) => { kayit.delete(k) },
  })
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules() })

describe('ana site', () => {
  it('Depo altındaki hiçbir sayfa menüde yok, yerine stok sitesi bağlantısı var', async () => {
    const m = await siteyiYukle('')
    expect(gorunumler(m.NAV_GROUPS).filter((v) => DEPO.includes(v))).toEqual([])
    const html = renderToStaticMarkup(
      <m.Sidebar view="overview" go={() => {}} me={{ role: 'admin' }} lowStockCount={0} navOpen={false} onClose={() => {}} onLogout={() => {}} />,
    )
    expect(html).toContain(m.stokAdresi())
  })

  it('eski stok adresleri stok sitesindeki karşılığına gider', async () => {
    const m = await siteyiYukle('')
    for (const v of DEPO) {
      expect(m.stokGorunumuMu(v)).toBe(true)
      expect(m.stokAdresi(v)).toBe(`${m.STOK_SITE_URL}/#panel/${v}`)
    }
    expect(m.stokGorunumuMu('board')).toBe(false)
  })

  it('arama paletinde ürün çıkmaz ama stok yazınca stok sitesi bulunur', async () => {
    const m = await siteyiYukle('')
    const entries = m.buildCommandEntries(paletAyari({ onOpenApp: () => {}, onOpenChat: () => {}, onNewNote: () => {} }))
    const bulunan = m.filterCommandEntries(entries, 'ödünç').map((e) => e.id)
    expect(bulunan).toContain('ext:stok')
    expect(m.filterCommandEntries(entries, 'gorev').map((e) => e.id)).toContain('page:board')
  })
})

describe('stok sitesi', () => {
  it('menüde özet, Depo sayfaları ve yönetim var; kulüp sayfaları yok', async () => {
    const m = await siteyiYukle('stok')
    expect(gorunumler(m.NAV_GROUPS).sort()).toEqual([...DEPO, 'admin', 'overview'].sort())
    for (const v of gorunumler(m.NAV_GROUPS)) expect(m.viewTitles[v], `${v} başlığı yok`).toBeTruthy()
  })

  it('ana siteye dönüş bağlantısı var, sohbet ve yeni not yok', async () => {
    const m = await siteyiYukle('stok')
    const ids = m.buildCommandEntries(paletAyari({})).map((e) => e.id)
    expect(ids).toContain('ext:kulup')
    expect(ids).toContain('item:7')
    for (const yok of ['action:chat', 'action:new-note', 'app:sim']) expect(ids).not.toContain(yok)
  })

  it('yönetimde yalnız kategoriler ve raflar açılır', async () => {
    const m = await siteyiYukle('stok')
    const html = renderToStaticMarkup(
      <m.AdminPanel request={async () => []} categories={[]} onExport={() => {}} me={{ role: 'admin' }} veriSurumu={0} onVeriDegisti={async () => {}} />,
    )
    expect(html).toContain('Kategoriler')
    expect(html).toContain('Raflar &amp; odalar')
    expect(html).not.toContain('Üyelik başvuruları')
  })

  it('hiçbir sayfa iki sitede birden durmaz (özet ve yönetim hariç)', async () => {
    const m = await siteyiYukle('stok')
    const ortak = gorunumler(m.ANA_MENU).filter((v) => gorunumler(m.STOK_MENU).includes(v))
    expect(ortak.sort()).toEqual(['admin', 'overview'])
  })
})

/**
 * Oturum: erişim anahtarı 30 dakikada dolar, istek sessizce yenilenip
 * tekrarlanır. İki hata bunu bozuyordu; ikisi de kaynakta sabitlenir.
 */
describe('istek katmanı', () => {
  it('tekrarlanan istek YENİ anahtarı kullanır', () => {
    expect(appSource).toContain("Bearer ${localStorage.getItem('access_token') ?? token ?? ''}")
  })

  it('aynı anda 401 alan istekler tek yenilemeyi paylaşır', () => {
    expect(appSource).toMatch(/refreshing\.current \?\?= renewToken\(\)/)
  })

  it('`request` kimliği sabittir (özet ve bildirimler sonsuz istek atmaz)', () => {
    expect(appSource).toMatch(/const request = useCallback<Request>\([^\n]*sendRef\.current\(path, options\), \[\]\)/)
  })

  it('her site yalnız kendi uçlarını çeker', () => {
    const yukle = appSource.slice(appSource.indexOf('const loadPrivateData'), appSource.indexOf('VERİ DEĞİŞTİ SİNYALİ'))
    const [stok, ana] = yukle.slice(yukle.indexOf('if (STOK_SITESI)')).split('} else {')
    expect(stok).toContain('/api/v1/items')
    expect(stok).not.toContain('/api/v1/announcements')
    expect(ana).toContain('/api/v1/announcements')
    expect(ana).not.toContain('/api/v1/items')
  })
})

function paletAyari(ek: object) {
  return {
    staff: true, theme: 'dark' as const,
    items: [{ id: 7, name: 'Arduino Uno' }], locations: [], currentView: 'overview' as const,
    onNavigate: () => {}, onSelectInventoryItem: () => {}, onToggleTheme: () => {}, onOpenHelp: () => {},
    ...ek,
  }
}
