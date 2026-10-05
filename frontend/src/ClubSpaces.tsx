import { useEffect, useMemo, useState } from 'react'
import { Reveal, type Request } from './Modules'
import { ShelfBoard } from './ShelfBoard'
import { groupByShelf, parseShelfCode } from './shelf'
import type { AskFormFn } from './Dialogs'

export type SpaceLocation = {
  id: number; name: string; kind: 'room' | 'cabinet' | 'shelf' | 'bin'
  parent_id: number | null; slots: number
}

export const kindIcon: Record<SpaceLocation['kind'], string> = {
  room: '🖥️', cabinet: '⚡', shelf: '📦', bin: '🧰',
}
const statusText: Record<string, string> = {
  available: 'Kullanılabilir', in_use: 'Zimmetli',
  maintenance: 'Bakımda', retired: 'Kullanım dışı',
}

/** JSON specs metnini anahtar/deger listesi��e çevirir (bozuk JSON → boş liste). */
export function parseSpecs(raw?: string | null): { key: string; value: string }[] {
  if (!raw) return []
  try {
    return Object.entries(JSON.parse(raw)).slice(0, 4).map(([k, v]) => ({ key: k, value: String(v) }))
  } catch {
    return []
  }
}

/**
 * Kulüp Alanları — tek sayfada sekmeli alanlar.
 *  - Hazır Projeler: bitmiş planlar (yeni üyeler kopyalayıp geliştirir)
 *  - Konum sekmeleri: Bilgisayar Odası, Elektronik, Raf, Kutu...
 * Eski SVG oda haritası yerine; ürün kartı + teknik özellik + tek tıkla ödünç talebi.
 */
export function ClubSpaces({ request, items, motion, askForm, staff, onAddItem, setNotice, setError, veriSurumu }: {
  request: Request; items: any[]; staff?: boolean; motion: boolean
  askForm: AskFormFn
  /** Staff için: boş alanda "ürün ekle" kısayolu. */
  onAddItem?: () => void
  setNotice: (m: string) => void; setError: (m: string) => void
  /**
   * Veri sürümü. Kullanıcı geri bildirimi: "değişiklikten sonra site kendini
   * oto yenilesin, eski şeyleri gösteriyor". Bu ekran konumları KENDİ
   * çektiği için, yönetim panelinde yeni raf/oda eklenince buradaki liste
   * eski kalıyordu. `veriSurumu` arttığında yeniden çekilir.
   */
  veriSurumu?: number
}) {
  const [locations, setLocations] = useState<SpaceLocation[]>([])
  const [tab, setTab] = useState<string>('')
  const [projects, setProjects] = useState<any[]>([])
  const [query, setQuery] = useState('')

  useEffect(() => {
    void request('/api/v1/locations').then(setLocations).catch(() => setLocations([]))
    void request('/api/v1/plans').then(setProjects).catch(() => setProjects([]))
    // `veriSurumu` değişince de çek: yeni raf/oda/plan eklendiğinde bu
    // ekran ESKİ listeyi göstermeye devam ediyordu.
  }, [request, veriSurumu])

  /**
   * Raf kodlu konumlar (A3, B2 …) tek sekmede toplanır: her göz ayrı sekme
   * olursa sekme şeridi kullanılamaz hale geliyordu. Raf düzeni ürünlerle
   * senkron: aynı items + locations verisinden türetilir.
   */
  const shelfRows = useMemo(() => groupByShelf(items, locations), [items, locations])
  const isShelfSlot = (l: SpaceLocation) => l.kind === 'shelf' && !!parseShelfCode(l.name)

  const tabs = useMemo(() => [
    { key: 'projects', label: 'Hazır projeler', icon: '🚀', count: projects.filter((p) => p.status === 'done').length },
    ...(shelfRows.length > 0
      ? [{
        key: 'shelf', label: 'Raf sistemi', icon: '🗄️',
        count: shelfRows.reduce((sum, r) => sum + r.count, 0),
      }]
      : []),
    ...locations.filter((l) => !isShelfSlot(l)).map((l) => ({
      key: `loc-${l.id}`, label: l.name, icon: kindIcon[l.kind],
      count: items.filter((i) => i.location_id === l.id).length,
    })),
  ], [locations, items, projects, shelfRows])

  useEffect(() => {
    if (!tab && tabs.length) setTab(tabs[0].key)
  }, [tabs, tab])

  const active = locations.find((l) => `loc-${l.id}` === tab)
  const itemsAt = (id: number) => items.filter((i) => i.location_id === id)
  const inTab = active
    ? itemsAt(active.id).filter((i) => i.name.toLocaleLowerCase('tr-TR')
      .includes(query.trim().toLocaleLowerCase('tr-TR')))
    : []
  const shelves = active && active.slots > 1
    ? Array.from({ length: active.slots }).map((_, i) =>
      itemsAt(active.id).filter((_, idx) => idx % active.slots === i))
    : []

  /** Kart üzerinden ödünç talebi: adet + gerekçe tek pencerede. */
  async function requestLoan(item: any) {
    const values = await askForm({
      title: `🎒 ${item.name} için ödünç talebi`,
      body: `Bu alanda ${item.quantity} adet var. Yetkili onaylayınca üzerine zimmetlenir.`,
      confirmText: 'Talebi gönder',
      fields: [
        { name: 'quantity', label: 'Kaç adet?', type: 'number', min: 1, max: item.quantity, defaultValue: '1' },
        {
          name: 'reason', label: 'Ne için kullanacaksın?', required: true,
          placeholder: 'örn. kulüp projesi / ders sunumu',
        },
      ],
    })
    if (values === null) return
    const quantity = Number(values.quantity || '1')
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > item.quantity) {
      setError(`1 ile ${item.quantity} arasında bir adet gir.`)
      return
    }
    try {
      await request('/api/v1/loans', {
        method: 'POST',
        body: JSON.stringify({ item_id: item.id, quantity, reason: values.reason.trim() }),
      })
      setNotice('Talebin gönderildi! Yetkili onaylayınca zimmetlenir. 🎒')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Talep gönderilemedi.')
    }
  }

  return (
    <div className="spaces-page">
      <Reveal motion={motion}>
        <section className="club-hero">
          <div>
            <p className="eyebrow">CZAL SOFTWARE · KULÜP ALANLARI</p>
            <h1>Alanlar</h1>
            <p className="muted">
              Kulüpte ne var, neredeydi: bilgisayar odası, elektronik rafları ve çalışmaya hazır projeler.
            </p>
          </div>
          <div className="club-counts">
            <span><b>{items.length}</b> ekipman</span>
            <span><b>{tabs[0]?.count ?? 0}</b> hazır proje</span>
          </div>
        </section>
      </Reveal>

      <Reveal motion={motion}>
        <div className="space-tabs" role="tablist" aria-label="Kulüp alanları"
          onKeyDown={(e) => {
            // Sekme kalıbı (WCAG 2.1.1): ok tuşlarıyla gezinilebilir olmalı.
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
            e.preventDefault()
            const i = tabs.findIndex((t) => t.key === tab)
            if (i < 0 || tabs.length === 0) return
            const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]
            if (next) { setTab(next.key); setQuery('') }
          }}
        >
          {tabs.map((t) => (
            <button
              key={t.key} role="tab" aria-selected={tab === t.key}
              tabIndex={tab === t.key ? 0 : -1}
              className={tab === t.key ? 'selected' : ''}
              onClick={() => { setTab(t.key); setQuery('') }}
            >
              <span aria-hidden="true">{t.icon}</span> {t.label}
              {t.count > 0 && <em>{t.count}</em>}
            </button>
          ))}
          {tabs.length === 0 && <p className="hint">Alan tanımı yüklenemedi.</p>}
        </div>
      </Reveal>

      {tab === 'projects' && (
        <Reveal motion={motion}>
          <div className="panel">
            <div className="panel-head">
              <div>
                <h2>🚀 Hazır projeler</h2>
                <p className="muted">
                  Kulüpte bitmiş çalışmalar — yeni üyeler bunları kopyalayıp geliştirebilir.
                </p>
              </div>
            </div>
            <div className="project-grid">
              {projects.filter((p) => p.status === 'done').map((p) => (
                <article key={`plan-${p.id}`} className="project-card">
                  {p.image_url && (
                    <img src={p.image_url} alt="" loading="lazy"
                      onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} />
                  )}
                  <div>
                    <span className="status available">✅ Tamamlandı</span>
                    <h3>{p.title}</h3>
                    <p>{p.summary}</p>
                    {p.content && <details><summary>Nasıl yapıldı?</summary><p>{p.content}</p></details>}
                  </div>
                </article>
              ))}
              {projects.filter((p) => p.status === 'done').length === 0 && (
                <p className="empty">
                  <span className="empty-illustration" aria-hidden="true">🚀</span>
                  Henüz hazır proje yok. Yönetim panelinden plan ekleyebilirsin.
                </p>
              )}
            </div>
          </div>
        </Reveal>
      )}


      {tab === 'shelf' && (
        <Reveal motion={motion}>
          <div className="panel">
            <div className="panel-head">
              <div>
                <h2>🗄️ Raf sistemi</h2>
                <p className="muted">
                  {shelfRows.length} satır · ürün eklerken yazdığın raf kodlarından (A3, B2 …) otomatik oluşur.
                </p>
              </div>
            </div>
            <ShelfBoard
              items={items}
              locations={locations}
              emptyHint={'Henüz raf kodu girilmemiş. Envanterde ürün eklerken “A3” gibi bir kod yaz — satır kendiliğinden oluşur.'}
            />
          </div>
        </Reveal>
      )}

      {active && (
        <Reveal motion={motion}>
          <div className="panel">
            <div className="panel-head">
              <div>
                <h2>{kindIcon[active.kind]} {active.name}</h2>
                <p className="muted">
                  {active.slots > 1 ? `${active.slots} raf` : 'tek raf'} · {itemsAt(active.id).length} ekipman
                </p>
              </div>
              <div className="toolbar">
                <input
                  placeholder="Bu alanda ara…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
            </div>

            {shelves.length > 0 && (
              <div className="shelf-row">
                {shelves.map((bucket, i) => (
                  <div key={i} className={`shelf ${bucket.length ? 'full' : ''}`}>
                    <strong>Raf {i + 1}</strong>
                    {bucket.length === 0
                      ? <small className="muted">Boş</small>
                      : bucket.map((it) => <small key={it.id}>• {it.name}</small>)}
                  </div>
                ))}
              </div>
            )}

            <div className="space-grid">
              {inTab.map((item) => {
                const specs = parseSpecs(item.specs)
                return (
                  <article key={item.id} className="space-card">
                    {item.image_url && (
                      <img src={item.image_url} alt="" loading="lazy"
                        onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} />
                    )}
                    <div className="space-card-body">
                      <strong>{item.name}</strong>
                      <small>{item.serial_number || 'seri no yok'} · {item.quantity} adet</small>
                      <span className={`status ${item.status}`}>
                        {statusText[item.status] ?? item.status}
                      </span>
                      {specs.length > 0 && (
                        <ul className="specs-list">
                          {specs.map((s) => <li key={s.key}><b>{s.key.toUpperCase()}</b> {s.value}</li>)}
                        </ul>
                      )}
                    </div>
                    <div className="row-actions">
                      {item.quantity > 0 && item.status === 'available' ? (
                        <button onClick={() => requestLoan(item)}>🎒 Ödünç iste</button>
                      ) : (
                        <small className="muted">
                          {item.quantity === 0 ? 'Stokta yok' : 'Şu an ödünç alınamaz'}
                        </small>
                      )}
                    </div>
                  </article>
                )
              })}
              {inTab.length === 0 && (
                <p className="empty">
                  <span className="empty-illustration" aria-hidden="true">{kindIcon[active.kind]}</span>
                  {itemsAt(active.id).length === 0
                    ? (staff
                      ? 'Bu alana henüz ekipman atanmamış. Envanterdeki “Ürün ekle” panelinden raf koduyla ekleyebilirsin.'
                      : 'Bu alana henüz ekipman atanmamış. Ürün ekleme yetkisi senior ve admin rolünde.')
                    : 'Aramana uyan ekipman yok.'}
                  {itemsAt(active.id).length === 0 && staff && onAddItem && (
                    <button className="primary-button small" onClick={onAddItem}>＋ Envanterde ürün ekle</button>
                  )}
                </p>
              )}
            </div>
          </div>
        </Reveal>
      )}

      {tab !== 'projects' && !active && (
        <p className="empty">
          <span className="empty-illustration" aria-hidden="true">🧭</span>
          Bir alan seç.
        </p>
      )}
    </div>
  )
}

