import { Fragment, useEffect, useId, useRef, useState } from 'react'
import { ekranGecisi, sayfaGecisi } from './gecis'
import { durumlar, haberler, projeler, robotHikayesi, yillar } from './icerik'
import { API } from '../api'
import { KOD_ARENA_URL } from '../site'
import { PROJE_TURLERI } from '../panel/projeTurleri'

export const EKSIKLERI_GOSTER = false
export const kucukGorsel = (e: any) => e.replace(/\.webp$/, '-k.webp')
export const EKIPLER = [
  {
    id: 'yazilim',
    name: 'Yazılım',
    text: 'Robot kodları, web siteleri, mobil ve masaüstü uygulamalar, yapay zekâ asistanları.',
  },
  {
    id: 'mekanik',
    name: 'Mekanik',
    text: 'Şasi tasarımı, montaj, motor ve sensör yerleşimi, kablolama.',
  },
  {
    id: 'comez',
    name: 'Çömezler',
    text: 'Yeni gelen 9 ve 10. sınıflar; kıdemlileri izleyerek öğrenir, yavaş yavaş işe katılır.',
  },
]
export const OKUL_URL = 'https://fatsaczal.meb.k12.tr'
export const KAYNAKLAR = {
  school: 'https://fatsaczal.meb.k12.tr/52/04/757971/okulumuz_hakkinda.html',
  y2019: 'https://www.facebook.com/story.php?story_fbid=412040922849376&id=fatsasondakikahaber',
}
export const INSTAGRAM_URL = 'https://www.instagram.com/czal_software'
export const rastgele = (e: any, t: any, n: any) => e + Math.floor(n() * (t - e + 1))
export function yeniSoru(e?: any, t = Math.random) {
  const n = {
    a: rastgele(2, 5, t),
    b: rastgele(1, 9, t),
    x: rastgele(2, 6, t),
  }
  return e && n.a === e.a && n.b === e.b && n.x === e.x
    ? {
        ...n,
        x: n.x === 6 ? 2 : n.x + 1,
      }
    : n
}
export const dogruCevap = ({ a, b, x }: any) => a * x + b
export const BOS_UYARISI = 'Önce cevabını sayı olarak yaz.'
export function cevabiDenetle(e: any, t: any, n: any, r = '') {
  const i = t.trim()
  return /^\d+$/.test(i)
    ? Number(i) === dogruCevap(e)
      ? {
          open: true,
          wrong: false,
          message: 'Doğru! Kapı açıldı, ışık yandı.',
        }
      : {
          open: false,
          wrong: true,
          message:
            n === 0
              ? `Olmadı. x yerine ${e.x} yaz: ${e.a} × ${e.x} + ${e.b}`
              : n % 2
                ? `Az kaldı. ${e.a} × ${e.x} = ${e.a * e.x}, buna ${e.b} ekle.`
                : `Yine olmadı. Önce ${e.a} ile ${e.x} sayısını çarp, sonra ${e.b} ekle.`,
        }
    : {
        open: false,
        wrong: false,
        message: r === BOS_UYARISI ? 'Kutu hâlâ boş. Cevabını yaz, sonra Aç’a bas.' : BOS_UYARISI,
      }
}
export function KapiDenemesi({ heading: Etiket = 'h3' }: any) {
  const t = useId()
  const [n, setN] = useState<any>(() => yeniSoru())
  const [i, setI] = useState<any>('')
  const [o, setO] = useState(0)
  const [c, setC] = useState(false)
  const [u, setU] = useState<any>('')
  const [f, setF] = useState<any>('')
  const m = (e: any, t = false) => {
    if (c) {
      return
    }
    if (/\D/.test(e)) {
      setU('Yalnız rakam yaz.')
      return
    }
    if (e.length > 3) {
      return
    }
    const n = e
    setI(n)
    setF(t ? (n ? `Yazılan: ${n}` : 'Kutu boş') : '')
  }
  return (
    <section className={`vt-door${c ? ' is-open' : ''}`} aria-labelledby={`${t}-h`}>
      <Etiket id={`${t}-h`}>Kapımızı aç</Etiket>
      <p>Kulüp odamızın kapısı böyle bir soruyla açılıyor. Bir de sen dene.</p>
      <form
        onSubmit={(e: any) => {
          e.preventDefault()
          if (c) {
            return
          }
          const t = cevabiDenetle(n, i, o, u)
          setF('')
          setU(t.message)
          setC(t.open)
          if (t.wrong) {
            setO(o + 1)
            setI('')
          }
        }}
        noValidate
      >
        <div className="vt-door__frame" aria-hidden="true">
          <svg viewBox="0 0 120 220" preserveAspectRatio="xMidYMax slice">
            <rect className="vt-door__room" width="120" height="220" />
            <path className="vt-door__floor" d="M0 178h120v42H0z" />
            <path className="vt-door__lamp" d="M83 0v24M69 38a14 14 0 0 1 28 0z" />
            <circle className="vt-door__bulb" cx="83" cy="40" r="5" />
            <g className="vt-door__bot">
              <path d="M54 140h66v7H54zM62 147h6v45h-6zM112 147h6v45h-6z" />
              <rect x="70" y="110" width="30" height="20" rx="5" />
              <circle cx="76" cy="133" r="7" />
              <circle cx="94" cy="133" r="7" />
              <path d="M84 98h3v12h-3z" />
              <circle cx="85.5" cy="96" r="4" />
            </g>
          </svg>
          <div className="vt-door__leaf">
            <span>f(x)</span>
            <i />
          </div>
        </div>
        <div className="vt-door__pad">
          <label htmlFor={t}>
            <span>
              {'f(x) = '}
              {n.a}
              {'x + '}
              {n.b}
            </span>
            {' f('}
            {n.x}) kaç eder?
          </label>
          <input
            id={t}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={i}
            readOnly={c}
            aria-describedby={`${t}-s`}
            onChange={(e: any) => m(e.target.value)}
          />
          <div className="vt-door__keys" role="group" aria-label="Tuş takımı">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((e: any) => (
              <button key={e} type="button" onClick={() => m(i + e, true)}>
                {e}
              </button>
            ))}
            <button type="button" onClick={() => m(i.slice(0, -1), true)}>
              Sil
            </button>
            <button type="button" onClick={() => m(`${i}0`, true)}>
              0
            </button>
            <button type="submit" className="vt-door__go">
              Aç
            </button>
          </div>
          <span className="vt-gizli" role="status">
            {f}
          </span>
        </div>
      </form>
      <div className="vt-door__foot">
        <p role="status" id={`${t}-s`}>
          {u}
        </p>
        {c && (
          <button
            type="button"
            className="vt-btn vt-btn--white"
            onClick={() => {
              setN(yeniSoru(n))
              setI('')
              setO(0)
              setC(false)
              setU('')
              document.getElementById(t)?.focus()
            }}
          >
            Yeni soru
          </button>
        )}
      </div>
      <small>Bu bir canlandırma, gerçek kapıya bağlı değil.</small>
    </section>
  )
}
export const UYELER = []
export const MEZUNLAR = []
export const KATILIM_ADIMLARI = [
  {
    title: 'Gel, konuşalım',
    text: 'Yanımıza gel, tanışalım. Sınav yapmıyoruz.',
  },
  {
    title: 'Çömez olarak başla',
    text: 'Yeni başlayanlara çömez diyoruz. Kıdemlilerin yanında, onları izleyerek öğreniyorsun.',
  },
  {
    title: 'İşe katıl',
    text: 'Yavaş yavaş görev alırsın: yazılımda kod, mekanikte gövde, motor ve sensör.',
  },
]
export const SIK_SORULANLAR = [
  {
    q: 'Hiç kod yazmadım, olur mu?',
    a: 'Olur. Yeni gelenler için ayrı bir çömez ekibi var, öğrenmeye orada başlarsın.',
  },
  {
    q: 'Yalnızca kod mu yazılıyor?',
    a: 'Hayır. Mekanik ekibi robotun gövdesini tasarlıyor, parçaları birleştiriyor, motorları ve sensörleri yerleştiriyor.',
  },
  {
    q: 'Danışman öğretmeniniz kim?',
    a: 'Danışman öğretmenimiz, Bilişim Teknolojileri öğretmeni Yusuf Dinç.',
  },
]
export const HIKAYE_EKSIGI =
  'Robotun ilk hâlinden ve yapım aşamalarından 3-4 fotoğraf. Yarışmaya hazırlanırken ne bozuldu, nasıl çözdünüz?'
export const DESTEK_YOLLARI = [
  {
    title: 'Malzeme',
    text: 'Motor, sensör, pil, Arduino kartı, kablo ve gövde malzemesi. Robotları denedikçe parçalar eskiyor, yenilemek gerekiyor.',
  },
  {
    title: 'Bilgi',
    text: 'Elektronik, mekanik ya da yazılım alanında çalışıyorsanız kulübe gelip deneyiminizi anlatabilirsiniz.',
  },
  {
    title: 'Yarışma yolculuğu',
    text: 'Yarışmalar başka şehirlerde oluyor. 2026’da ekip ve robotlar Fatsa’dan Antalya’ya gitti.',
  },
]
export const DESTEK_EKSIKLERI = {
  ihtiyac: 'Bu sezonun ihtiyaç listesi (parça ve adet). Para desteği kabul ediliyor mu, ediliyorsa kim, nasıl alıyor?',
  karsilik: 'Destek olana karşılığında ne sunuyorsunuz? Örneğin sitede logo, formada ad, sosyal medyada teşekkür.',
}
export const SPONSORLAR = [
  {
    name: 'ERD Çelik',
    text: 'Fatsa’da çelik yapı, çatı, konteyner ve prefabrik işleri yapan firma.',
    href: 'https://erdcelik.com/',
  },
]
export const SPONSOR_EKSIGI =
  'ERD Çelik kulübe ne verdi, nasıl destek oldu? Firma adının ve logosunun sitede yer almasına onay verdi mi? Onay varsa logo dosyası (PNG ya da SVG).'
export const ROBOT_PARCALARI = [
  {
    name: 'Sarı ön tampon',
    text: 'Robotun en önünde boydan boya uzanan parça.',
    x: 35.7,
    y: 87,
  },
  {
    name: 'Mesafe sensörleri',
    text: 'Tamponun iki ucunda ikişer tane duruyor, robotun önündeki şeyleri fark etmesine yarıyor.',
    x: 14,
    y: 72,
  },
  {
    name: 'Piller',
    text: 'Robot gücünü ön tarafta yan yana duran bu iki şarjlı pilden alıyor.',
    x: 66,
    y: 73,
    onaysiz: true,
  },
  {
    name: 'Kablolar',
    text: 'Kartları, motorları ve sensörleri birbirine bağlıyor.',
    x: 54,
    y: 43,
  },
].filter((e: any) => !e.onaysiz || true)
export function RobotParcalari() {
  const [e, setE] = useState<any>(null)
  const n = useRef<any>(null)
  useEffect(() => {
    if (e !== null) {
      n.current?.scrollIntoView?.({
        block: 'nearest',
      })
    }
  }, [e])
  const r = e === null ? null : ROBOT_PARCALARI[e]
  return (
    <figure className="vt-parca">
      <div className="vt-parca__foto" role="group" aria-label="Robotun parçaları">
        <img
          src="vitrin/robot.webp"
          width={1080}
          height={670}
          alt="Kulübün yarışma robotu: sarı ön tampon, mesafe sensörleri, piller ve kablolar"
        />
        {ROBOT_PARCALARI.map((n: any, r: any) => (
          <button
            key={n.name}
            type="button"
            className="vt-parca__nokta"
            style={{
              left: `${n.x}%`,
              top: `${n.y}%`,
            }}
            aria-label={n.name}
            aria-pressed={e === r}
            onClick={() => setE(e === r ? null : r)}
          >
            <span aria-hidden="true">{r + 1}</span>
          </button>
        ))}
      </div>
      <figcaption ref={n} className="vt-parca__bilgi" aria-live="polite" aria-atomic="true">
        {r ? (
          <Fragment>
            <strong>{r.name}</strong>
            <p>{r.text}</p>
          </Fragment>
        ) : (
          <p>Parçaları tanımak için fotoğraftaki noktalara dokun.</p>
        )}
      </figcaption>
    </figure>
  )
}
export const KOMUT_ADLARI: Record<string, string> = {
  ileri: 'İleri git',
  sol: 'Sola dön',
  sag: 'Sağa dön',
}
export const KOMUT_HARFLERI: Record<string, string> = {
  İ: 'ileri',
  L: 'sol',
  R: 'sag',
}
export const komutlar = (e: any) => e.split(' ').map((e: any) => KOMUT_HARFLERI[e])
export const SAHA_SORULARI = [
  {
    code: komutlar('İ İ L İ İ L İ'),
    fixed: komutlar('İ İ R İ İ L İ'),
    eggs: [
      [2, 1],
      [1, 2],
    ],
  },
  {
    code: komutlar('R İ İ L İ İ R'),
    fixed: komutlar('R İ İ L İ İ İ'),
    eggs: [
      [4, 1],
      [1, 2],
    ],
  },
  {
    code: komutlar('İ İ İ R İ L İ'),
    fixed: komutlar('İ İ İ R İ R İ'),
    eggs: [
      [1, 1],
      [2, 1],
    ],
  },
]
export const KOMUTLAR = ['ileri', 'sol', 'sag']
export const sonrakiKomut = (e: any) => KOMUTLAR[(KOMUTLAR.indexOf(e) + 1) % KOMUTLAR.length]
export const satiriDegistir = (e: any, t: any) => e.map((e: any, n: any) => (n === t ? sonrakiKomut(e) : e))
export function sahadaCalistir(e: any, t: any) {
  let n = {
    row: 4,
    col: 0,
    angle: 0,
    eggs: t,
  }
  const r = [n]
  for (let [t, i] of e.entries()) {
    if (i === 'ileri') {
      const [e, i] = [
        [-1, 0],
        [0, 1],
        [1, 0],
        [0, -1],
      ][yonSirasi(n.angle)]
      const [a, o] = [n.row + e, n.col + i]
      if (a < 0 || o < 0 || a >= 5 || o >= 5) {
        return {
          frames: [...r, n],
          outcome: {
            kind: 'duvar',
            line: t + 1,
          },
        }
      }
      n = {
        ...n,
        row: a,
        col: o,
        eggs: n.eggs.filter(([e, t]: any) => e !== a || t !== o),
      }
    } else {
      n = {
        ...n,
        angle: n.angle + (i === 'sag' ? 90 : -90),
      }
    }
    r.push(n)
    if (!n.eggs.length) {
      return {
        frames: r,
        outcome: {
          kind: 'tamam',
        },
      }
    }
  }
  return {
    frames: r,
    outcome: {
      kind: 'eksik',
      left: n.eggs.length,
    },
  }
}
export const yonSirasi = (e: any) => (((e / 90) % 4) + 4) % 4
export const ilkHata = (e: any, t: any) => e.findIndex((e: any, n: any) => e !== t[n]) + 1
export function sonucMetni(e: any) {
  return e.kind === 'tamam'
    ? 'İki yumurta da toplandı. Hatayı, kodu robota yüklemeden buldun.'
    : e.kind === 'duvar'
      ? `Robot ${e.line}. satırda saha kenarına geldi ve durdu. Hata daha önceki bir satırda olabilir.`
      : `Kod bitti, ${e.left} yumurta kaldı. Robotun yolunu satır satır izle.`
}
export function sahaTarifi({ row, col, angle, eggs }: any) {
  const i = ['yukarı', 'sağa', 'aşağı', 'sola'][yonSirasi(angle)]
  return (
    `5 x 5 karelik saha. Robot soldan ${col + 1}., alttan ${5 - row}. karede, ${i} bakıyor. ` +
    (eggs.length
      ? `Kalan yumurtalar: ${eggs.map(([e, t]: any) => `soldan ${t + 1}., alttan ${5 - e}. kare`).join('; ')}.`
      : 'Yumurta kalmadı.')
  )
}
export const ADIM_MS = 450
export const KARE = 50
export const kareMerkezi = (e: any) => e * KARE + KARE / 2
export function SanalSaha() {
  const e = useId()
  const t = useRef<any>(null)
  const n = useRef<any>(null)
  const r = useRef<any>(null)
  const [i, setI] = useState(0)
  const [o, setO] = useState<any>(SAHA_SORULARI[0].code)
  const [c, setC] = useState(0)
  const [u, setU] = useState(false)
  const [f, setF] = useState(0)
  const [m, setM] = useState(false)
  const [g, setG] = useState<any>('')
  const y = SAHA_SORULARI[i]
  const { frames, outcome } = sahadaCalistir(o, y.eggs)
  const te = frames.length - 1
  const x = frames[c]
  const ne = () => {
    const e = outcome.kind === 'tamam'
    setU(false)
    setC(te)
    setM(e)
    setG((!e && f > 0 ? `İpucu: ${ilkHata(o, y.fixed)}. satıra bak. ` : '') + sonucMetni(outcome))
    if (!e) {
      setF(f + 1)
    }
    requestAnimationFrame(() =>
      r.current?.scrollIntoView({
        block: 'nearest',
      }),
    )
  }
  useEffect(() => {
    if (!u) {
      return
    }
    const e = setTimeout(() => (c < te ? setC(c + 1) : ne()), ADIM_MS)
    return () => clearTimeout(e)
  })
  const S = () => {
    setU(false)
    setC(0)
    setM(false)
    setG('')
  }
  const C = () => {
    if (u) {
      return S()
    }
    n.current?.scrollIntoView({
      block: 'nearest',
    })
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return ne()
    }
    S()
    setU(true)
  }
  const w = (e: any) => {
    const t = satiriDegistir(o, e)
    S()
    setO(t)
    setG(`${e + 1}. satır: ${KOMUT_ADLARI[t[e]]}.`)
  }
  return (
    <section className="vt-saha" aria-labelledby={e}>
      <h2 id={e} ref={t} tabIndex={-1}>
        Kodu önce sanal sahada dene
      </h2>
      <p>
        Robot iki yumurtayı da toplamalı ama kodda bir satır yanlış. Çalıştır, robotu izle, yanlış satıra dokunup
        değiştir.
      </p>
      <div className="vt-saha__grid">
        <ol role="list">
          {o.map((e: any, t: any) => {
            const n = u && c === t + 1
            return (
              <li key={t}>
                <button
                  type="button"
                  className={n ? 'is-active' : undefined}
                  aria-label={`${t + 1}. satır: ${KOMUT_ADLARI[e]}. Değiştir.`}
                  onClick={() => w(t)}
                >
                  <span>{t + 1}</span>
                  <b>{KOMUT_ADLARI[e]}</b>
                  <small>{n ? 'çalışıyor' : 'değiştir'}</small>
                </button>
              </li>
            )
          })}
        </ol>
        <div className="vt-saha__stage" ref={n}>
          <button type="button" className="vt-btn vt-btn--dark" onClick={C}>
            {u ? 'Durdur' : 'Kodu çalıştır'}
          </button>
          <svg viewBox="-1 -1 252 252" role="img" aria-label={sahaTarifi(x)}>
            <rect className="vt-saha__floor" width="250" height="250" rx="6" />
            <path
              className="vt-saha__lines"
              d={Array.from(
                {
                  length: 4,
                },
                (_, t) => (t + 1) * KARE,
              )
                .map((e: any) => `M${e} 0v250M0 ${e}h250`)
                .join('')}
            />
            {x.eggs.map(([e, t]: any) => (
              <path
                key={`${e}-${t}`}
                className="vt-saha__egg"
                transform={`translate(${kareMerkezi(t)} ${kareMerkezi(e)})`}
                d="M0-13C6-13 10-3 10 3A10 10 0 0 1-10 3C-10-3-6-13 0-13z"
              />
            ))}
            <g
              className={`vt-saha__robot${c > 0 ? ' is-moving' : ''}`}
              style={{
                transform: `translate(${kareMerkezi(x.col)}px, ${kareMerkezi(x.row)}px) rotate(${x.angle}deg)`,
              }}
            >
              <path className="vt-saha__wheel" d="M-18-7h5V13h-5zM13-7h5V13h-5z" />
              <rect className="vt-saha__body" x="-14" y="-12" width="28" height="29" rx="5" />
              <rect className="vt-saha__bumper" x="-18" y="-18" width="36" height="8" rx="3" />
            </g>
          </svg>
        </div>
      </div>
      <div className="vt-saha__foot" ref={r}>
        <p role="status">{g}</p>
        {m && (
          <button
            type="button"
            className="vt-btn vt-btn--white"
            onClick={() => {
              const e = (i + 1) % SAHA_SORULARI.length
              S()
              setI(e)
              setO(SAHA_SORULARI[e].code)
              setF(0)
              t.current?.focus()
            }}
          >
            {i === SAHA_SORULARI.length - 1 ? 'Baştan başla' : 'Sıradaki kod'}
          </button>
        )}
      </div>
      <p className="vt-saha__note">
        Bu sadeleştirilmiş bir deneme. Kulübün simülasyonu ve yarışma sahası bundan farklı.
      </p>
    </section>
  )
}
export function Vitrin({ onLogin, onEnter, loggedIn }: any) {
  const [r, setR] = useState<any>([])
  const [a, setA] = useState<any>([])
  const [s, setS] = useState(false)
  const [l, setL] = useState<any>(() => (typeof window > 'u' ? '' : window.location.hash))
  const d = useRef<any>(null)
  const f = useRef<any>(null)
  const p = useRef(l)
  useEffect(() => {
    let e: Element | null = null
    const t = (t: any) => {
      e = t.target instanceof Element ? t.target.closest('a[href^="#"]') : null
      if (e?.getAttribute('href')?.startsWith('#/')) {
        window.history.scrollRestoration = 'manual'
      }
    }
    const n = () => {
      const t = p.current
      const n = window.location.hash
      const r = e?.getAttribute('href') === n ? (e as HTMLElement) : null
      e = null
      p.current = n
      if (n.startsWith('#/')) {
        if (!t.startsWith('#/')) {
          d.current = window.scrollY
          te.current = r ? sayfaBaglantilari().indexOf(r) : -1
        }
      } else {
        f.current = t.startsWith('#/') && (!r || r.classList.contains('vt-back')) ? d.current : null
      }
      sayfaGecisi({
        from: t,
        to: n,
        clicked: r,
        update: () => setL(n),
      })
    }
    document.addEventListener('click', t, true)
    window.addEventListener('hashchange', n)
    return () => {
      document.removeEventListener('click', t, true)
      window.removeEventListener('hashchange', n)
    }
  }, [])
  const [m, setM] = useState(false)
  const [g, setG] = useState<any>([])
  const [y, setY] = useState<any>(() => typeof window > 'u' || !window.matchMedia?.('(max-width: 860px)').matches)
  const ee = useRef<any>('')
  const te = useRef(-1)
  const x = l.replace(/\/+$/, '')
  const [, ne, S] = x.match(/^#\/(yazi|proje)\/([\w-]+)/) ?? []
  const C = ne === 'yazi' ? haberler.find((e: any) => e.id === S) : undefined
  const w = ne === 'proje' ? projeler.find((e: any) => e.public && e.id === S) : undefined
  const re = x.match(/^#\/(robot|destek|ekip|mezunlar)$/)?.[1]
  const ie = KISI_SAYFALARI.filter((e: any) => e.list.length > 0 || EKSIKLERI_GOSTER)
  const ae = ie.find((e: any) => e.id === re)
  const T =
    C?.title ??
    w?.name ??
    (re === 'robot' ? HIKAYE_BASLIGI : re === 'destek' ? DESTEK_BASLIGI : ae?.title) ??
    (x.startsWith('#/') ? BULUNAMADI : undefined)
  useEffect(() => {
    if (T) {
      window.scrollTo?.({
        top: 0,
        behavior: 'instant',
      })
      basligaOdaklan()
      const e = x.endsWith('/dene') ? document.querySelector<HTMLElement>('.vt-saha h2') : null
      e?.scrollIntoView?.({
        behavior: 'instant',
      })
      e?.focus({
        preventScroll: true,
      })
      ee.current = x
      return
    }
    const e = ee.current
    ee.current = ''
    if (f.current !== null) {
      window.scrollTo?.({
        top: f.current,
        behavior: 'instant',
      })
      f.current = null
      const t = sayfaBaglantilari()
      const n = (t: any) => t?.getAttribute('href') === e
      ;(n(t[te.current]) ? t[te.current] : t.find(n))?.focus({
        preventScroll: true,
      })
    } else if (/^#[\w-]+$/.test(l)) {
      const t = document.getElementById(l.slice(1))
      t?.scrollIntoView?.(
        e
          ? {
              behavior: 'instant',
            }
          : undefined,
      )
      if (t) {
        t.tabIndex = -1
        t.focus({
          preventScroll: true,
        })
      }
    }
  }, [l, x, T])
  useEffect(() => {
    if (T) {
      document.title = `${T} | CZAL Software`
      return () => {
        document.title = 'CZAL Software | Yazılım ve Robotik Kulübü'
      }
    }
  }, [T])
  useEffect(() => {
    let e = true
    const t = async (e: any) => {
      const t = await fetch(`${API}${e}`)
      return t.ok ? t.json() : []
    }
    Promise.all([t('/api/v1/announcements'), t('/api/v1/achievements')])
      .then(([t, n]: any) => {
        if (e) {
          setR(Array.isArray(t) ? t : [])
          setA(Array.isArray(n) ? n : [])
        }
      })
      .catch(() => {})
    return () => {
      e = false
    }
  }, [])
  const oe = !!(loggedIn || onLogin)
  const le = loggedIn
    ? (onEnter ?? onLogin)
    : (t: any) => {
        t.currentTarget.dataset.acan = ''
        ekranGecisi({
          opening: true,
          target: '[data-acan]',
          update: () => {
            window.scrollTo?.({
              top: 0,
              behavior: 'instant',
            })
            onLogin?.()
          },
        })
      }
  const ue = projeler.filter((e: any) => e.public)
  const fe = ayniMetin(ue)
  const we = [
    ...a.map((e: any) => ({
      ...e,
      kind: 'Başarı',
    })),
    ...r.map((e: any) => ({
      ...e,
      kind: 'Duyuru',
    })),
  ]
  const [E, ...D] = haberler.filter((e: any) => e.tag !== 'Kulüp')
  const Te = E.image
  const Ee = HABER_OZETLERI[E.id] ?? {
    title: E.title,
    text: E.summary,
  }
  const De = haberler.filter((e: any) => w && e.projects?.includes(w.id))
  const Oe = haberler.find((e: any) => e.tag === 'Kulüp')
  return (
    <div className="vt">
      <a
        className="vt-skip"
        href="#icerik"
        onClick={(e: any) => {
          e.preventDefault()
          basligaOdaklan(true)
        }}
      >
        İçeriğe geç
      </a>
      <header className="vt-nav">
        <div className="vt-wrap">
          <a href="#anasayfa" className="vt-brand" aria-label="CZAL Software ana sayfa">
            <img src="vitrin/cs-logo-k.webp" alt="" width={40} height={40} />
            <span>CZAL Software</span>
          </a>
          <nav className="vt-links" aria-label="Sayfa bölümleri">
            <a href="#basarilar">Başarılar</a>
            <a href="#kulup">Kulüp</a>
            <a href="#katil">Katılım</a>
            <a href="#projeler">Projeler</a>
            <a href="#iletisim">İletişim</a>
          </nav>
          {oe ? (
            <button className="vt-btn vt-btn--white vt-login" onClick={le}>
              {loggedIn ? 'Panele dön' : 'Üye girişi'}
            </button>
          ) : (
            <a className="vt-btn vt-btn--white" href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">
              Instagram
            </a>
          )}
        </div>
      </header>
      <main id="icerik">
        {C ? (
          <article className="vt-wrap vt-post vt-yazi">
            {C === Oe ? (
              <a className="vt-back" href="#kulup">
                Kulübe dön
              </a>
            ) : (
              <a className="vt-back" href="#basarilar">
                Tüm haberlere dön
              </a>
            )}
            <h1 tabIndex={-1}>{C.title}</h1>
            <p className="vt-by">{[C.when, `Kaynak: ${C.source}`].filter(Boolean).join(', ')}</p>
            {C.image?.real && <Foto {...C.image} />}
            {C.ranks && <Dereceler item={C} />}
            {C.body.map((e: any, t: any) => (
              <p key={t}>{e}</p>
            ))}
            {C.extra && <Foto {...C.extra} />}
            <Bolumler list={C.sections} />
            <div className="vt-cta">
              <Izle video={C.watch} />
              {C.href && (
                <a className="vt-btn vt-btn--dark" href={C.href} target="_blank" rel="noopener noreferrer">
                  {C.source === 'Instagram'
                    ? 'Instagram’da gör'
                    : C.source === 'Okulun resmî sayfası'
                      ? 'Okulun sayfasında gör'
                      : 'Haberi kaynağında oku'}
                </a>
              )}
              <PaylasDugmesi key={C.id} title={C.title} />
            </div>
            <aside className="vt-next">
              {C.projects && (
                <Fragment>
                  <h2>İlgili proje</h2>
                  {ue
                    .filter((e: any) => C.projects?.includes(e.id))
                    .map((e: any) => (
                      <a key={e.id} href={`#/proje/${e.id}`}>
                        {e.name}
                      </a>
                    ))}
                </Fragment>
              )}
              <h2>{C === Oe ? 'Haberlerimiz' : 'Diğer haberler'}</h2>
              {sonrakiler(
                haberler.filter((e: any) => e.tag !== 'Kulüp'),
                C,
                3,
              ).map((e: any) => (
                <a key={e.id} href={`#/yazi/${e.id}`}>
                  {e.title}
                </a>
              ))}
            </aside>
          </article>
        ) : w ? (
          <article className="vt-wrap vt-post vt-proje">
            <a className="vt-back" href="#projeler">
              Tüm projelere dön
            </a>
            <h1 tabIndex={-1}>{w.name}</h1>
            <p className="vt-by">{PROJE_TURLERI[w.kind]}</p>
            {w.video ? (
              <video
                className="vt-video"
                src={w.video.src}
                poster={w.video.poster}
                aria-label={w.video.label}
                controls
                muted
                loop
                playsInline
                preload="none"
              />
            ) : (
              w.image?.real && <Foto {...w.image} />
            )}
            {w.id === 'robotik-oda' && <KapiDenemesi heading="h2" />}
            {w.kind === 'robotik' && !w.video && (
              <EksikNotu>
                {w.name}
                {' çalışırken 10-15 saniyelik video'}
              </EksikNotu>
            )}
            <p className="vt-intro">{w.tagline}</p>
            <p>{w.visitorDetail}</p>
            <aside className="vt-kunye" aria-label="Proje künyesi">
              <dl>
                <div>
                  <dt>Durum</dt>
                  <dd>{durumlar[w.status]}</dd>
                </div>
                <div>
                  <dt>Kullandıklarımız</dt>
                  <dd>{w.stack.join(', ')}</dd>
                </div>
              </dl>
              <div className="vt-cta">
                <Izle video={w.watch} />
                {w.link && (
                  <a className="vt-btn vt-btn--dark" href={w.link.href} target="_blank" rel="noopener noreferrer">
                    {w.link.label === 'GitHub' ? 'Kodu GitHub’da incele' : `${w.link.label} sitesini aç`}
                  </a>
                )}
                <PaylasDugmesi key={w.id} title={w.name} />
              </div>
            </aside>
            {w.how && (
              <Fragment>
                <h2>Nasıl çalışıyor?</h2>
                <ul>
                  {w.how.map((e: any) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </Fragment>
            )}
            {w.id === 'meb-robot' && (
              <p>
                <a className="vt-inline" href="#/robot">
                  Robotun hikâyesini oku
                </a>
              </p>
            )}
            {w.id === 'meb-robot' && <SanalSaha />}
            <Bolumler list={w.sections} />
            {w.now && (
              <Fragment>
                <h2>Şu an ne durumda?</h2>
                <p>{w.now}</p>
              </Fragment>
            )}
            <aside className="vt-next">
              {De.length > 0 && (
                <Fragment>
                  <h2>İlgili yazı</h2>
                  {De.map((e: any) => (
                    <a key={e.id} href={`#/yazi/${e.id}`}>
                      {e.title}
                    </a>
                  ))}
                </Fragment>
              )}
              <h2>Diğer projeler</h2>
              {sonrakiler(ue, w, 4).map((e: any) => (
                <a key={e.id} href={`#/proje/${e.id}`}>
                  {e.name}
                </a>
              ))}
            </aside>
          </article>
        ) : ae ? (
          <article className="vt-wrap vt-post vt-post--wide">
            <a className="vt-back" href="#kulup">
              Kulübe dön
            </a>
            <h1 tabIndex={-1}>{ae.title}</h1>
            <p className="vt-intro">{ae.text}</p>
            <Kisiler list={ae.list} sample={ae.sample} />
            {!ae.list.length && <EksikNotu>{ae.eksik}</EksikNotu>}
            <aside className="vt-next">
              <h2>Devamı</h2>
              {ie
                .filter((e: any) => e !== ae)
                .map((e: any) => (
                  <a key={e.id} href={`#/${e.id}`}>
                    {e.title}
                  </a>
                ))}
              <a href="#katil">Kulübe nasıl katılırım?</a>
            </aside>
          </article>
        ) : re === 'robot' ? (
          <article className="vt-wrap vt-post vt-yazi">
            <a className="vt-back" href="#projeler">
              Projelere dön
            </a>
            <h1 tabIndex={-1}>{HIKAYE_BASLIGI}</h1>
            <p className="vt-intro">
              Yumurta toplayan robotumuz atölyeden Antalya’ya nasıl gitti, şimdi sırada ne var?
            </p>
            <p>
              MEB Robot Yarışması uluslararası bir robot yarışması, 2026’da Antalya’da yapıldı. Biz Yumurta Toplama
              kategorisinde yarışıyoruz. Bu kategoride robot, 250 x 250 cm’lik sahadaki yumurtaları kendi başına
              topluyor.
            </p>
            <RobotParcalari />
            <ol className="vt-story">
              {robotHikayesi.map((e: any) => (
                <li key={e.title}>
                  <h2>{e.title}</h2>
                  {e.when && <small>{e.when}</small>}
                  {e.text.map((e: any) => (
                    <p key={e}>{e}</p>
                  ))}
                  {e.image && e.image.src !== 'vitrin/robot-yakin.webp' && <Foto {...e.image} />}
                  {e.image2 && <Foto {...e.image2} />}
                </li>
              ))}
            </ol>
            <EksikNotu>{HIKAYE_EKSIGI}</EksikNotu>
            <PaylasDugmesi title={HIKAYE_BASLIGI} />
            <aside className="vt-next">
              <h2>Devamı</h2>
              <a href="#/yazi/meb-robot-2026">Yarışma haberini oku</a>
              <a href="#/proje/meb-robot">Robot ve simülasyon projesi</a>
              <a href="#/destek">Yeni sezona destek olun</a>
            </aside>
          </article>
        ) : re === 'destek' ? (
          <article className="vt-wrap vt-post vt-yazi">
            <a className="vt-back" href="#iletisim">
              İletişime dön
            </a>
            <h1 tabIndex={-1}>{DESTEK_BASLIGI}</h1>
            <p className="vt-intro">
              Fatsa’da bir lise kulübüyüz. 2027 robotumuz için malzeme, bilgi ve yol desteği arıyoruz. 2026 MEB Robot
              Yarışması’nda Türkiye 6., 11. ve 15. olduk.
            </p>
            <a className="vt-btn vt-btn--dark" {...instagramBaglantisi()}>
              {INSTAGRAM_METNI}
            </a>
            <Foto
              src="vitrin/robot.webp"
              alt="Kulübün 2026’daki yarışma robotu: sarı ön tampon, mesafe sensörleri ve kablolar"
              real
            />
            <h2>Desteğiniz nerede işe yarar?</h2>
            <dl className="vt-needs">
              {DESTEK_YOLLARI.map((e: any) => (
                <div key={e.title}>
                  <dt>{e.title}</dt>
                  <dd>{e.text}</dd>
                </div>
              ))}
            </dl>
            <EksikNotu>{DESTEK_EKSIKLERI.ihtiyac}</EksikNotu>
            <h2>Destek kime ulaşır?</h2>
            <p>
              Kulüp, Fatsa Cahit Zarifoğlu Anadolu Lisesi’nde çalışıyor. Öğrenciler ücret ödemiyor. Çalışırken
              başlarında her zaman öğretmen oluyor.
            </p>
            <EksikNotu>{DESTEK_EKSIKLERI.karsilik}</EksikNotu>
            <h2>Sponsorumuz</h2>
            <Sponsorlar />
            <h2>Nasıl başlarız?</h2>
            <p>
              {
                'Bize yazın. İşinizi ve nasıl destek olmak istediğinizi kısaca anlatın, gerisini birlikte konuşalım. İsterseniz okulumuza '
              }
              <a className="vt-inline" href={OKUL_URL} {...YENI_SEKME}>
                resmî sayfasından
              </a>
              {' da ulaşabilirsiniz.'}
            </p>
            <div className="vt-cta">
              <a className="vt-btn vt-btn--dark" {...instagramBaglantisi()}>
                {INSTAGRAM_METNI}
              </a>
              <PaylasDugmesi title={DESTEK_BASLIGI} />
            </div>
            <aside className="vt-next">
              <h2>Önce bizi tanıyın</h2>
              <a href="#/robot">{HIKAYE_BASLIGI}</a>
              <a href="#basarilar">Başarılarımız</a>
              <a href="#projeler">Projelerimiz</a>
            </aside>
          </article>
        ) : T ? (
          <article className="vt-wrap vt-post">
            <h1 tabIndex={-1}>{T}</h1>
            <p>Adres değişmiş ya da yanlış yazılmış olabilir.</p>
            <a className="vt-btn vt-btn--dark" href="#anasayfa">
              Ana sayfaya dön
            </a>
          </article>
        ) : (
          <Fragment>
            <section className="vt-hero" id="anasayfa" aria-labelledby="anasayfa-b">
              <div className="vt-wrap">
                <div className="vt-hero__text">
                  <h1 id="anasayfa-b" tabIndex={-1}>
                    Robot yapıyor, kod yazıyoruz
                  </h1>
                  <div>
                    <p>2017’den beri Fatsa Cahit Zarifoğlu Anadolu Lisesi’nin yazılım ve robotik kulübüyüz.</p>
                    <div className="vt-cta">
                      <a className="vt-btn vt-btn--coral" href="#basarilar">
                        Neler başardık?
                      </a>
                      <a className="vt-btn vt-btn--line" href="#projeler">
                        Projelerimiz
                      </a>
                    </div>
                  </div>
                </div>
                <img
                  src="vitrin/ekip.webp"
                  srcSet="vitrin/ekip-750.webp 750w, vitrin/ekip-1200.webp 1200w, vitrin/ekip.webp 2000w"
                  sizes="(max-width: 1136px) calc(100vw - 24px), 1096px"
                  fetchPriority="high"
                  width={2e3}
                  height={1112}
                  alt="Kulüp ekibi 18. Uluslararası MEB Robot Yarışması’nda, Antalya, Mayıs 2026"
                />
              </div>
            </section>
            <section className="vt-wrap vt-ach" id="basarilar" aria-labelledby="basarilar-b">
              <h2 id="basarilar-b">Başarılar</h2>
              <a className="vt-lead" href={`#/yazi/${E.id}`}>
                {Te && <img src={Te.src} alt={Te.alt} />}
                <div>
                  <h3>{Ee.title}</h3>
                  <p>{Ee.text}</p>
                  <span className="vt-more">Haberi oku</span>
                </div>
                <Dereceler item={E} />
              </a>
              <HaberListesi list={D.slice(0, 4)} />
              {D.length > 4 && (
                <details className="vt-fold" open={m} onToggle={(e: any) => setM(e.currentTarget.open)}>
                  <summary>Diğer haberler ({D.length - 4})</summary>
                  <HaberListesi list={D.slice(4)} />
                </details>
              )}
              <details className="vt-fold vt-years" open={y} onToggle={(e: any) => setY(e.currentTarget.open)}>
                <summary>
                  <h3>Yıllar içinde</h3>
                </summary>
                <p>2018 ve 2021 okulumuzun TEKNOFEST dereceleri, diğerleri kulübümüzün.</p>
                <ol>
                  {yillar.map((e: any) => (
                    <li key={e.year} className={e.club ? 'is-club' : undefined}>
                      <b>{e.year}</b>
                      <strong>{e.result}</strong>
                      <span>{e.text}</span>
                    </li>
                  ))}
                </ol>
                <small>
                  {'Kaynaklar: '}
                  <a href={KAYNAKLAR.school} target="_blank" rel="noopener noreferrer">
                    okulun resmî sayfası
                  </a>
                  {', 2019 için '}
                  <a href={KAYNAKLAR.y2019} {...YENI_SEKME}>
                    Fatsa Son Dakika Haber
                  </a>
                </small>
              </details>
            </section>
            {we.length > 0 && (
              <section className="vt-wrap vt-section" id="duyurular" aria-labelledby="duyurular-b">
                <h2 id="duyurular-b">Kulüpten haberler</h2>
                <div className="vt-news">
                  {we.map((e: any) => (
                    <article key={`${e.kind}${e.id}`}>
                      {e.image_url && (
                        <img
                          src={e.image_url}
                          alt=""
                          loading="lazy"
                          onError={(e: any) => {
                            e.currentTarget.style.display = 'none'
                          }}
                        />
                      )}
                      <h3>{e.title}</h3>
                      <p>{e.summary}</p>
                      <small>
                        {e.kind}
                        {', '}
                        {uzunTarih(e.date)}
                      </small>
                    </article>
                  ))}
                </div>
              </section>
            )}
            <section className="vt-club" id="kulup" aria-labelledby="kulup-b">
              <div className="vt-wrap">
                <div className="vt-club__intro">
                  <h2 id="kulup-b">Kulüpte kimler var?</h2>
                  <p>
                    Bir robotun yarışmaya çıkması için kod da gövde de gerekiyor. Bu yüzden iki ekip birlikte çalışıyor,
                    yeni gelenler de onların yanında öğreniyor.
                    {Oe && <a href={`#/yazi/${Oe.id}`}>Kulübü daha yakından tanı</a>}
                  </p>
                </div>
                <div className="vt-teams">
                  {EKIPLER.map((e: any) => (
                    <article key={e.id}>
                      <h3>
                        {EKIP_ON_EKI[e.id] && <span>{EKIP_ON_EKI[e.id]} </span>}
                        {e.name}
                      </h3>
                      <p>{e.text}</p>
                    </article>
                  ))}
                </div>
                {ie.length > 0 && (
                  <div className="vt-doors">
                    {ie.map((e: any) => (
                      <a key={e.id} href={`#/${e.id}`}>
                        <h3>{e.title}</h3>
                        <p>{e.text}</p>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </section>
            <section className="vt-wrap vt-section vt-how" id="katil" aria-labelledby="katil-b">
              <div>
                <h2 id="katil-b">Kulübe nasıl katılırım?</h2>
                <p className="vt-how__lead">
                  Okulumuzun 9 ve 10. sınıfları gelip bizimle konuşuyor, çömez olarak başlıyor. Ücret yok, kendi
                  bilgisayarını getirmen de gerekmiyor.
                </p>
                <ol>
                  {KATILIM_ADIMLARI.map((e: any) => (
                    <li key={e.title}>
                      <h3>{e.title}</h3>
                      <p>{e.text}</p>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="vt-parent">
                <h3>Veliyseniz</h3>
                <ul>
                  <li>Kulüp ücretsiz.</li>
                  <li>Öğrencinin bilgisayar getirmesi gerekmiyor.</li>
                  <li>Çalışırken öğretmen her zaman yanımızda.</li>
                </ul>
                <p>
                  {'Sorularınız için okulumuza '}
                  <a className="vt-inline" href={OKUL_URL} {...YENI_SEKME}>
                    resmî sayfasından
                  </a>
                  {' ulaşabilirsiniz.'}
                </p>
                <EksikNotu>Toplantı günü, saati ve yeri</EksikNotu>
              </div>
              <div className="vt-try">
                <h3>Gelmeden önce denemek istersen</h3>
                <ul>
                  <li>
                    <a href={KOD_ARENA_URL} {...YENI_SEKME}>
                      <b>Kod Arena</b>
                      <span>Kod yazma alıştırmaları, yeni sekmede açılır</span>
                    </a>
                  </li>
                  <li>
                    <a href="#/proje/robotik-oda">
                      <b>Kapı denemesi</b>
                      <span>Soruyu çöz, ekrandaki kapıyı aç</span>
                    </a>
                  </li>
                  <li>
                    <a href="#/proje/meb-robot/dene">
                      <b>Robotun sanal sahası</b>
                      <span>Yedi satırlık koddaki hatayı bul</span>
                    </a>
                  </li>
                </ul>
              </div>
              <div className="vt-faq">
                <h3>Sık sorulanlar</h3>
                {SIK_SORULANLAR.filter((e: any) => e.a || true).map((e: any) => (
                  <details
                    key={e.q}
                    open={g.includes(e.q)}
                    onToggle={(t: any) => {
                      const n = t.currentTarget.open
                      setG((t: any) => (n === t.includes(e.q) ? t : n ? [...t, e.q] : t.filter((t: any) => t !== e.q)))
                    }}
                  >
                    <summary>{e.q}</summary>
                    {e.a && <p>{e.a}</p>}
                    {e.eksik && <EksikNotu>{e.eksik}</EksikNotu>}
                  </details>
                ))}
              </div>
            </section>
            <section className="vt-wrap vt-section" id="robot" aria-labelledby="robot-b">
              <a className="vt-tale" href="#/robot">
                <img
                  src={HIKAYE_GORSELI}
                  srcSet={`${kucukGorsel(HIKAYE_GORSELI)} 420w, ${HIKAYE_GORSELI} 560w`}
                  sizes="(max-width: 860px) 124px, 574px"
                  alt=""
                  loading="lazy"
                />
                <div>
                  <h2 id="robot-b">{HIKAYE_BASLIGI}</h2>
                  <p>Atölyeden Antalya’ya, oradan yeni sezonun şasilerine.</p>
                  <span className="vt-more">Hikâyeyi oku</span>
                </div>
              </a>
            </section>
            <section className="vt-wrap vt-section vt-pro" id="projeler" aria-labelledby="projeler-b">
              <div className="vt-pro__head">
                <h2 id="projeler-b">Projelerimiz</h2>
                <p>Çoğu, okulda ya da çevremizde gördüğümüz bir ihtiyaçtan doğdu.</p>
              </div>
              <div className="vt-pro__list">
                <ul>{fe.slice(0, 5).map(projeSatiri)}</ul>
                <button
                  type="button"
                  className="vt-pro__more"
                  aria-expanded={s}
                  aria-controls="diger-projeler"
                  onClick={() => setS(!s)}
                >
                  Diğer projeler
                </button>
                <ul id="diger-projeler" className={s ? undefined : 'is-closed'}>
                  {fe.slice(5).map(projeSatiri)}
                </ul>
              </div>
              <KapiDenemesi />
            </section>
            <section className="vt-wrap vt-section" id="sponsor" aria-labelledby="sponsor-b">
              <h2 id="sponsor-b">Sponsorumuz</h2>
              <Sponsorlar />
              <a className="vt-inline vt-destek-link" href="#/destek">
                Siz de destek olun
              </a>
              <EksikNotu>{SPONSOR_EKSIGI}</EksikNotu>
            </section>
            <section className="vt-join" id="iletisim" aria-labelledby="iletisim-b">
              <div className="vt-wrap">
                <h2 id="iletisim-b">İletişim</h2>
                <p>Destek, iş birliği ve haber için bizimle iletişime geçin.</p>
                <div className="vt-ways">
                  {ILETISIM_KARTLARI.map((e: any) => (
                    <a key={e.title} {...(e.link ?? instagramBaglantisi())}>
                      <h3>{e.title}</h3>
                      <p>{e.text}</p>
                      <span className="vt-more">{e.action}</span>
                    </a>
                  ))}
                </div>
                {''}
                <EksikNotu>Kulübün yeni e-posta adresi. Gelene kadar düğmeler Instagram’a gidiyor.</EksikNotu>
                <a className="vt-btn vt-btn--dark" href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">
                  Instagram’da takip et
                </a>
              </div>
            </section>
            {oe && (
              <section className="vt-wrap vt-section vt-members" id="etkinlikler" aria-labelledby="etkinlikler-b">
                <div>
                  <h2 id="etkinlikler-b">Etkinlikler</h2>
                  <h3>Etkinlik takvimi panelde</h3>
                  <p>
                    Yaklaşan etkinlikleri ve kulüp araçlarını üyelerimiz giriş yaptıktan sonra görür. Bu sistemi de
                    kulüp yazdı.
                  </p>
                  <dl>
                    <dt>
                      <InstagramSimgesi />
                    </dt>
                    <dd>üyelere özel takvim</dd>
                  </dl>
                  <button className="vt-btn vt-btn--dark" onClick={le}>
                    {loggedIn ? 'Panele dön' : 'Üye girişi yap'}
                  </button>
                </div>
                <div className="vt-tools">
                  <article>
                    <h3>Stok</h3>
                    <p>Ürün, konum ve minimum stok takibi.</p>
                  </article>
                  <article>
                    <h3>Zimmet</h3>
                    <p>Üyelerin aldıkları envanterler kayıt altında.</p>
                  </article>
                  <article>
                    <h3>Üyelik</h3>
                    <p>Üyeler adminlerin onayıyla katılabilir.</p>
                  </article>
                  <article>
                    <h3>Vitrin</h3>
                    <p>Duyurular ve başarılar bu sayfada yayınlanır.</p>
                  </article>
                </div>
              </section>
            )}
          </Fragment>
        )}
      </main>
      <footer className="vt-footer">
        <div className="vt-wrap">
          <div>
            <strong>CZAL Software</strong>
            <p>Fatsa Cahit Zarifoğlu Anadolu Lisesi, Yazılım ve Robotik Kulübü. Fatsa, Ordu</p>
          </div>
          <nav aria-label="Dış bağlantılar">
            {SPONSORLAR.map((e: any) => (
              <a key={e.name} href={e.href} target="_blank" rel="noopener">
                {'Sponsorumuz '}
                {e.name}
              </a>
            ))}
            <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">
              Instagram
            </a>
            <a href={OKUL_URL} target="_blank" rel="noopener noreferrer">
              Okulun resmî sayfası
            </a>
          </nav>
          <small>© 2027 CZAL Software</small>
        </div>
      </footer>
    </div>
  )
}
export const INSTAGRAM_METNI = 'Instagram’dan yazın'
export const instagramBaglantisi = () => ({
  href: INSTAGRAM_URL,
  target: '_blank',
  rel: 'noopener noreferrer',
})
export const sayfaBaglantilari = () => [...document.querySelectorAll<HTMLElement>('.vt main a')]
export const BULUNAMADI = 'Bu sayfayı bulamadık'
export const HIKAYE_BASLIGI = 'Robotumuzun hikâyesi'
export const HIKAYE_GORSELI = 'vitrin/robot-yakin.webp'
export const EKIP_ON_EKI: Record<string, string> = {
  mekanik: 've',
  comez: 'yanlarında',
}
export function ayniMetin(e: any) {
  return e
}
export function projeSatiri(e: any) {
  return (
    <li key={e.id}>
      <a href={`#/proje/${e.id}`}>
        <h3>{e.name}</h3>
        <p>{e.tagline}</p>
        <small>{durumlar[e.status]}</small>
      </a>
    </li>
  )
}
export const DESTEK_BASLIGI = 'Kulübe destek olun'
export const YENI_SEKME = {
  target: '_blank',
  rel: 'noopener noreferrer',
}
export const ILETISIM_KARTLARI = [
  {
    title: 'Öğrenciyim, sorum var',
    text: 'Aklına takılanı yaz: ne yapıyoruz, nasıl başlanıyor, sana uygun mu?',
    action: 'Instagram’dan yaz',
  },
  {
    title: 'Veliyim, sorum var',
    text: 'Kulüp ve öğrenciniz hakkındaki sorular için okulumuza ulaşın.',
    action: 'Okulun sayfasını aç',
    link: {
      href: OKUL_URL,
      ...YENI_SEKME,
    },
  },
  {
    title: 'Destek olmak istiyorum',
    text: 'Kulübe destek olmak isteyen esnaf, firma ve kurumlar için.',
    action: 'Nerede işe yarar?',
    link: {
      href: '#/destek',
    },
  },
  {
    title: 'Haber yapmak istiyorum',
    text: 'Basın ve okul yayınları için bilgi ve röportaj istekleri.',
    action: INSTAGRAM_METNI,
  },
]
export function EksikNotu({ children }: any) {
  return children && EKSIKLERI_GOSTER ? (
    <p className="vt-eksik">
      <b>Eksik bilgi</b> {children}
    </p>
  ) : null
}
export function Sponsorlar() {
  return (
    <ul className="vt-sponsor">
      {SPONSORLAR.map((e: any) => (
        <li key={e.name}>
          <a href={e.href} target="_blank" rel="noopener">
            {e.logo ? <img src={e.logo} alt={e.name} /> : <strong>{e.name}</strong>}
            <span>{e.text}</span>
            <span className="vt-more">Sitesine git</span>
          </a>
        </li>
      ))}
    </ul>
  )
}
export const KISI_SAYFALARI = [
  {
    id: 'ekip',
    title: 'Ekibimiz',
    text: 'Kulüpte kim ne yapıyor?',
    list: UYELER,
    sample: {
      name: 'Örnek kişi',
      team: 'Yazılım',
      does: 'Kulüpte ne yaptığı',
    },
    eksik: 'Her üye için sitede görünecek adı, ekibi, ne yaptığı ve isterse fotoğrafı',
  },
  {
    id: 'mezunlar',
    title: 'Mezunlarımız',
    text: 'Kulüpten sonra nereye gittiler, şimdi ne yapıyorlar?',
    list: MEZUNLAR,
    sample: {
      name: 'Örnek mezun',
      year: '20..',
      now: 'Hangi bölümde okuduğu ya da çalıştığı',
    },
    eksik: 'Instagram’daki mezun röportajlarının görselleri ya da yazıları',
  },
]
export function Kisiler({ list, sample }: any) {
  const n = list.length
    ? list
    : [1, 2, 3, 4].map((e: any) => ({
        ...sample,
        name: `${sample.name} ${e}`,
      }))
  return (
    <ul className="vt-people">
      {n.map((e: any) => (
        <li key={e.name}>
          {e.photo ? (
            <img src={e.photo} alt="" loading="lazy" />
          ) : (
            <span aria-hidden="true">{e.name.slice(0, 1).toLocaleUpperCase('tr')}</span>
          )}
          <h2>{e.name}</h2>
          <small>{'team' in e ? e.team : `${e.year} mezunu`}</small>
          <p>{'team' in e ? e.does : e.now}</p>
          {'quote' in e && e.quote && <blockquote>{e.quote}</blockquote>}
        </li>
      ))}
    </ul>
  )
}
export function basligaOdaklan(e = false) {
  document.querySelector<HTMLElement>('.vt h1')?.focus({
    preventScroll: !e,
  })
}
export function PaylasDugmesi({ title }: any) {
  const [t, setT] = useState<any>('')
  const r = typeof navigator < 'u' && typeof navigator.share == 'function'
  const i = async () => {
    const t = `${window.location.origin}${window.location.pathname}${window.location.hash}`
    if (r) {
      try {
        await navigator.share({
          title,
          url: t,
        })
        return
      } catch (e: any) {
        if (e instanceof Error && e.name === 'AbortError') {
          return
        }
      }
    }
    try {
      await navigator.clipboard.writeText(t)
      setT('Bağlantı kopyalandı.')
    } catch {
      setT('Kopyalanamadı. Adresi tarayıcının adres çubuğundan alabilirsin.')
    }
  }
  return (
    <div className="vt-share">
      <button type="button" className="vt-btn" onClick={() => void i()}>
        {r ? 'Paylaş' : 'Bağlantıyı kopyala'}
      </button>
      <span role="status">{t}</span>
    </div>
  )
}
export function InstagramSimgesi() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="11" r="2" />
      <path d="M12 13v3" />
    </svg>
  )
}
export function sonrakiler(e: any, t: any, n: any) {
  const r = e.indexOf(t)
  return [...e.slice(r + 1), ...e.slice(0, Math.max(r, 0))].slice(0, n)
}
export function uzunTarih(e: any) {
  const t = new Date(e)
  return Number.isNaN(t.getTime())
    ? e
    : t.toLocaleDateString('tr-TR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
}
export function Foto({ src, alt, real, caption, full }: any) {
  return (
    <figure className={full ? 'vt-photo vt-photo--tam' : 'vt-photo'}>
      <img src={src} alt={alt} loading="lazy" />
      {!real && <figcaption className="vt-note">Görsel temsilîdir</figcaption>}
      {real && caption && <figcaption>{caption}</figcaption>}
    </figure>
  )
}
// Proje ve yazı sayfalarındaki başlıklı bölümler (icerik.js > sections)
export function Bolumler({ list }: any) {
  return (list ?? []).map((e: any) => (
    <section key={e.title} className="vt-bolum">
      <h2>{e.title}</h2>
      {e.text?.map((e: any) => (
        <p key={e}>{e}</p>
      ))}
      {e.rows && (
        <dl>
          {e.rows.map(([e, t]: any) => (
            <div key={e}>
              <dt>{e}</dt>
              <dd>{t}</dd>
            </div>
          ))}
        </dl>
      )}
      {e.image && <Foto {...e.image} />}
    </section>
  ))
}
export function Izle({ video }: any) {
  return video ? (
    <a className="vt-btn vt-btn--coral" href={video.href} {...YENI_SEKME}>
      {video.label}
    </a>
  ) : null
}
export const HABER_OZETLERI: Record<string, { title: string; text: string }> = {
  'meb-robot-2026': {
    title: 'Antalya’dan üç dereceyle döndük',
    text: '18. Uluslararası MEB Robot Yarışması, Mayıs 2026',
  },
}
export function HaberListesi({ list }: any) {
  return (
    <div className="vt-stories">
      {list.map((e: any) => (
        <a key={e.id} href={`#/yazi/${e.id}`}>
          <h3>{e.title}</h3>
          <span>{[e.when, e.source].filter(Boolean).join(', ')}</span>
          {e.image?.real && <img src={kucukGorsel(e.image.src)} alt="" loading="lazy" />}
        </a>
      ))}
    </div>
  )
}
export function Dereceler({ item }: any) {
  return item.ranks ? (
    <div className="vt-ranks">
      <p>
        {item.ranks.map((e: any) => (
          <b key={e}>{e} </b>
        ))}
      </p>
      {item.ranksNote && <span>{item.ranksNote}</span>}
    </div>
  ) : null
}
