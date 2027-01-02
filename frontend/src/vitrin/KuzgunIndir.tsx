/** Kulübün Windows uygulaması: ne olduğu, indirme düğmesi ve kurulum adımları. */
export function KuzgunIndir({ kuzgun }: { kuzgun: any }) {
  if (!kuzgun?.show || !kuzgun.href) return null
  return (
    <section className="vt-wrap vt-section" id="kuzgun" aria-labelledby="kuzgun-b">
      <div className={kuzgun.steps?.length > 0 ? 'vt-arena' : 'vt-arena vt-arena--tek'}>
        <div className="vt-arena__bilgi">
          <h2 id="kuzgun-b">{kuzgun.title}</h2>
          <p>{kuzgun.text}</p>
          <a className="vt-btn vt-btn--coral" href={kuzgun.href} rel="noopener">{kuzgun.label}</a>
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
