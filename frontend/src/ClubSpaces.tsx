import { useEffect, useMemo, useState } from 'react'
import { Reveal } from './Modules'
import { groupByShelf, parseShelfCode } from './shelf'
import { Icon } from './ui/Icon'
import { ShelfBoard } from './ShelfBoard'

const odaBilgisi: Record<string, string> = { room: '🖥️', cabinet: '⚡', shelf: '📦', bin: '🧰' }
const statusText: Record<string, string> = {
  available: 'Kullanılabilir',
  in_use: 'Zimmetli',
  maintenance: 'Bakımda',
  retired: 'Kullanım dışı',
}

/** JSON specs metnini anahtar/deger listesine çevirir (bozuk JSON → boş liste). */
export function parseSpecs(raw?: string | null): { key: string; value: string }[] {
  if (!raw) return []
  try {
    return Object.entries(JSON.parse(raw))
      .slice(0, 4)
      .map(([k, v]) => ({ key: k, value: String(v) }))
  } catch {
    return []
  }
}

/** Yerleşim: konum sekmeleri, raf görünümü ve tek dokunuşla ödünç talebi. */
export function ClubSpaces({
  request,
  items,
  motion,
  askForm,
  staff,
  onAddItem,
  setNotice,
  setError,
  veriSurumu,
}: any) {
  const [l, setL] = useState<any>([])
  const [d, setD] = useState<any>('')
  const [p, setP] = useState<any>([])
  const [h, setH] = useState<any>('')
  useEffect(() => {
    request('/api/v1/locations')
      .then(setL)
      .catch(() => setL([]))
    request('/api/v1/plans')
      .then(setP)
      .catch(() => setP([]))
  }, [request, veriSurumu])
  const _ = useMemo(() => groupByShelf(items, l), [items, l])
  const v = (e: any) => e.kind === 'shelf' && !!parseShelfCode(e.name)
  const y = useMemo(
    () => [
      ...(_.length > 0
        ? [
            {
              key: 'shelf',
              label: 'Raflar',
              icon: '🗄️',
              count: _.reduce((e: any, t: any) => e + t.count, 0),
            },
          ]
        : []),
      ...l
        .filter((e: any) => !v(e))
        .map((e: any) => ({
          key: `loc-${e.id}`,
          label: e.name,
          icon: odaBilgisi[e.kind],
          count: items.filter((t: any) => t.location_id === e.id).length,
        })),
      {
        key: 'projects',
        label: 'Hazır projeler',
        icon: '🚀',
        count: p.filter((e: any) => e.status === 'done').length,
      },
    ],
    [l, items, p, _],
  )
  const b = d || y[0]?.key || ''
  const S = l.find((e: any) => `loc-${e.id}` === b)
  const C = (e: any) => items.filter((t: any) => t.location_id === e)
  const w = S
    ? C(S.id).filter((e: any) => e.name.toLocaleLowerCase('tr-TR').includes(h.trim().toLocaleLowerCase('tr-TR')))
    : []
  const T =
    S && S.slots > 1
      ? Array.from({
          length: S.slots,
        }).map((_, t) => C(S.id).filter((_: any, n: number) => n % S.slots === t))
      : []
  async function E(t: any) {
    const n = await askForm({
      title: `${t.name} için ödünç talebi`,
      body: `Bu alanda ${t.quantity} adet var. Yetkili onaylayınca üzerine zimmetlenir.`,
      confirmText: 'Talebi gönder',
      fields: [
        {
          name: 'quantity',
          label: 'Kaç adet?',
          type: 'number',
          min: 1,
          max: t.quantity,
          defaultValue: '1',
        },
        {
          name: 'reason',
          label: 'Ne için kullanacaksın?',
          required: true,
          placeholder: 'örn. kulüp projesi / ders sunumu',
        },
      ],
    })
    if (n === null) {
      return
    }
    const i = Number(n.quantity || '1')
    if (!Number.isInteger(i) || i < 1 || i > t.quantity) {
      setError(`1 ile ${t.quantity} arasında bir adet gir.`)
      return
    }
    try {
      await request('/api/v1/loans', {
        method: 'POST',
        body: JSON.stringify({
          item_id: t.id,
          quantity: i,
          reason: n.reason.trim(),
        }),
      })
      setNotice('Talebin gönderildi! Yetkili onaylayınca zimmetlenir.')
    } catch (e: any) {
      setError(e instanceof Error ? e.message : 'Talep gönderilemedi.')
    }
  }
  return (
    <div className="spaces-page">
      <Reveal motion={motion}>
        <section className="club-hero">
          <div>
            <h1>Kulüpte ne nerede?</h1>
            <p className="muted">Rafları ve odaları gez, içinde ne olduğuna bak.</p>
          </div>
        </section>
      </Reveal>
      <Reveal motion={motion}>
        <div
          className="space-tabs"
          role="tablist"
          aria-label="Kulüp alanları"
          onKeyDown={(e: any) => {
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') {
              return
            }
            e.preventDefault()
            const t = y.findIndex((e: any) => e.key === b)
            if (t < 0 || y.length === 0) {
              return
            }
            const n = y[(t + (e.key === 'ArrowRight' ? 1 : y.length - 1)) % y.length]
            if (n) {
              setD(n.key)
              setH('')
            }
          }}
        >
          {y.map((e: any) => (
            <button
              key={e.key}
              role="tab"
              aria-selected={b === e.key}
              tabIndex={b === e.key ? 0 : -1}
              className={b === e.key ? 'selected' : ''}
              onClick={() => {
                setD(e.key)
                setH('')
              }}
            >
              {e.label}
              {e.count > 0 && <em>{e.count}</em>}
            </button>
          ))}
          {y.length === 0 && <p className="hint">Alan tanımı yüklenemedi.</p>}
        </div>
      </Reveal>
      {b === 'projects' && (
        <Reveal motion={motion}>
          <div className="panel">
            <div className="panel-head">
              <div>
                <h2>Hazır projeler</h2>
                <p className="muted">Biten çalışmalar. Yeni üyeler bunlardan başlayabilir.</p>
              </div>
            </div>
            <div className="project-grid">
              {p
                .filter((e: any) => e.status === 'done')
                .map((e: any) => (
                  <article key={`plan-${e.id}`} className="project-card">
                    {e.image_url && (
                      <img
                        src={e.image_url}
                        alt=""
                        loading="lazy"
                        onError={(e: any) => {
                          e.currentTarget.style.display = 'none'
                        }}
                      />
                    )}
                    <div>
                      <span className="status available">Tamamlandı</span>
                      <h3>{e.title}</h3>
                      <p>{e.summary}</p>
                      {e.content && (
                        <details>
                          <summary>Nasıl yapıldı?</summary>
                          <p>{e.content}</p>
                        </details>
                      )}
                    </div>
                  </article>
                ))}
              {p.filter((e: any) => e.status === 'done').length === 0 && (
                <p className="empty">
                  <span className="empty-illustration" aria-hidden="true">
                    <Icon name="cube" size={18} />
                  </span>
                  Henüz bitmiş proje eklenmemiş.
                </p>
              )}
            </div>
          </div>
        </Reveal>
      )}
      {b === 'shelf' && (
        <Reveal motion={motion}>
          <ShelfBoard
            items={items}
            locations={l}
            emptyHint="Henüz raf kodu girilmemiş. Envanterde ürün eklerken “A3” gibi bir kod yaz — satır kendiliğinden oluşur."
          />
        </Reveal>
      )}
      {S && (
        <Reveal motion={motion}>
          <div className="panel">
            <div className="panel-head">
              <div>
                <h2>{S.name}</h2>
                <p className="muted">
                  {S.slots > 1 ? `${S.slots} raf` : 'tek raf'}
                  {' · '}
                  {C(S.id).length}
                  {' ekipman'}
                </p>
              </div>
              <div className="toolbar">
                <input placeholder="Bu alanda ara…" value={h} onChange={(e: any) => setH(e.target.value)} />
              </div>
            </div>
            {T.length > 0 && (
              <div className="shelf-row">
                {T.map((e: any, t: any) => (
                  <div key={t} className={`shelf ${e.length ? 'full' : ''}`}>
                    <strong>
                      {'Raf '}
                      {t + 1}
                    </strong>
                    {e.length === 0 ? (
                      <small className="muted">Boş</small>
                    ) : (
                      e.map((e: any) => (
                        <small key={e.id}>
                          {'• '}
                          {e.name}
                        </small>
                      ))
                    )}
                  </div>
                ))}
              </div>
            )}
            <div className="space-grid">
              {w.map((e: any) => {
                const t = parseSpecs(e.specs)
                return (
                  <article key={e.id} className="space-card">
                    {e.image_url && (
                      <img
                        src={e.image_url}
                        alt=""
                        loading="lazy"
                        onError={(e: any) => {
                          e.currentTarget.style.display = 'none'
                        }}
                      />
                    )}
                    <div className="space-card-body">
                      <strong>{e.name}</strong>
                      <small>
                        {e.quantity}
                        {' adet'}
                        {e.serial_number ? `, ${e.serial_number}` : ''}
                      </small>
                      <span className={`status ${e.status}`}>{statusText[e.status] ?? e.status}</span>
                      {t.length > 0 && (
                        <ul className="specs-list">
                          {t.map((e: any) => (
                            <li key={e.key}>
                              <b>{e.key.toUpperCase()}</b> {e.value}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="row-actions">
                      {e.quantity > 0 && e.status === 'available' ? (
                        <button onClick={() => E(e)}>Ödünç iste</button>
                      ) : (
                        <small className="muted">{e.quantity === 0 ? 'Stokta yok' : 'Şu an ödünç alınamaz'}</small>
                      )}
                    </div>
                  </article>
                )
              })}
              {w.length === 0 && (
                <p className="empty">
                  <span className="empty-illustration" aria-hidden="true">
                    <Icon name="package" size={18} />
                  </span>
                  {C(S.id).length === 0
                    ? staff
                      ? 'Bu alana henüz ekipman atanmamış. Envanterdeki “Ürün ekle” panelinden raf koduyla ekleyebilirsin.'
                      : 'Bu alana henüz ekipman atanmamış. Ürün ekleme yetkisi senior ve admin rolünde.'
                    : 'Aramana uyan ekipman yok.'}
                  {C(S.id).length === 0 && staff && onAddItem && (
                    <button className="primary-button small" onClick={onAddItem}>
                      ＋ Envanterde ürün ekle
                    </button>
                  )}
                </p>
              )}
            </div>
          </div>
        </Reveal>
      )}
      {b !== 'projects' && b !== 'shelf' && !S && (
        <p className="empty">
          <span className="empty-illustration" aria-hidden="true">
            <Icon name="location" size={18} />
          </span>
          Bir alan seç.
        </p>
      )}
    </div>
  )
}
