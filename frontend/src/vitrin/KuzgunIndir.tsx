import { useState } from 'react'

/**
 * Kulübün görev uygulaması: ne olduğu, açma ve indirme düğmeleri ve kurulum adımları.
 * Dosyanın adresi burada yoktur; sunucu onu yalnız giriş yapmış üyeye verir.
 */
export function KuzgunIndir({ kuzgun, girisli, onIndir }: {
  kuzgun: any
  girisli?: boolean
  onIndir?: () => Promise<void> | void
}) {
  const [hata, setHata] = useState('')
  if (!kuzgun?.show) return null
  const indir = async () => {
    setHata('')
    try {
      await onIndir?.()
    } catch (e) {
      setHata(e instanceof Error ? e.message : 'İndirme başlatılamadı.')
    }
  }
  return (
    <section className="vt-wrap vt-section" id="kuzgun" aria-labelledby="kuzgun-b">
      <div className={kuzgun.steps?.length > 0 ? 'vt-arena' : 'vt-arena vt-arena--tek'}>
        <div className="vt-arena__bilgi">
          <h2 id="kuzgun-b">{kuzgun.title}</h2>
          <p>{kuzgun.text}</p>
          <div className="vt-arena__dugmeler">
            {girisli && kuzgun.web && (
              <a className="vt-btn vt-btn--coral" href={kuzgun.web} target="_blank" rel="noopener noreferrer">Kuzgun’u aç</a>
            )}
            <button
              type="button"
              className={`vt-btn ${girisli && kuzgun.web ? 'vt-btn--line' : 'vt-btn--coral'}`}
              onClick={() => void indir()}
            >
              {girisli ? kuzgun.label : kuzgun.web ? 'Giriş yap, kullan' : 'Giriş yap, indir'}
            </button>
          </div>
          {hata && <p role="alert">{hata}</p>}
          {kuzgun.note && <small>{kuzgun.note}</small>}
        </div>
        {kuzgun.steps?.length > 0 && (
          <div className="vt-arena__soru">
            <h3>Nasıl kurulur?</h3>
            <ol className="vt-kurulum">
              {kuzgun.steps.map((a: any) => (
                <li key={a.title}>
                  <strong>{a.title}</strong>
                  <span>{a.text}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  )
}
