/**
 * Raf kodu mantığı (hazır liste yok — kullanıcı yazar).
 *
 *   "A3"  → A bölgesi (satır), 3. göz (slot)
 *   "b 12" → B12 (küçük harf ve boşluk tolere edilir)
 *
 * Raf için dropdown yok: kod yazılır, konum kaydı yoksa "A3" adıyla
 * (kind = shelf) otomatik oluşturulur. Satırlar kodun harfinden türetilir,
 * böylece raf düzeni ile envanterdeki ekipman her zaman senkron kalır.
 */

const SHELF_CODE = /^([A-Za-zÇĞİÖŞÜçğıöşü]{1,4})[\s\-_.]*(\d{1,3})$/

export type ShelfCode = { row: string; slot: number; code: string }

/** "A3" gibi raf kodunu satır + göz olarak çözer; kod değilse null. */
export function parseShelfCode(name?: string | null): ShelfCode | null {
  const match = (name ?? '').trim().match(SHELF_CODE)
  if (!match) return null
  const row = match[1].toLocaleUpperCase('tr-TR')
  const slot = Number(match[2])
  if (!row || !Number.isInteger(slot) || slot < 1) return null
  return { row, slot, code: `${row}${slot}` }
}

/** Kullanıcının yazdığı serbest metni tek biçime indirir ("a 3" → "A3"). */
export function normalizeShelfCode(raw: string): string | null {
  return parseShelfCode(raw)?.code ?? null
}

export type ShelfSlot = { slot: number; quantity: number; items: any[] }
export type ShelfRow = { row: string; count: number; quantity: number; slots: ShelfSlot[] }

type LocationLike = { id: number; name: string; kind?: string | null }

/**
 * Ürünleri raf koduna göre satır/göz olarak gruplar.
 * Yalnızca "shelf" türündeki ve adı kod olan konumlar raf sayılır;
 * oda/dolap gibi alanlar bu görünümün dışında kalır.
 */
export function groupByShelf(items: any[], locations: LocationLike[]): ShelfRow[] {
  const byId = new Map<number, LocationLike>()
  locations.forEach((l) => byId.set(l.id, l))
  const rows = new Map<string, Map<number, any[]>>()

  items.forEach((item) => {
    const loc = item?.location_id != null ? byId.get(item.location_id) : undefined
    if (!loc || (loc.kind && loc.kind !== 'shelf')) return
    const code = parseShelfCode(loc.name)
    if (!code) return
    if (!rows.has(code.row)) rows.set(code.row, new Map())
    const slots = rows.get(code.row)!
    if (!slots.has(code.slot)) slots.set(code.slot, [])
    slots.get(code.slot)!.push(item)
  })

  return [...rows.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'tr'))
    .map(([row, slotMap]) => {
      const slots: ShelfSlot[] = [...slotMap.entries()]
        .sort(([a], [b]) => a - b)
        .map(([slot, list]) => ({
          slot,
          items: list,
          quantity: list.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0),
        }))
      const all = slots.flatMap((s) => s.items)
      return {
        row,
        slots,
        count: all.length,
        quantity: slots.reduce((sum, s) => sum + s.quantity, 0),
      }
    })
}

/** Raf taşıyıcı satırlar (satır harfleri): "Raf A", "Raf B" … */
export const shelfRowLabel = (row: string) => `Raf ${row}`
