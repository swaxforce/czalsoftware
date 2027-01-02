import { useState } from 'react'
import { sonUygulamalar, useUygulamalar } from './uygulamaListesi'
import { Icon } from '../ui/Icon'

export function Uygulamalar({ onOpen, onIndir }: any) {
  const [t] = useState<any>(() => sonUygulamalar()[0])
  const hepsi = useUygulamalar()
  const n = hepsi.filter((e: any) => e.ac.tur !== 'hazirlaniyor')
  const r = hepsi.filter((e: any) => e.ac.tur === 'hazirlaniyor')
  return (
    <div className="uy">
      <h1>Uygulamalar</h1>
      {t && (
        <section className="uy-son" aria-label="En son açtığın uygulama">
          <div>
            <p>En son bunu açtın</p>
            <h2>{t.ad}</h2>
            <button type="button" className="gn-btn gn-btn--coral" onClick={() => onOpen(t)}>
              Yeniden aç
            </button>
          </div>
          {t.gorsel && (
            <div className="gn-hero__seam" aria-hidden="true">
              <img src={t.gorsel} alt="" />
            </div>
          )}
        </section>
      )}
      <ul className="uy-liste">
        {n.map((t: any) => (
          <li key={t.id}>
            <button type="button" onClick={() => onOpen(t)}>
              <span className="ev-tag">
                <Icon name={t.simge} size={22} />
              </span>
              <span>
                <strong>{t.ad}</strong>
                <small>{t.is}</small>
              </span>
              {t.ac.tur === 'web' ? (
                <span className="cz-dis" aria-hidden="true">↗</span>
              ) : (
                <Icon name={t.ac.tur === 'indir' ? 'download' : 'chevronRight'} size={20} />
              )}
            </button>
            {t.ac.tur === 'web' && (
              <button type="button" className="uy-indir" onClick={onIndir}>
                <Icon name="download" size={18} />
                Windows için indir
              </button>
            )}
          </li>
        ))}
      </ul>
      <section>
        <h2>Hazırlananlar</h2>
        <ul className="uy-liste is-bekliyor">
          {r.map((e: any) => (
            <li key={e.id}>
              <span className="ev-tag">
                <Icon name={e.simge} size={22} />
              </span>
              <span>
                <strong>{e.ad}</strong>
                <small>{e.is}</small>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
