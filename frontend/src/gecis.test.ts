import { afterEach, describe, expect, it, vi } from 'vitest'
import { gecisAdresi, gecisHedefi, gecisiKur, gelenGecis, istenenStokSayfasi, stokGecisAdresi, yeniSekmedeAc } from './gecis'
import { stokAdresi } from './site'

const KUZGUN = 'https://kuzgun-web.onrender.com'
const sahteSekme = () => {
  const baglanti = { href: '', rel: '', referrerPolicy: '', click: vi.fn() }
  return {
    baglanti,
    opener: {} as unknown,
    closed: false,
    document: { title: '', body: { textContent: '', append: vi.fn() }, createElement: () => baglanti },
  }
}

describe('ana siteden diğer sitelere geçiş', () => {
  afterEach(() => { vi.unstubAllGlobals(); gecisiKur(null) })

  it('belirteç yalnız kulübün kendi adreslerine eklenir', () => {
    expect(gecisAdresi(`${KUZGUN}/`, 'a-_1.b2')).toBe(`${KUZGUN}/#gecis=a-_1.b2`)
    for (const baska of [
      'https://baska.example.com/', `${KUZGUN}.baska.example.com/`, 'http://kuzgun-web.onrender.com/',
      'https://kuzgun-web.onrender.com@baska.example.com/', 'bozuk',
    ]) {
      expect(gecisHedefi(baska)).toBeNull()
      expect(gecisAdresi(baska, 'a.b')).toBe(baska)
    }
    for (const bozuk of [undefined, '', 'a', 'a.b&x=1', { a: 1 }]) expect(gecisAdresi(`${KUZGUN}/`, bozuk)).toBe(`${KUZGUN}/`)
  })

  it('stokta açılacak sayfa yolda kaybolmaz, yabancı sayfa kabul edilmez', () => {
    const adres = gecisAdresi(stokAdresi('loans'), 'a.b')
    expect(gelenGecis(new URL(adres).hash)).toEqual({ belirtec: 'a.b', sayfa: 'panel/loans' })
    expect(istenenStokSayfasi(new URL(stokGecisAdresi('https://ana.test', 12)).hash)).toBe('urun/12')
    expect(istenenStokSayfasi('#stok-gecis')).toBe('')
    expect(istenenStokSayfasi('#stok-gecis/https://x')).toBeNull()
    expect(gelenGecis('#gecis=a.b&git=//x.test')).toEqual({ belirtec: 'a.b', sayfa: '' })
    expect(gelenGecis('#urun/5')).toBeNull()
  })

  it('yeni sekmenin siteye bağı ve yönlendiren bilgisi kalmaz', async () => {
    const sekme = sahteSekme()
    vi.stubGlobal('window', { open: vi.fn(() => sekme), setTimeout })
    gecisiKur(async () => ({ belirtec: 'a.b' }))
    expect(await yeniSekmedeAc(`${KUZGUN}/`)).toBe(true)
    expect(sekme.opener).toBeNull()
    expect(sekme.baglanti).toMatchObject({ href: `${KUZGUN}/#gecis=a.b`, rel: 'noopener noreferrer', referrerPolicy: 'no-referrer' })
    expect(sekme.baglanti.click).toHaveBeenCalledOnce()
  })

  it('uç hata verirse site normal açılır; başka adreste ve oturumsuz istek yok', async () => {
    const sekme = sahteSekme()
    const ac = vi.fn(() => sekme)
    vi.stubGlobal('window', { open: ac, setTimeout })
    const al = vi.fn(async () => { throw new Error('404') })
    gecisiKur(al)
    await yeniSekmedeAc(`${KUZGUN}/`)
    expect(sekme.baglanti.href).toBe(`${KUZGUN}/`)
    await yeniSekmedeAc('https://baska.example.com/')
    gecisiKur(null)
    await yeniSekmedeAc(`${KUZGUN}/`)
    expect(al).toHaveBeenCalledOnce()
    expect(ac).toHaveBeenLastCalledWith(`${KUZGUN}/`, '_blank', 'noopener,noreferrer')
    vi.stubGlobal('window', { open: () => null, setTimeout })
    gecisiKur(al)
    expect(await yeniSekmedeAc(`${KUZGUN}/`)).toBe(false)
  })
})
