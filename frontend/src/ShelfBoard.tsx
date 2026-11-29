import { useState } from 'react'
import { Icon } from './ui/Icon'
import { groupByShelf, shelfRowLabel } from './shelf'

/**
 * Raf düzeni: satır satır (A, B, C …) katlanır liste.
 * Satıra tıklayınca gözler açılır, içinde hangi ekipmandan kaç adet var görünür.
 * Envanter ve Kulüp alanları ekranları aynı bileşeni kullanır → raf her zaman
 * ürünlerle senkron (ikisi de aynı items + locations verisinden türetilir).
 */
export function ShelfBoard({ items, locations, emptyHint }: {
  items: any[]
  locations: { id: number; name: string; kind?: string | null }[]
  emptyHint?: string
}) {
  const rows = groupByShelf(items, locations)
  const [open, setOpen] = useState<string | null>(null)

  if (rows.length === 0) {
    return (
      <p className="empty">
        <span className="empty-illustration" aria-hidden="true"><Icon name="package" size={18} /></span>
        {emptyHint ?? 'Henüz raf kodu girilmemiş. Ürün eklerken “A3” gibi bir kod yaz — satır kendiliğinden oluşur.'}
      </p>
    )
  }

  return (
    <div className="shelf-board">
      {rows.map((r) => {
        const isOpen = open === r.row
        return (
          <article key={r.row} className={isOpen ? 'shelf-line open' : 'shelf-line'}>
            <button
              className="shelf-line-head"
              onClick={() => setOpen(isOpen ? null : r.row)}
              aria-expanded={isOpen}
            >
              <span className="shelf-tag">{shelfRowLabel(r.row)}</span>
              <span className="shelf-line-meta">
                <b>{r.count}</b> ürün · <b>{r.quantity}</b> adet · {r.slots.length} göz
              </span>
              <span className="shelf-caret" aria-hidden="true">{isOpen ? '▲' : '▼'}</span>
            </button>

            {isOpen && (
              <div className="shelf-slots">
                {r.slots.map((s) => (
                  <div key={s.slot} className={s.items.length ? 'shelf-slot' : 'shelf-slot empty'}>
                    <strong>{r.row}{s.slot}</strong>
                    {s.items.length === 0
                      ? <small className="muted">boş göz</small>
                      : s.items.map((it) => (
                        <small key={it.id}>
                          {it.name}
                          <em className="shelf-qty">{it.quantity} adet</em>
                        </small>
                      ))}
                  </div>
                ))}
              </div>
            )}
          </article>
        )
      })}
    </div>
  )
}
