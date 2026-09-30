import { describe, expect, it } from 'vitest'
import { groupByShelf, normalizeShelfCode, parseShelfCode } from './shelf'

/**
 * Raf kodu: kullanıcı hazır listeden seçmiyor, "A3" gibi kod yazıyor.
 * Bu testler kodu doğru çözdüğümüzü ve raf düzeninin ürünlerle senkron
 * kaldığını doğrular (yanlış çözüm → ürün yanlış satırda görünür).
 */
describe('raf kodu çözümleme', () => {
  it('"A3" kodunu satır ve göz olarak ayırır', () => {
    expect(parseShelfCode('A3')).toEqual({ row: 'A', slot: 3, code: 'A3' })
  })

  it('küçük harf ve boşluğu tolere eder', () => {
    expect(parseShelfCode('b 12')).toEqual({ row: 'B', slot: 12, code: 'B12' })
    expect(parseShelfCode(' c-4 ')).toEqual({ row: 'C', slot: 4, code: 'C4' })
  })

  it('kod olmayan adları raf saymaz', () => {
    expect(parseShelfCode('Bilgisayar Odası')).toBeNull()
    expect(parseShelfCode('A')).toBeNull()
    expect(parseShelfCode('3A')).toBeNull()
    expect(parseShelfCode('')).toBeNull()
    expect(parseShelfCode(null)).toBeNull()
  })

  it('normalizeShelfCode tek biçim üretir', () => {
    expect(normalizeShelfCode(' a3 ')).toBe('A3')
    expect(normalizeShelfCode('tornavida')).toBeNull()
  })
})

describe('raf düzeni gruplama', () => {
  const locations = [
    { id: 1, name: 'A3', kind: 'shelf' },
    { id: 2, name: 'A1', kind: 'shelf' },
    { id: 3, name: 'B2', kind: 'shelf' },
    { id: 4, name: 'Bilgisayar Odası', kind: 'room' },
  ]
  const items = [
    { id: 10, name: 'Tornavida', quantity: 4, location_id: 2 },
    { id: 11, name: 'Pense', quantity: 2, location_id: 2 },
    { id: 12, name: 'Arduino Uno', quantity: 6, location_id: 1 },
    { id: 13, name: 'Laptop', quantity: 1, location_id: 3 },
    { id: 14, name: 'Sunucu', quantity: 1, location_id: 4 },
    { id: 15, name: 'Konumsuz kablo', quantity: 9, location_id: null },
  ]

  it('satırları harfe göre sıralar ve raf olmayanları dışarıda bırakır', () => {
    const rows = groupByShelf(items, locations)
    expect(rows.map((r) => r.row)).toEqual(['A', 'B'])
    const a = rows[0]
    expect(a.slots.map((s) => s.slot)).toEqual([1, 3])
    expect(a.count).toBe(3)
    expect(a.quantity).toBe(12)
    expect(rows[1].slots[0].items.map((i) => i.name)).toEqual(['Laptop'])
  })

  it('raf kodu olmayan konumları ve konumsuz ürünleri listelemez', () => {
    const names = groupByShelf(items, locations)
      .flatMap((r) => r.slots.flatMap((s) => s.items.map((i) => i.name)))
    expect(names).not.toContain('Sunucu')
    expect(names).not.toContain('Konumsuz kablo')
  })

  it('hiç raf kodu yoksa boş liste döner', () => {
    expect(groupByShelf(items, [{ id: 4, name: 'Bilgisayar Odası', kind: 'room' }])).toEqual([])
  })
})
