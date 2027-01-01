import { useState } from 'react'
import { YENI_SEKME } from './Vitrin'

/** Cevap şıkların arasında değilse soru çizilmez; panelde yarım kalan kayıt siteyi bozmasın. */
export const soruVarMi = (a: any) => Boolean(a.code && a.answer && a.options?.length > 1 && a.options.includes(a.answer))

/** Kod Arena tanıtımı ve siteden ayrılmadan çözülen bir örnek soru. */
export function ArenaBolumu({ arena }: { arena: any }) {
  const [secilen, setSecilen] = useState<string | null>(null)
  const dogru = secilen === arena.answer
  return (
    <section className="vt-wrap vt-section" id="kod-arena" aria-labelledby="kod-arena-b">
      <div className={soruVarMi(arena) ? 'vt-arena' : 'vt-arena vt-arena--tek'}>
        <div className="vt-arena__bilgi">
          <h2 id="kod-arena-b">{arena.title}</h2>
          <p>{arena.text}</p>
          {arena.features?.length > 0 && (
            <ul>
              {arena.features.map((f: string) => <li key={f}>{f}</li>)}
            </ul>
          )}
          <a className="vt-btn vt-btn--coral" href={arena.href} {...YENI_SEKME}>{arena.label}</a>
          {arena.note && <small>{arena.note}</small>}
        </div>
        {soruVarMi(arena) && (
          <div className="vt-arena__soru" role="group" aria-labelledby="kod-arena-s">
            <h3 id="kod-arena-s">{arena.question || 'Bu kod ekrana ne yazar?'}</h3>
            <pre tabIndex={0} aria-label="Kod"><code>{arena.code}</code></pre>
            <div className="vt-arena__siklar">
              {arena.options.map((s: string) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={secilen === s}
                  className={secilen === s ? (dogru ? 'is-dogru' : 'is-yanlis') : ''}
                  onClick={() => setSecilen(s)}
                >
                  {s}
                </button>
              ))}
            </div>
            <p role="status">
              {secilen !== null && (dogru ? `Doğru! ${arena.why ?? ''}` : 'Olmadı, bir daha bak. Kodu satır satır izle.')}
            </p>
          </div>
        )}
      </div>
    </section>
  )
}
