import { useEffect, useState } from 'react'
import { jsonOku, jsonYaz } from './projeVerisi'
import { KOD_ARENA_URL } from '../site'
import { Icon } from '../ui/Icon'
import { KucukSekmeler } from './KucukSekmeler'

export const ISINMA_SORULARI = [
  {
    lang: 'Python',
    title: 'Bu kod ekrana hangi sayıyı yazar?',
    code: `hiz = 4
for i in range(3):
    hiz += 2
print(hiz)`,
    answers: ['6', '8', '10'],
    right: 2,
    why: 'Döngü üç kez çalışır. Her adımda hız 2 artar.',
  },
  {
    lang: 'Arduino',
    title: 'LED ne kadar süre yanar?',
    code: `digitalWrite(13, HIGH);
delay(750);
digitalWrite(13, LOW);`,
    answers: ['0,75 saniye', '7,5 saniye', '75 saniye'],
    right: 0,
    why: 'delay süresi milisaniye cinsindendir. 750 milisaniye 0,75 saniyedir.',
  },
  {
    lang: 'JavaScript',
    title: 'Robot hangi komutu alır?',
    code: `const mesafe = 15;
export const komut = mesafe < 20 ? "dur" : "ilerle";
console.log(komut);`,
    answers: ['ilerle', 'dur', 'sağa dön'],
    right: 1,
    why: '15, 20’den küçük olduğu için ilk seçenek çalışır.',
  },
]
export const ISINMA_ANAHTARI = 'czal-arena-isinma'
export function KodArena() {
  const [e, setE] = useState<any>(null)
  const [n, setN] = useState<any>(null)
  const [i, setI] = useState<any>('')
  const [o, setO] = useState(0)
  const [c, setC] = useState<any>(null)
  const [u, setU] = useState<any>(() => jsonOku(ISINMA_ANAHTARI, []))
  useEffect(() => {
    let e = true
    const n = new AbortController()
    const i = window.setTimeout(() => n.abort(), 45e3)
    const o = (e: any) =>
      fetch(`${KOD_ARENA_URL}${e}`, {
        signal: n.signal,
      }).then((e: any) => (e.ok ? e.json() : Promise.reject(Error(String(e.status)))))
    Promise.allSettled([o('/api/leaderboard'), o('/api/club/config')]).then(([n, i]: any) => {
      if (e) {
        if (n.status === 'fulfilled' && Array.isArray(n.value?.leaderboard)) {
          setE(n.value.leaderboard)
        } else {
          setE([])
          setI('Kod Arena şu an cevap vermiyor. Ücretsiz sunucu uyanıyor olabilir, biraz sonra yenile.')
        }
        if (i.status === 'fulfilled') {
          setN(i.value)
        }
      }
    })
    return () => {
      e = false
      n.abort()
      window.clearTimeout(i)
    }
  }, [])
  const p = ISINMA_SORULARI[o]
  const m = (e: any) => {
    setC(e)
    if (e === p.right && !u.includes(o)) {
      const e = [...u, o]
      setU(e)
      jsonYaz(ISINMA_ANAHTARI, e)
    }
  }
  const h = (e ?? []).filter((e: any) => !e.banned).slice(0, 10)
  return (
    <section className="cl-page">
      <header className="cl-hero cl-hero--arena">
        <div>
          <p className="cl-kicker">KOD ARENA</p>
          <h1>Kodla, yarış, yüksel.</h1>
          <p>{n?.motd || 'Python, C# ve Arduino alıştırmaları, günlük bulmaca, oyunlar ve kulüp sıralaması.'}</p>
          <div className="cl-actions">
            <a className="primary-button" href={KOD_ARENA_URL} target="_blank" rel="noopener noreferrer">
              Kod Arena'yı aç ↗
            </a>
            <span className="cl-muted cl-small">
              Oyunlar ve Çalışma Odası yeni sekmede açılır; Kod Arena'nın kendi hesabı kullanılır.
            </span>
          </div>
        </div>
        <ul className="cl-arena-feats">
          <li>
            <Icon name="code" size={16} />
            Çalışma Odası · 6 dilde editör
          </li>
          <li>
            <Icon name="cpu" size={16} />
            Arduino stüdyosu
          </li>
          <li>
            <Icon name="team" size={16} />
            Çok oyunculu arena
          </li>
          <li>
            <Icon name="calendar" size={16} />
            Günlük bulmaca
          </li>
        </ul>
      </header>
      {n?.maintenanceMode && (
        <p className="cl-note">
          <Icon name="wrench" size={14} />
          {' Kod Arena şu an bakımda.'}
        </p>
      )}
      <div className="cl-arena-grid">
        <div className="cl-card">
          <div className="cl-card__head">
            <h2>Kulüp sıralaması</h2>
            <span className="cl-live">
              <i />
              canlı
            </span>
          </div>
          {e === null ? (
            <div className="cl-skeleton" aria-busy="true">
              {Array.from(
                {
                  length: 4,
                },
                (_, t) => (
                  <span key={t} />
                ),
              )}
            </div>
          ) : h.length === 0 ? (
            <p className="cl-muted">{i || 'Sıralamada henüz kimse yok. İlk puanı sen al!'}</p>
          ) : (
            <ol className="cl-board">
              {h.map((e: any, t: any) => (
                <li key={e.username} className={t < 3 ? `top top-${t + 1}` : ''}>
                  <span className="cl-board__rank">{e.rank ?? t + 1}</span>
                  <span className="cl-board__avatar" aria-hidden="true">
                    {e.avatar || '🙂'}
                  </span>
                  <span className="cl-board__name">
                    {e.username}
                    <small>{e.skillLevel ?? ''}</small>
                  </span>
                  <span className="cl-board__score">
                    {e.totalScore ?? 0}
                    <small>puan</small>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="cl-card">
          <div className="cl-card__head">
            <h2>Isınma turu</h2>
            <span className="cl-muted">
              {u.length}
              {' / '}
              {ISINMA_SORULARI.length}
              {' tamamlandı'}
            </span>
          </div>
          <progress className="cl-progress" max={ISINMA_SORULARI.length} value={u.length} />
          <KucukSekmeler
            items={ISINMA_SORULARI.map((e: any, t: any) => ({
              id: String(t),
              label: `${e.lang}${u.includes(t) ? ' ✓' : ''}`,
            }))}
            active={String(o)}
            onChange={(e: any) => {
              setO(Number(e))
              setC(null)
            }}
            label="Alıştırma dili"
          />
          <h3 className="cl-q">{p.title}</h3>
          <pre className="cl-code">
            <code>{p.code}</code>
          </pre>
          <div className="cl-answers">
            {p.answers.map((e: any, t: any) => (
              <button
                key={e}
                className={`cl-answer${c === t ? (t === p.right ? ' right' : ' wrong') : ''}`}
                onClick={() => m(t)}
              >
                {e}
              </button>
            ))}
          </div>
          <p role="status" className="cl-feedback">
            {c === null ? '' : c === p.right ? `Doğru! ${p.why}` : 'Olmadı, bir daha dene.'}
          </p>
        </div>
        {n?.announcements && n.announcements.length > 0 && (
          <div className="cl-card cl-arena-news">
            <h2>Arena duyuruları</h2>
            {n.announcements.slice(0, 3).map((e: any) => (
              <article key={e.id}>
                <strong>
                  {e.pinned ? '📌 ' : ''}
                  {e.title}
                </strong>
                <p>{e.message}</p>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
