import { describe, expect, it } from 'vitest'
import appSource from './App.tsx?raw'
import qrSource from './panel/QrStok.tsx?raw'
import { neZaman } from './panel/QrStok'
import type { Item } from './Pages'
import { adrestekiUrun, islemAnahtari, koduCoz, kodunUrunu, urunAdresi } from './qrKod'
import { STOK_SITE_URL } from './site'

const urun = (id: number, name: string, serial_number: string | null = null): Item =>
  ({ id, name, serial_number, status: 'available', quantity: 5, min_quantity: 1 })

describe('stok etiketi', () => {
  it('etiketteki adres okununca aynı ürünü verir', () => {
    expect(koduCoz(urunAdresi(12))).toEqual({ id: 12 })
    expect(adrestekiUrun('#urun/12')).toBe(12)
  })

  it('başka sitenin ya da bozuk bir adresin ürünü açılmaz', () => {
    for (const metin of [
      'https://baska-site.example/#urun/12',
      `${STOK_SITE_URL}.baska.example/#urun/12`,
      `${STOK_SITE_URL}/#urun/12/sil`,
      `${STOK_SITE_URL}/#urun/0`,
      `${STOK_SITE_URL}/#panel/inventory`,
      'https://example.com',
      'merhaba',
    ]) expect(koduCoz(metin, 'https://onizleme.example/stok'), metin).toBeNull()
  })

  it('eskiden basılan etiketler de ürünü bulur, yanlış ürünü açmaz', () => {
    const liste = [urun(7, 'Servo', 'SRV-1'), urun(8, 'Lehim teli'), urun(9, 'Kablo', '8')]
    const bul = (metin: string) => kodunUrunu(koduCoz(metin)!, liste)
    expect(bul('KLUP|SRV-1|Servo')).toBe(7)
    expect(bul('KLUP|8|Lehim teli')).toBe(9) // seri numarası id'den önce gelir
    expect(bul('KLUP|7|Başka ürün')).toBeNull()
    expect(bul('KLUP|SRV-99|Servo')).toBeNull()
  })

  it('her onayın anahtarı farklıdır', () => {
    const a = new Set(Array.from({ length: 50 }, islemAnahtari))
    expect(a.size).toBe(50)
    for (const k of a) expect(k.length).toBeLessThanOrEqual(64)
  })

  it('son çıkışın zamanı okunur yazılır, sunucunun saat dilimsiz zamanı UTC sayılır', () => {
    const simdi = Date.UTC(2027, 0, 2, 12, 0)
    expect(neZaman('2027-01-02T11:59:40', simdi)).toBe('az önce')
    expect(neZaman('2027-01-02T11:55:00', simdi)).toBe('5 dk önce')
    expect(neZaman('2027-01-02T12:00:00+03:00', simdi)).toBe('3 saat önce')
  })
})

describe('okutmak tek başına stoğu değiştirmez', () => {
  it('stok isteği yalnız düğmelerin çağırdığı işlevlerden gider ve anahtar taşır', () => {
    expect(qrSource.match(/method: 'POST'/g)).toHaveLength(1)
    expect(qrSource).toContain('client_key: key')
    const etkiler = qrSource.match(/useEffect\(\(\) => \{[\s\S]*?\n {2}\}, \[[^\]]*\]\)/g) ?? []
    expect(etkiler.length).toBeGreaterThan(1)
    for (const e of etkiler) expect(e).not.toMatch(/gonder\(|dusur\(|geriAl\(/)
  })

  it('okutma penceresi giriş yapılmadan çizilmez', () => {
    const giris = appSource.indexOf('<main className={`gr')
    expect(appSource.indexOf('<OkutulanUrun')).toBeGreaterThan(appSource.indexOf('<main className="app-shell">'))
    expect(appSource.indexOf('<OkutulanUrun')).toBeLessThan(giris)
  })
})
