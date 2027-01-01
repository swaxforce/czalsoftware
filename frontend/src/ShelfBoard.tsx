import { groupByShelf, shelfRowLabel } from './shelf'
import { useState } from 'react'

export function ShelfBoard({ items, locations, emptyHint }: any) {
  const r = groupByShelf(items, locations)
  const [i, setI] = useState<any>(null)
  return r.length === 0 ? (
    <p className="empty">
      {emptyHint ?? 'Henüz raf kodu girilmemiş. Ürün eklerken “A3” gibi bir kod yaz, raf kendiliğinden oluşur.'}
    </p>
  ) : (
    <div className="rf">
      {r.map((e: any) => (
        <section key={e.row}>
          <h2>
            {shelfRowLabel(e.row)}
            <span>
              <b>{e.count}</b>
              {' ürün, '}
              {e.quantity}
              {' adet'}
            </span>
          </h2>
          <div className="rf-plank">
            {e.slots.map((t: any) => {
              const n = `${e.row}${t.slot}`
              return (
                <button key={t.slot} type="button" aria-expanded={i === n} onClick={() => setI(i === n ? null : n)}>
                  <span className="ev-tag">{n}</span>
                  <ul>
                    {t.items.map((e: any) => (
                      <li key={e.id} className={e.quantity <= (e.min_quantity ?? -1) ? 'is-low' : undefined}>
                        <span>{e.name}</span>
                        <b>{e.quantity}</b>
                      </li>
                    ))}
                  </ul>
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
