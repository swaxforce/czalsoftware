import { ODALAR, ODA_DEMO_URL, jsonOku, jsonYaz } from './projeVerisi'
import { useEffect, useState } from 'react'
import { Icon } from '../ui/Icon'

export const ODA_DEMO_ANAHTARI = 'czal-oda-demo'
export function bosOda(e: any) {
  return {
    light: false,
    door: false,
    pcs: Array.from(
      {
        length: e,
      },
      () => false,
    ),
    log: [],
  }
}
export function RobotikOdasi() {
  const t = ODALAR[0]
  const [n, setN] = useState<any>(() => {
    const e = jsonOku(ODA_DEMO_ANAHTARI, null)
    return e && Array.isArray(e.pcs) && e.pcs.length === t.pcs ? e : bosOda(t.pcs)
  })
  const [i, setI] = useState(false)
  useEffect(() => {
    jsonYaz(ODA_DEMO_ANAHTARI, n)
  }, [n])
  const o = (e: any, t: any) =>
    setN((n: any) => {
      const r = e(n)
      return {
        ...r,
        log: [
          {
            at: Date.now(),
            text: t,
          },
          ...r.log,
        ].slice(0, 12),
      }
    })
  const s = n.pcs.filter(Boolean).length
  const c = !n.light && s === 0
  return (
    <section className="cl-page">
      <header className={`cl-hero cl-hero--room${n.light ? ' is-lit' : ''}`}>
        <div>
          <p className="cl-kicker">ROBOTİK ODASI</p>
          <h1>Odayı izle</h1>
          <p>
            {'Işık, kapı ve bilgisayarların durumu. Şu an '}
            <strong>demo modu</strong>: durumlar elle işaretlenir. Kuzgun, Veyon ya da kamera bağlanınca kendiliğinden
            gelecek.
          </p>
        </div>
        <div className="cl-pills">
          <span className="cl-pill">
            <i className="cl-dot cl-dot--demo" />
            Demo bağlantısı
          </span>
          <span className={`cl-pill${n.light ? ' is-on' : ''}`}>
            <i className={`cl-dot${n.light ? ' cl-dot--light' : ''}`} />
            {n.light ? 'Işık açık' : 'Işık kapalı'}
          </span>
          <span className={`cl-pill${n.door ? ' is-ok' : ''}`}>
            <i className={`cl-dot${n.door ? ' cl-dot--ok' : ''}`} />
            {n.door ? 'Kapı açık' : 'Kapı kapalı'}
          </span>
        </div>
      </header>
      <div className="cl-room-grid">
        <div className="cl-card">
          <div className="cl-card__head">
            <h2>Oda planı</h2>
            <span className="cl-muted">
              {s}
              {' / '}
              {t.pcs}
              {' bilgisayar açık'}
            </span>
          </div>
          <div className={`cl-room${n.light ? ' is-lit' : ''}`} aria-label="Oda planı">
            <div className="cl-room__board" aria-hidden="true">
              Akıllı tahta
            </div>
            <div className="cl-room__pcs">
              {n.pcs.map((e: any, t: any) => (
                <button
                  key={t}
                  className={`cl-pc${e ? ' on' : ''}`}
                  aria-pressed={e}
                  aria-label={`Bilgisayar ${t + 1} ${e ? 'açık' : 'kapalı'}`}
                  onClick={() =>
                    o(
                      (e: any) => ({
                        ...e,
                        pcs: e.pcs.map((e: any, n: any) => (n === t ? !e : e)),
                      }),
                      `Bilgisayar ${t + 1} ${e ? 'kapalı' : 'açık'} işaretlendi`,
                    )
                  }
                >
                  <Icon name="computer" size={20} />
                  <span>{t + 1}</span>
                </button>
              ))}
            </div>
            <div className={`cl-room__door${n.door ? ' open' : ''}`}>
              <i />
              {n.door ? 'Kapı açık' : 'Kapı'}
            </div>
          </div>
          {c && (
            <p className="cl-hint">
              <Icon name="away" size={14} />
              {' Işık kapalı ve hiçbir bilgisayar açık değil: oda boş olabilir.'}
            </p>
          )}
          <div className="cl-actions">
            <button
              className="ghost-button small"
              onClick={() =>
                o(
                  (e: any) => ({
                    ...e,
                    pcs: e.pcs.map(() => true),
                  }),
                  'Bütün bilgisayarlar açık işaretlendi',
                )
              }
            >
              Hepsi açık
            </button>
            <button
              className="ghost-button small"
              onClick={() =>
                o(
                  (e: any) => ({
                    ...e,
                    pcs: e.pcs.map(() => false),
                  }),
                  'Bütün bilgisayarlar kapalı işaretlendi',
                )
              }
            >
              Hepsi kapalı
            </button>
          </div>
        </div>
        <div className="cl-side">
          <div className="cl-card">
            <h2>Kontrol</h2>
            <div className="cl-tiles">
              <button
                className={`cl-tile cl-tile--light${n.light ? ' on' : ''}`}
                aria-pressed={n.light}
                onClick={() =>
                  o(
                    (e: any) => ({
                      ...e,
                      light: !e.light,
                    }),
                    n.light ? 'Işık kapatıldı (demo)' : 'Işık açıldı (demo)',
                  )
                }
              >
                <Icon name="sun" size={22} />
                <strong>Işık</strong>
                <small>
                  {n.light ? 'Açık' : 'Kapalı'}
                  {' · demo'}
                </small>
              </button>
              <button
                className={`cl-tile cl-tile--door${n.door ? ' on' : ''}`}
                aria-pressed={n.door}
                onClick={() =>
                  o(
                    (e: any) => ({
                      ...e,
                      door: !e.door,
                    }),
                    n.door ? 'Kapı kapandı olarak işaretlendi' : 'Kapı açık olarak işaretlendi',
                  )
                }
              >
                <Icon name="lock" size={22} />
                <strong>Kapı</strong>
                <small>
                  {n.door ? 'Açık' : 'Kapalı'}
                  {' · yalnız durum'}
                </small>
              </button>
            </div>
            <p className="cl-note">
              <Icon name="alert" size={14} />
              {
                " Kapı bu siteden açılmaz. Gerçek komut, odadaki Bluetooth'a bağlı ve doğrulanmış telefondaki Robotik Odası uygulamasından gider."
              }
            </p>
          </div>
          <div className="cl-card">
            <h2>Son olaylar</h2>
            {n.log.length === 0 ? (
              <p className="cl-muted">Henüz olay yok. Bir bilgisayara ya da ışığa dokun.</p>
            ) : (
              <ol className="cl-log">
                {n.log.map((e: any) => (
                  <li key={e.at + e.text}>
                    <time>
                      {new Date(e.at).toLocaleTimeString('tr-TR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </time>
                    {e.text}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
        <div className="cl-card cl-demo">
          <div className="cl-card__head">
            <div>
              <h2>Robotik Odası uygulaması</h2>
              <p className="cl-muted">
                Telefondaki kapı ve ışık uygulamasının demo sürümü. Donanım olmadan simülatörle çalışır.
              </p>
            </div>
            <a className="ghost-button small" href={ODA_DEMO_URL} target="_blank" rel="noopener noreferrer">
              Yeni sekmede aç ↗
            </a>
          </div>
          {i ? (
            <div className="cl-phone">
              <iframe
                src={ODA_DEMO_URL}
                title="Robotik Odası uygulaması demo"
                loading="lazy"
                sandbox="allow-scripts allow-same-origin"
              />
            </div>
          ) : (
            <button className="cl-demo__start" onClick={() => setI(true)}>
              <Icon name="robot" size={22} />
              {' Demoyu burada başlat'}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
