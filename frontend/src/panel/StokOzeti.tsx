import type { StatsState } from '../Modules'
import type { Assignment, Item } from '../Pages'
import type { View } from '../Sidebar'
import { Icon, type IconName } from '../ui/Icon'
import { gunAnahtari, gunEtiketi, selamla, uzunGun } from './tarih'

/** Stok sitesinin açılış ekranı: azalan stok, bekleyen talepler, üzerindeki parçalar ve depo. */
export function StokOzeti({ name, staff, low, mine, itemName, data, go, onRestock, now = new Date() }: {
  name: string
  staff: boolean
  low: Item[]
  mine: Assignment[]
  itemName: (id: number) => string
  data: StatsState
  go: (view: View) => void
  onRestock: (id: number) => void
  now?: Date
}) {
  const toplam = data.stats?.totals
  const bugun = gunAnahtari(now)
  const gecikti = (a: Assignment) => Boolean(a.due_date && a.due_date.slice(0, 10) < bugun)
  const isler: Array<{ icon: IconName; text: string; view: View; action: string }> = []
  if (staff && toplam?.pending_loans) {
    isler.push({ icon: 'inbox', text: `${toplam.pending_loans} ödünç talebi onay bekliyor`, view: 'loans', action: 'Talepleri aç' })
  }
  if (staff && toplam?.open_maintenance) {
    isler.push({ icon: 'wrench', text: `${toplam.open_maintenance} arıza kaydı açık`, view: 'maintenance', action: 'Arızaları aç' })
  }
  const geciken = mine.filter(gecikti).length
  const ozet = [
    geciken ? `${geciken} parçanın iade günü geçti` : '',
    staff && low.length ? `${low.length} parçanın stoğu azaldı` : '',
    staff && toplam?.pending_loans ? `${toplam.pending_loans} talep onay bekliyor` : '',
  ].filter(Boolean)
  const enCok = Math.max(1, ...(data.stats?.by_category.map((c) => c.quantity) ?? []))

  return (
    <div className="gn">
      <section className="gn-hero">
        <div className="gn-hero__text">
          <p>{uzunGun(now)}</p>
          <h1>{selamla(now.getHours())}, {name}</h1>
          <p className="gn-hero__sum">{ozet.length ? `${ozet.join(', ')}.` : 'Şu an seni bekleyen bir iş yok.'}</p>
          <div className="gn-hero__go">
            <button className="gn-btn gn-btn--coral" onClick={() => go('inventory')}>
              <Icon name="search" size={18} />
              Parça bul
            </button>
            <button className="gn-btn gn-btn--line" onClick={() => go('loans')}>
              <Icon name="transfer" size={18} />
              Ödünç al
            </button>
          </div>
        </div>
        <div className="gn-hero__seam" aria-hidden="true">
          <img src="vitrin/circuit.webp" alt="" />
        </div>
      </section>

      <div className="gn-cols">
        {staff && (
          <section className="gn-box">
            <header>
              <h2>İlgilenmen gerekenler</h2>
              {low.length > 0 && <button className="gn-link" onClick={() => go('inventory')}>Stoğu aç</button>}
            </header>
            {isler.length > 0 && (
              <ul className="gn-todo">
                {isler.map((i) => (
                  <li key={i.view}>
                    <Icon name={i.icon} size={20} />
                    <strong>{i.text}</strong>
                    <button className="gn-btn" onClick={() => go(i.view)}>{i.action}</button>
                  </li>
                ))}
              </ul>
            )}
            {low.length > 0 && (
              <ul className="gn-low">
                {low.slice(0, 5).map((i) => (
                  <li key={i.id}>
                    <div>
                      <strong>{i.name}</strong>
                      <small>
                        {i.quantity === i.min_quantity
                          ? `${i.quantity} var, tam sınırda`
                          : `${i.quantity} var, en az ${i.min_quantity} olmalı`}
                      </small>
                      <span className={`gn-gauge${i.quantity * 2 <= i.min_quantity ? ' is-bad' : ''}`} aria-hidden="true">
                        <i style={{ width: `${Math.min(100, Math.max(4, (i.quantity / Math.max(1, i.min_quantity)) * 100))}%` }} />
                      </span>
                    </div>
                    <button className="gn-btn" aria-label={`${i.name} için stok gir`} onClick={() => onRestock(i.id)}>
                      Stok gir
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {low.length > 5 && <p className="gn-quiet">{low.length - 5} parça daha var.</p>}
            {isler.length + low.length === 0 && (
              <p className="gn-quiet">
                <Icon name="check" size={20} />
                Stoklar yerinde, bekleyen talep ya da arıza yok.
              </p>
            )}
          </section>
        )}
        <div className="gn-side">
          <section className="gn-box">
            <header>
              <h2>Sende olanlar</h2>
              {mine.length > 0 && <button className="gn-link" onClick={() => go('loans')}>Ödünç</button>}
            </header>
            {mine.length ? (
              <ul className="gn-mine">
                {mine.map((a) => (
                  <li key={a.id}>
                    <strong>{itemName(a.item_id)}</strong>
                    <small className={gecikti(a) ? 'is-late' : undefined}>
                      {a.quantity - (a.returned_quantity ?? 0)} adet
                      {a.due_date ? `, ${gecikti(a) ? 'iade günü geçti' : 'iade'}: ${gunEtiketi(a.due_date, now)}` : ''}
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="gn-quiet">Üzerinde zimmetli parça yok.</p>
            )}
          </section>
          {staff && (
            <section className="gn-box gn-depot">
              <header><h2>Depo</h2></header>
              {data.stats && toplam ? (
                <>
                  <p>
                    <b>{toplam.quantity}</b> parça, {toplam.items} çeşit.{' '}
                    {toplam.active_loans ? `${toplam.active_loans} zimmet üyelerde.` : 'Hepsi rafta.'}
                  </p>
                  <ul className="gn-bars">
                    {data.stats.by_category.map((c) => (
                      <li key={c.name}>
                        <span>{c.name}</span>
                        <b>{c.quantity}</b>
                        <i aria-hidden="true"><i style={{ width: `${Math.max(2, (c.quantity / enCok) * 100)}%` }} /></i>
                      </li>
                    ))}
                  </ul>
                  {data.stats.most_assigned.length > 0 && (
                    <>
                      <h3>En çok alınanlar</h3>
                      <ol className="gn-top">
                        {data.stats.most_assigned.slice(0, 3).map((m) => (
                          <li key={m.name}><span>{m.name}</span><small>{m.count} kez</small></li>
                        ))}
                      </ol>
                    </>
                  )}
                </>
              ) : (
                <p className="gn-quiet" role="status">
                  {data.status === 'error'
                    ? 'Depo bilgisi alınamadı. Profil menüsünden verileri yenile.'
                    : 'Depo bilgisi yükleniyor…'}
                </p>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
