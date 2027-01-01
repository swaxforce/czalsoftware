import { Fragment, useMemo, type ReactNode, type RefObject } from 'react'
import type { Assignment, Category, Item } from '../Pages'
import { ShelfBoard } from '../ShelfBoard'
import { parseShelfCode } from '../shelf'
import { Icon } from '../ui/Icon'
import { DahaMenusu, type MenuSatiri } from './DahaMenusu'
import { gunEtiketi } from './tarih'

/** Ürünün durduğu yer: adı ve raf koduysa kodu ("A3"). */
export function rafBilgisi(item: Item, locations: any[]): { code: string | null; name: string } {
  const name = item.location_id == null ? '' : (locations.find((l) => l.id === item.location_id)?.name ?? '')
  return { code: parseShelfCode(name)?.code ?? null, name }
}

export type StokSekmesi = 'items' | 'shelves' | 'low' | 'loans'
export type StokSirasi = 'name' | 'stock' | 'low' | 'new'

/** Stok sayfası: liste, azalanlar, üyelerdekiler ve raf görünümü. */
export function Envanter({
  staff,
  items,
  visible,
  categories,
  locations,
  loans,
  low,
  view,
  setView,
  search,
  setSearch,
  searchRef,
  category,
  setCategory,
  sort,
  setSort,
  statusLabels,
  userName,
  itemName,
  headMenu,
  rowMenu,
  onAssign,
  onRestock,
  onReturn,
  onAsk,
  onAdd,
  addPanel,
  now = new Date(),
}: {
  staff: boolean
  items: Item[]
  visible: Item[]
  categories: Category[]
  locations: any[]
  loans: Assignment[]
  low: Item[]
  view: StokSekmesi
  setView: (v: StokSekmesi) => void
  search: string
  setSearch: (v: string) => void
  searchRef: RefObject<HTMLInputElement | null>
  category: string
  setCategory: (v: string) => void
  sort: StokSirasi
  setSort: (v: StokSirasi) => void
  statusLabels: Record<string, string>
  userName: (id: number) => string
  itemName: (id: number) => string
  headMenu: MenuSatiri[]
  rowMenu: (id: number) => MenuSatiri[]
  onAssign: (id: number) => void
  onRestock: (id: number) => void
  onReturn: (id: number) => void
  onAsk: () => void
  onAdd: () => void
  /** Açıksa "Ürün ekle" formu. */
  addPanel: ReactNode
  now?: Date
}) {
  const k = useMemo(() => new Set<any>(low.map((e: any) => e.id)), [low])
  const A = view === 'low' ? visible.filter((e: any) => k.has(e.id)) : visible
  const j = search !== '' || category !== 'all'
  const M = () => {
    setSearch('')
    setCategory('all')
  }
  const N = [
    {
      id: 'items',
      label: 'Hepsi',
      count: items.length,
    },
    {
      id: 'low',
      label: 'Azalanlar',
      count: low.length,
    },
    {
      id: 'loans',
      label: 'Üyelerde',
      count: loans.length,
    },
    {
      id: 'shelves',
      label: 'Raflar',
    },
  ]
  const P = view === 'items' || view === 'low'
  return (
    <div className="ev">
      {addPanel ?? (
        <Fragment>
          <header className="ev-head">
            <h1>Ne arıyorsun?</h1>
            {staff && (
              <button className="gn-btn gn-btn--coral ev-add" onClick={onAdd}>
                <Icon name="add" size={18} />
                <span>Ürün ekle</span>
              </button>
            )}
            {staff && <DahaMenusu label="Kategori, QR ve dışa aktarma" items={headMenu} />}
            <label className="ev-search">
              <Icon name="search" size={22} />
              <input
                ref={searchRef}
                type="search"
                aria-label="Envanterde ara"
                placeholder="Parça, raf, kategori ya da seri no"
                value={search}
                onChange={(e: any) => {
                  setSearch(e.target.value)
                  if (!P) {
                    setView('items')
                  }
                }}
              />
            </label>
          </header>
          <div className="ev-views" role="tablist" aria-label="Stok görünümü">
            {N.map((e: any) => (
              <button key={e.id} type="button" role="tab" aria-selected={view === e.id} onClick={() => setView(e.id)}>
                {e.label}
                {e.count !== undefined && <b>{e.count}</b>}
              </button>
            ))}
          </div>
          {P && (
            <section className="gn-box ev-list" aria-label={view === 'low' ? 'Azalan ürünler' : 'Ürünler'}>
              <div className="ev-tools">
                <span role="status">{j ? `${A.length} sonuç` : `${A.length} ürün`}</span>
                <select value={category} onChange={(e: any) => setCategory(e.target.value)} aria-label="Kategori">
                  <option value="all">Tüm kategoriler</option>
                  {categories.map((e: any) => (
                    <option key={e.id} value={String(e.id)}>
                      {e.name}
                    </option>
                  ))}
                </select>
                <select value={sort} onChange={(e: any) => setSort(e.target.value)} aria-label="Sıralama">
                  <option value="name">Ada göre</option>
                  <option value="low">Eksik olan önce</option>
                  <option value="stock">Çok olan önce</option>
                  <option value="new">Yeni eklenen önce</option>
                </select>
              </div>
              <ul className="ev-rows">
                {A.map((t: any) => {
                  const n = rafBilgisi(t, locations)
                  const a = k.has(t.id)
                  return (
                    <li key={t.id}>
                      <span className={`ev-tag${n.code ? '' : ' is-none'}`} title={n.name || undefined}>
                        {n.code ?? (n.name ? <Icon name="location" size={18} /> : '?')}
                      </span>
                      <div className="ev-name">
                        <strong>{t.name}</strong>
                        <small>
                          {[
                            n.code ? '' : n.name || 'Yeri yazılmamış',
                            categories.find((e: any) => e.id === t.category_id)?.name,
                            t.serial_number,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </small>
                        {t.status !== 'available' && (
                          <span className={`status ${t.status}`}>{statusLabels[t.status] ?? t.status}</span>
                        )}
                      </div>
                      <p className={`ev-qty${a ? ' is-low' : ''}`}>
                        <b>{t.quantity}</b>
                        {' adet'}
                        {a && (
                          <small>{t.quantity === t.min_quantity ? 'tam sınırda' : `en az ${t.min_quantity}`}</small>
                        )}
                      </p>
                      {staff ? (
                        <Fragment>
                          {view === 'low' ? (
                            <button
                              className="gn-btn ev-main"
                              aria-label={`${t.name} için stok gir`}
                              onClick={() => onRestock(t.id)}
                            >
                              Stok gir
                            </button>
                          ) : (
                            <button
                              className="gn-btn ev-main"
                              aria-label={`${t.name} ürününü zimmetle`}
                              onClick={() => onAssign(t.id)}
                            >
                              Zimmetle
                            </button>
                          )}
                          <DahaMenusu
                            label={`${t.name} için işlemler`}
                            items={[
                              {
                                label: 'Zimmetle',
                                icon: 'transfer',
                                onClick: () => onAssign(t.id),
                              },
                              ...rowMenu(t.id),
                            ]}
                          />
                        </Fragment>
                      ) : (
                        t.quantity > 0 &&
                        t.status === 'available' && (
                          <button className="gn-btn ev-main" onClick={onAsk}>
                            Ödünç iste
                          </button>
                        )
                      )}
                    </li>
                  )
                })}
              </ul>
              {A.length === 0 && (
                <div className="ev-none">
                  <p>
                    {items.length === 0
                      ? staff
                        ? 'Envanter boş. İlk ürünü ekleyerek başla.'
                        : 'Envantere henüz ürün eklenmemiş.'
                      : j
                        ? `${search ? `“${search}” için sonuç yok.` : 'Bu kategoride ürün yok.'} Yazımı kontrol et ya da filtreyi kaldır.`
                        : 'Azalan ürün yok, stoklar yerinde.'}
                  </p>
                  {items.length > 0 && j && (
                    <button className="gn-btn" onClick={M}>
                      Filtreyi kaldır
                    </button>
                  )}
                  {items.length === 0 && staff && (
                    <button className="gn-btn gn-btn--coral" onClick={onAdd}>
                      Ürün ekle
                    </button>
                  )}
                </div>
              )}
            </section>
          )}
          {view === 'shelves' && <ShelfBoard items={items} locations={locations} />}
          {view === 'loans' && (
            <section className="gn-box" aria-label="Üyelerdeki parçalar">
              <ul className="ev-rows">
                {loans.map((t: any) => {
                  const n = !!t.due_date && new Date(`${t.due_date.slice(0, 10)}T23:59:59`) < now
                  return (
                    <li key={t.id}>
                      <span className="ev-tag is-none">
                        <Icon name="user" size={20} />
                      </span>
                      <div className="ev-name">
                        <strong>{itemName(t.item_id)}</strong>
                        <small>
                          {userName(t.user_id)}
                          {t.due_date && (
                            <Fragment>
                              {', '}
                              <span className={n ? 'is-late' : undefined}>
                                {n ? 'iade günü geçti' : 'iade'}
                                {': '}
                                {gunEtiketi(t.due_date, now)}
                              </span>
                            </Fragment>
                          )}
                        </small>
                      </div>
                      <p className="ev-qty">
                        <b>{t.quantity - (t.returned_quantity ?? 0)}</b>
                        {' adet'}
                        {t.returned_quantity ? (
                          <small>
                            {t.returned_quantity}
                            {' iade edildi'}
                          </small>
                        ) : null}
                      </p>
                      {staff && (
                        <button className="gn-btn ev-main is-kept" onClick={() => onReturn(t.id)}>
                          İade al
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
              {loans.length === 0 && <p className="ev-none">Üyelerde parça yok, hepsi rafta.</p>}
            </section>
          )}
        </Fragment>
      )}
    </div>
  )
}
