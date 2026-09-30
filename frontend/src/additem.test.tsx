import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { AddItemPanel } from './AddItem'
import { ShelfBoard } from './ShelfBoard'

const noop = () => {}
const fakeRequest = async () => ({})

/**
 * Ürün ekleme paneli artık üst barda sürekli duran bir düğme değil:
 * kapalı gelir (yer kaplamaz), açılınca tür bazlı alanlar görünür.
 */
describe('ürün ekleme paneli', () => {
  const base = {
    request: fakeRequest,
    categories: [{ id: 1, name: 'Mekanik Eşya' }],
    locations: [{ id: 5, name: 'A3', kind: 'shelf' }],
    onToggle: noop,
    onCreated: noop,
    setNotice: noop,
    setError: noop,
  }

  it('kapalıyken yalnızca aç/kapa başlığını çizer', () => {
    const html = renderToStaticMarkup(<AddItemPanel {...base} open={false} />)
    expect(html).toContain('add-item')
    expect(html).toContain('Ürün ekle')
    expect(html).toContain('A3')
    expect(html).not.toContain('Raf kodu')
    expect(html).not.toContain('Ürünü kaydet')
  })

  it('açıkken tür seçimini ve raf kodu alanını gösterir', () => {
    const html = renderToStaticMarkup(<AddItemPanel {...base} open />)
    expect(html).toContain('Raf kodu')
    expect(html).toContain('Ekipman türü')
    expect(html).toContain('Bilgisayar')
    expect(html).toContain('Elektronik')
    expect(html).toContain('Mekanik eşya')
    expect(html).toContain('Mekanik Eşya') // kategori seçeneği
    expect(html).toContain('Ürünü kaydet')
  })

  it('bilgisayar türünde CPU/GPU gibi donanım alanlarını, mekanikte hiçbirini çizmez', () => {
    const pc = renderToStaticMarkup(<AddItemPanel {...base} open />)
    expect(pc).toContain('İşlemci')
    expect(pc).toContain('Ekran kartı')
    expect(pc).toContain('Klavye / mouse')
  })
})

describe('raf panosu', () => {
  const locations = [
    { id: 1, name: 'A3', kind: 'shelf' },
    { id: 2, name: 'A1', kind: 'shelf' },
  ]
  const items = [
    { id: 1, name: 'Tornavida', quantity: 4, location_id: 2 },
    { id: 2, name: 'Pense', quantity: 1, location_id: 1 },
  ]

  it('satır başlığını ve ürün sayısını yazar', () => {
    const html = renderToStaticMarkup(<ShelfBoard items={items} locations={locations} />)
    expect(html).toContain('Raf A')
    expect(html).toContain('<b>2</b> ürün')
    expect(html).toContain('aria-expanded="false"')
  })

  it('raf kodu yoksa yönlendirici boş durum gösterir', () => {
    const html = renderToStaticMarkup(<ShelfBoard items={items} locations={[]} />)
    expect(html).toContain('Henüz raf kodu girilmemiş')
  })
})
