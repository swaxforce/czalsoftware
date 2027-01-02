import { driveThumbnailUrl } from '../imageUrl'
import { stokAdresi } from '../site'
import type { View } from '../Sidebar'
import type { Plan, Publication } from '../Pages'
import { Icon } from '../ui/Icon'
import { gunAnahtari, gunEtiketi, selamla, tariheCevir, uzunGun } from './tarih'
import { sonUygulamalar, useUygulamalar, type Uygulama } from './uygulamaListesi'

/** Bitmemiş ve günü geçmemiş planlar, en yakını başta. */
export function yaklasanPlanlar(plans: Plan[], now: Date): Plan[] {
  const bugun = gunAnahtari(now)
  return plans
    .filter((p) => p.status !== 'done' && p.start_date && (p.end_date ?? p.start_date).slice(0, 10) >= bugun)
    .sort((a, b) => a.start_date!.localeCompare(b.start_date!))
}

/** Ana sitenin açılış ekranı: takvim, haberler ve uygulamalar. Stok bilgisi stok sitesindedir. */
export function GenelBakis({ name, plans, news, go, onOpenApp, now = new Date() }: {
  name: string
  plans: Plan[]
  news: Publication[]
  go: (view: View) => void
  onOpenApp: (app: Uygulama) => void
  now?: Date
}) {
  const siradaki = yaklasanPlanlar(plans, now).slice(0, 3)
  const ilk = siradaki[0]
  const kapilar = [...new Set([...sonUygulamalar(), ...useUygulamalar()])].slice(0, 2)

  return (
    <div className="gn">
      <section className="gn-hero">
        <div className="gn-hero__text">
          <p>{uzunGun(now)}</p>
          <h1>{selamla(now.getHours())}, {name}</h1>
          <p className="gn-hero__sum">
            {ilk
              ? `Sıradaki etkinlik: ${ilk.title}, ${tariheCevir(ilk.start_date!) <= now && gunEtiketi(ilk.start_date!, now) !== 'Bugün' ? 'sürüyor' : gunEtiketi(ilk.start_date!, now).toLocaleLowerCase('tr-TR')}.`
              : 'Takvimde yaklaşan etkinlik yok.'}
          </p>
          <div className="gn-hero__go">
            <button className="gn-btn gn-btn--coral" onClick={() => go('board')}>
              <Icon name="tasks" size={18} />
              Görevlere bak
            </button>
            <a className="gn-btn gn-btn--line" href={stokAdresi()} target="_blank" rel="noopener noreferrer">
              <Icon name="package" size={18} />
              Stok takip
            </a>
          </div>
        </div>
        <div className="gn-hero__seam" aria-hidden="true">
          <img src="vitrin/robot.webp" alt="" />
        </div>
      </section>

      <div className="gn-cols">
        <section className="gn-box">
          <header>
            <h2>Kulüpten haberler</h2>
            {news.length > 0 && <button className="gn-link" onClick={() => go('club')}>Hepsi</button>}
          </header>
          {news.length ? (
            <ul className="gn-news">
              {news.slice(0, 4).map((n) => (
                <li key={`${n.id}-${n.title}`}>
                  {n.image_url && (
                    <img
                      src={driveThumbnailUrl(n.image_url)}
                      alt=""
                      loading="lazy"
                      onError={(e) => { e.currentTarget.style.display = 'none' }}
                    />
                  )}
                  <div>
                    <strong>{n.title}</strong>
                    <small>{n.summary}</small>
                    <time dateTime={n.date}>{gunEtiketi(n.date, now)}</time>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="gn-quiet">Henüz duyuru yok.</p>
          )}
        </section>

        <div className="gn-side">
          <section className="gn-box">
            <header>
              <h2>Sırada ne var?</h2>
              <button className="gn-link" onClick={() => go('plans')}>Takvim</button>
            </header>
            {siradaki.length ? (
              <ol className="gn-next">
                {siradaki.map((p) => {
                  const gun = tariheCevir(p.start_date!)
                  const etiket = gunEtiketi(p.start_date!, now)
                  return (
                    <li key={p.id}>
                      <span className="gn-day" aria-hidden="true">
                        <b>{gun.getDate()}</b>
                        {gun.toLocaleDateString('tr-TR', { month: 'short' })}
                      </span>
                      <div>
                        <strong>{p.title}</strong>
                        <small>
                          {[gun <= now && etiket !== 'Bugün' ? 'Sürüyor' : etiket, p.summary].filter(Boolean).join(', ')}
                        </small>
                      </div>
                    </li>
                  )
                })}
              </ol>
            ) : (
              <p className="gn-quiet">Takvimde yaklaşan etkinlik yok.</p>
            )}
          </section>
        </div>
      </div>

      <section className="gn-box gn-box--duz">
        <header>
          <h2>Uygulamalar</h2>
          <button className="gn-link" onClick={() => go('apps')}>Hepsi</button>
        </header>
        <div className="gn-doors">
          {kapilar.map((u) => (
            <button key={u.id} onClick={() => onOpenApp(u)}>
              <img src={u.gorsel} alt="" loading="lazy" />
              <span>
                <strong>{u.ad}</strong>
                <small>{u.is}</small>
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
