import { useEffect, useMemo, useState } from 'react'
import { panelProjeleri } from './projeVerisi'
import { PROJE_TURLERI } from './projeTurleri'
import { KucukSekmeler } from './KucukSekmeler'
import { Icon } from '../ui/Icon'
import { durumlar } from '../vitrin/icerik'
import { icerikBirlestir, type Kayitlar } from '../vitrin/siteIcerigi'

export function Projeler({ go, request }: any) {
  const [kayitlar, setKayitlar] = useState<Kayitlar>({})
  useEffect(() => {
    // Ziyaretçi ucundan farkı: üyelere özel projeler de gelir.
    request('/api/v1/site-content/full').then(setKayitlar).catch(() => {})
  }, [request])
  const t = useMemo(() => panelProjeleri(icerikBirlestir(kayitlar).projects), [kayitlar])
  const [r, setR] = useState<any>('all')
  const [a, setA] = useState<any>('')
  const [s, setS] = useState<any>(null)
  const l = t.filter(
    (e: any) =>
      (r === 'all' || e.kind === r) &&
      `${e.name} ${e.tagline} ${e.stack.join(' ')}`.toLocaleLowerCase('tr').includes(a.trim().toLocaleLowerCase('tr')),
  )
  const u = [
    {
      id: 'all',
      label: 'Hepsi',
    },
    ...Object.keys(PROJE_TURLERI).map((e: any) => ({
      id: e,
      label: PROJE_TURLERI[e],
    })),
  ]
  const d = useMemo(
    () => ({
      aktif: t.filter((e: any) => e.status === 'aktif').length,
      gelistirme: t.filter((e: any) => e.status === 'gelistirme').length,
    }),
    [t],
  )
  return (
    <section className="cl-page">
      <header className="cl-hero cl-hero--projects">
        <div>
          <p className="cl-kicker">ATÖLYE</p>
          <h1>Kulüp projeleri</h1>
          <p>
            Kulüpte yazdığımız ve kurduğumuz her şey. Kartı açınca ayrıntıyı, depoyu ve panelde ilgili sayfayı görürsün.
          </p>
        </div>
        <dl className="cl-hero__stats">
          <div>
            <dt>{t.length}</dt>
            <dd>proje</dd>
          </div>
          <div>
            <dt>{d.aktif}</dt>
            <dd>kullanımda</dd>
          </div>
          <div>
            <dt>{d.gelistirme}</dt>
            <dd>geliştiriliyor</dd>
          </div>
        </dl>
      </header>
      <div className="cl-toolbar">
        <KucukSekmeler items={u} active={r} onChange={setR} label="Proje türü" />
        <label className="cl-search">
          <Icon name="search" size={15} />
          <input
            value={a}
            onChange={(e: any) => setA(e.target.value)}
            placeholder="Proje ya da teknoloji ara"
            aria-label="Proje ara"
          />
        </label>
      </div>
      <div className="cl-projects">
        {l.map((t: any) => {
          const r = s === t.id
          return (
            <article key={t.id} className={`cl-project cl-project--${t.kind}${r ? ' is-open' : ''}`}>
              <button className="cl-project__head" aria-expanded={r} onClick={() => setS(r ? null : t.id)}>
                <span className="cl-project__meta">
                  <span className="cl-chip">{PROJE_TURLERI[t.kind]}</span>
                  <span className={`cl-status cl-status--${t.status}`}>
                    <i />
                    {durumlar[t.status]}
                  </span>
                  {!t.public && (
                    <span className="cl-chip cl-chip--lock">
                      <Icon name="lock" size={11} />
                      {' Üyelere özel'}
                    </span>
                  )}
                </span>
                <strong>{t.name}</strong>
                <span className="cl-project__tag">{t.tagline}</span>
                <Icon name="chevronDown" size={16} className="cl-project__caret" />
              </button>
              {r && (
                <div className="cl-project__body">
                  <p>{t.detail}</p>
                  <ul className="cl-stack">
                    {t.stack.map((e: any) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                  <div className="cl-project__actions">
                    {t.view && (
                      <button className="primary-button small" onClick={() => go(t.view)}>
                        {'Panelde aç '}
                        <Icon name="chevronRight" size={13} />
                      </button>
                    )}
                    {t.link && (
                      <a className="ghost-button small" href={t.link.href} target="_blank" rel="noopener noreferrer">
                        {t.link.label}
                        {' ↗'}
                      </a>
                    )}
                    {t.privateRepo && (
                      <a
                        className="ghost-button small"
                        href={`https://github.com/${t.privateRepo}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Icon name="lock" size={12} /> {t.privateRepo}
                      </a>
                    )}
                  </div>
                  {t.privateRepo && (
                    <small className="cl-muted">Özel depo: erişim için depo sahibinden davet iste.</small>
                  )}
                </div>
              )}
            </article>
          )
        })}
        {l.length === 0 && <p className="cl-empty">Bu aramayla eşleşen proje yok.</p>}
      </div>
    </section>
  )
}
