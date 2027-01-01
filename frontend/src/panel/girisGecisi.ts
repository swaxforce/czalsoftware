export const GECE = '#04161b'
export const MERCAN = '#ef8a7d'
export const KEMIK = '#ece3d2'
export const SIKISMA_MS = 260
export const DAGILMA_MS = 1150
export const ORTULME_MS = 1520
export const BITIS_MS = 2250
export const KARE_PX = 66
export const KOD_SATIRLARI = `#include <Servo.h>

Servo kol;
const int SENSOR_ON = 7;
const int HIZ = 180;
int yumurta = 0;

void setup() {
  kol.attach(9);
  pinMode(SENSOR_ON, INPUT);
  Serial.begin(9600);
}

void loop() {
  int mesafe = mesafeOku(SENSOR_ON);
  if (mesafe < 12) {
    dur();
    yumurtaTopla();
    yumurta++;
  } else {
    ileri(HIZ);
  }
  Serial.println(yumurta);
}

void yumurtaTopla() {
  kol.write(90);
  delay(300);
  kol.write(0);
}

void ileri(int hiz) {
  analogWrite(5, hiz);
  analogWrite(6, hiz);
}
`.split('\n')
export const SIMGELER = ['{', '}', ';', '( )', '0', '1', 'if', '</>', '++', '=', 'int', '#', '&&', '[ ]', 'void', '//']
export const KOD_RENKLERI: Record<string, string> = {
  word: '#b5665d',
  call: '#3f93a3',
  num: '#a99f8a',
  rest: '#3a646d',
}
export function renklendir(e: any) {
  return (e.match(/#?[A-Za-z_]\w*(?=\s*\()|#?[A-Za-z_]\w*|\d+|[^A-Za-z_\d#]+|#/g) ?? []).map(
    (e: any, t: any, n: any) => ({
      text: e,
      kind: /^(#include|void|int|const|if|else)$/.test(e)
        ? 'word'
        : /^\d+$/.test(e)
          ? 'num'
          : /^[A-Za-z_]/.test(e) && (n[t + 1] ?? '').trimStart().startsWith('(')
            ? 'call'
            : 'rest',
    }),
  )
}
export let sinirla = false
export function hareketAz() {
  try {
    return typeof window < 'u' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}
export const ara = (e: any) => Math.min(1, Math.max(0, e))
export const yumusat = (e: any, t: any, n: any) => e + (t - e) * n
export const easeOutCubic = (e: any) => 1 - (1 - e) ** 3
export const easeInOutCubic = (e: any) => (e < 0.5 ? 4 * e ** 3 : 1 - (-2 * e + 2) ** 3 / 2)
export function ucgenlereBol(e: any, t: any, n: any, r = Math.random) {
  const i = Array.from(
    {
      length: t + 1,
    },
    (_, a) =>
      Array.from(
        {
          length: e + 1,
        },
        (_, o) => [
          (o + (o > 0 && o < e ? (r() - 0.5) * n : 0)) / e,
          (a + (a > 0 && a < t ? (r() - 0.5) * n : 0)) / t,
        ],
      ),
  )
  const a = []
  for (let n = 0; n < t; n++)
    for (let t = 0; t < e; t++) {
      const [e, r, o, s] = [i[n][t], i[n][t + 1], i[n + 1][t + 1], i[n + 1][t]]
      a.push([e, r, o], [e, o, s])
    }
  return a
}
export const daireyeYay = ([e, t]: any) => {
  const n = e * 2 - 1
  const r = t * 2 - 1
  return [n * Math.sqrt(1 - (r * r) / 2), r * Math.sqrt(1 - (n * n) / 2)]
}
export const agirlikMerkezi = (e: any) => [(e[0][0] + e[1][0] + e[2][0]) / 3, (e[0][1] + e[1][1] + e[2][1]) / 3]
export function devreYolu(e: any, t: any, n: any, r: any) {
  const i = Math.sign(t - e)
  const a = [[e, n]]
  let o = e
  let s = n
  for (; (t - o) * i > 0;) {
    o += i * (Math.abs(t - e) < 300 ? 12 + r() * 26 : 34 + r() * 90)
    a.push([o, s])
    const c = (s > n ? -1 : s < n || r() > 0.5 ? 1 : -1) * (14 + r() * 26)
    o += i * Math.abs(c)
    s += c
    a.push([o, s])
  }
  return a
}
export function girisGecisi({ origin, onCovered, onDone, motion = true }: any) {
  const i = () => {
    onCovered()
    onDone?.()
  }
  if (typeof document > 'u' || typeof window > 'u') {
    return i()
  }
  const a = document.documentElement.clientWidth
  const o = window.innerHeight
  if (sinirla || !motion || hareketAz() || !a || !o) {
    return i()
  }
  const s = document.createElement('div')
  s.className = 'lw-root'
  s.setAttribute('aria-hidden', 'true')
  const c = document.createElement('canvas')
  c.className = 'lw-canvas'
  s.append(c)
  const l = c.getContext('2d')
  if (!l) {
    return i()
  }
  const u = l
  sinirla = true
  const d = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(32e5 / (a * o)))
  c.width = Math.ceil(a * d)
  c.height = Math.ceil(o * d)
  u.scale(d, d)
  const f = Math.random
  const p = origin ?? new DOMRect(a / 2 - 90, o / 2 + 60, 180, 48)
  const m = a / 2
  const h = o / 2
  const g = Math.min(a * 0.27, o * 0.22, 128)
  const _ = document.querySelector<HTMLImageElement>('.gr-brand img')
  const v = !!_?.complete && _.naturalWidth > 0
  const y = v ? Math.min(_.naturalWidth, _.naturalHeight) : 0
  const b = document.createElement('canvas')
  b.width = b.height = Math.ceil(g * 2 * d)
  const x = b.getContext('2d')
  let S = null
  if (x) {
    x.beginPath()
    x.arc(b.width / 2, b.width / 2, b.width / 2, 0, Math.PI * 2)
    x.clip()
    x.fillStyle = '#fff'
    x.fillRect(0, 0, b.width, b.width)
    if (v && _) {
      x.drawImage(_, (_.naturalWidth - y) / 2, (_.naturalHeight - y) / 2, y, y, 0, 0, b.width, b.width)
    }
    try {
      S = x.getImageData(0, 0, b.width, b.width)
    } catch {
      S = null
    }
  }
  const C = ([e, t]: any) => {
    if (!S) {
      return [255, 255, 255]
    }
    const n = Math.round(((e + 1) / 2) * (b.width - 1))
    const r = (Math.round(((t + 1) / 2) * (b.width - 1)) * b.width + n) * 4
    return S.data[r + 3] > 200 ? [S.data[r], S.data[r + 1], S.data[r + 2]] : [255, 255, 255]
  }
  const w = (e: any, t: any) => agirlikMerkezi(e)[0] - agirlikMerkezi(t)[0]
  const T = ucgenlereBol(22, KARE_PX / 22, 0.62).sort(w)
  const E = ucgenlereBol(11, KARE_PX / 11, 0.5)
    .map((e: any) => e.map(daireyeYay))
    .sort(w)
  const D = T.map((e: any, t: any) => {
    const n = e.map(([e, t]: any) => [p.left + e * p.width, p.top + t * p.height])
    const r = E[t].map(([e, t]: any) => [m + e * g, h + t * g])
    const i = agirlikMerkezi(n)
    const a = agirlikMerkezi(r)
    const o = (i[0] - (p.left + p.width / 2)) / (p.width / 2)
    return {
      ca: i,
      cb: a,
      oa: n.map(([e, t]: any) => [e - i[0], t - i[1]]),
      ob: r.map(([e, t]: any) => [e - a[0], t - a[1]]),
      color: C(agirlikMerkezi(E[t])),
      delay: f() * 0.2 + Math.abs(o) * 0.12,
      bend: o * (50 + f() * 70) + (f() - 0.5) * 60,
      spin: (f() - 0.5) * 5,
      split: [o * (8 + f() * 16), (f() - 0.5) * 34],
    }
  })
  const O = Array.from(
    {
      length: a < 600 ? 22 : 34,
    },
    (_e, t) => {
      const n = f()
      const r = f() * Math.PI * 2
      const i = g * (1.15 + f() * 1.1)
      return {
        text: SIMGELER[t % SIMGELER.length],
        from: [p.left + n * p.width, p.top + f() * p.height],
        to: [m + Math.cos(r) * i, h + Math.sin(r) * i],
        bend: (f() - 0.5) * 220,
        delay: f() * 0.3,
        spin: (f() - 0.5) * 1.6,
        size: 15 + f() * 11,
        color: [MERCAN, '#7ad0dc', KEMIK][t % 3],
      }
    },
  )
  const k = a < 600 ? 21 : 24
  const A = Math.ceil(o / k)
  const j = document.createElement('canvas')
  j.width = c.width
  j.height = c.height
  const M = j.getContext('2d')
  if (M) {
    M.scale(d, d)
    M.font = `${a < 600 ? 13 : 15}px ui-monospace, 'Cascadia Code', Menlo, Consolas, monospace`
    M.textBaseline = 'middle'
    const e = M.measureText('0').width
    const t = Math.max(1, Math.round(a / 440))
    for (let n = 0; n < t; n++)
      for (let r = 0; r < A; r++) {
        let i = (a / t) * n + 20
        const o = KOD_SATIRLARI[(r + n * 13) % KOD_SATIRLARI.length]
        for (let t of renklendir(o)) {
          M.fillStyle = KOD_RENKLERI[t.kind]
          M.fillText(t.text, i, (r + 0.5) * k)
          i += t.text.length * e
        }
      }
  }
  const N = Array.from(
    {
      length: A,
    },
    (_e, t) => (t / A) * 620 + f() * 120,
  )
  const P = devreYolu(m + g, a + 60, h, f)
  const F = devreYolu(m - g, -60, h, f)
  const I = [...F.slice().reverse(), ...P]
  const L = (e: any) => {
    e.forEach(([e, t]: any, n: any) => (n ? u.lineTo(e, t) : u.moveTo(e, t)))
  }
  function R(e: any) {
    u.fillStyle = MERCAN
    yuvarlakKutu(u, p.left, p.top, p.width, p.height, Math.min(p.height / 2, 14))
    u.fill()
    u.save()
    u.clip()
    u.strokeStyle = GECE
    u.lineWidth = 0.6 + e * 1.2
    u.beginPath()
    for (let t of D) {
      if (!(Math.abs(t.ca[0] - (p.left + p.width / 2)) / (p.width / 2) > e * 1.15)) {
        L(t.oa.map(([e, n]: any) => [t.ca[0] + e, t.ca[1] + n]))
        u.closePath()
      }
    }
    u.stroke()
    u.restore()
  }
  function ee(e: any) {
    for (let t of D) {
      const n = easeInOutCubic(ara(((e - SIKISMA_MS) / 920 - t.delay) / 0.68))
      const r = Math.sin(Math.PI * n)
      const i = easeOutCubic(ara((e - SIKISMA_MS) / 260)) * (1 - n)
      const a = yumusat(t.ca[0], t.cb[0], n) + t.split[0] * i + t.bend * r
      const o = yumusat(t.ca[1], t.cb[1], n) + t.split[1] * i
      const s = t.spin * r
      const c = Math.cos(s)
      const l = Math.sin(s)
      const d = ara((n - 0.45) / 0.45)
      u.fillStyle = `rgb(${Math.round(yumusat(239, t.color[0], d))},${Math.round(yumusat(138, t.color[1], d))},${Math.round(yumusat(125, t.color[2], d))})`
      u.beginPath()
      t.oa.forEach((e: any, r: any) => {
        const i = yumusat(e[0], t.ob[r][0], n)
        const s = yumusat(e[1], t.ob[r][1], n)
        const d = a + i * c - s * l
        const f = o + i * l + s * c
        if (r) {
          u.lineTo(d, f)
        } else {
          u.moveTo(d, f)
        }
      })
      u.closePath()
      u.fill()
    }
  }
  function z(e: any) {
    u.textAlign = 'center'
    u.textBaseline = 'middle'
    for (let t of O) {
      const n = ara(((e - SIKISMA_MS) / 1260 - t.delay) / 0.7)
      if (n <= 0 || n >= 1) {
        continue
      }
      const r = easeOutCubic(n)
      u.save()
      u.globalAlpha = Math.min(1, n * 8, (1 - n) * 3)
      u.translate(yumusat(t.from[0], t.to[0], r) + t.bend * Math.sin(Math.PI * r), yumusat(t.from[1], t.to[1], r))
      u.rotate(t.spin * (1 - r))
      u.font = `700 ${t.size}px ui-monospace, 'Cascadia Code', Menlo, Consolas, monospace`
      u.fillStyle = t.color
      u.fillText(t.text, 0, 0)
      u.restore()
    }
  }
  function B(e: any) {
    const t = k * d
    for (let n = 0; n < A; n++) {
      const r = ara((e - SIKISMA_MS - N[n]) / 420)
      if (r <= 0) {
        continue
      }
      const i = Math.max(1, Math.round(j.width * r))
      u.drawImage(j, 0, n * t, i, t, 0, n * k, i / d, k)
    }
  }
  const te = (e: any) => {
    u.globalAlpha = e
    u.drawImage(b, m - g, h - g, g * 2, g * 2)
    u.globalAlpha = 1
  }
  function V(e: any, t: any) {
    const n = e.slice(1).map((t: any, n: any) => Math.hypot(t[0] - e[n][0], t[1] - e[n][1]))
    let r = n.reduce((e: any, t: any) => e + t, 0) * t
    u.beginPath()
    u.moveTo(e[0][0], e[0][1])
    let i = e[0]
    for (let t = 0; t < n.length && r > 0; t++) {
      const a = Math.min(1, r / n[t])
      i = [yumusat(e[t][0], e[t + 1][0], a), yumusat(e[t][1], e[t + 1][1], a)]
      u.lineTo(i[0], i[1])
      r -= n[t]
    }
    u.stroke()
    if (t < 1) {
      u.beginPath()
      u.arc(i[0], i[1], 5, 0, Math.PI * 2)
      u.fill()
    }
  }
  function H(e: any, t: any) {
    const n = (o / 2 + 90) * t * (e ? -1 : 1)
    const r = e ? -200 : o + 200
    u.save()
    u.translate(0, n)
    u.beginPath()
    L([...I, [a + 200, r], [-200, r]])
    u.closePath()
    u.save()
    u.clip()
    u.fillStyle = GECE
    u.fillRect(-60, -200, a + 120, o + 400)
    u.drawImage(j, 0, 0, a, o)
    te(1)
    u.restore()
    u.strokeStyle = KEMIK
    u.lineWidth = 2.5
    u.lineJoin = 'round'
    u.beginPath()
    L(I)
    u.stroke()
    u.restore()
  }
  let U: number | null = null
  let W = false
  let ne = false
  function re() {
    if (!ne) {
      ne = true
      if (!W) {
        W = true
        onCovered()
      }
      s.remove()
      document.documentElement.classList.remove('lw-playing')
      sinirla = false
      onDone?.()
    }
  }
  s.addEventListener('pointerdown', () => {
    if (U !== null && W) {
      U = Math.min(U, performance.now() - ORTULME_MS)
    }
  })
  function ie() {
    if (ne) {
      return
    }
    const e = performance.now()
    U ??= e
    const n = e - U
    if (
      n >= BITIS_MS ||
      Math.abs(window.innerHeight - o) > 160 ||
      Math.abs(document.documentElement.clientWidth - a) > 40
    ) {
      re()
      return
    }
    u.clearRect(0, 0, a, o)
    if (n < ORTULME_MS) {
      const e = ara(n / SIKISMA_MS)
      u.globalAlpha = e
      u.fillStyle = GECE
      u.fillRect(0, 0, a, o)
      u.globalAlpha = 1
      if (n < SIKISMA_MS) {
        R(e)
      } else {
        B(n)
        z(n)
        ee(n)
      }
      const t = ara((n - 1090) / 160)
      if (t > 0) {
        te(t)
      }
      if (n > DAGILMA_MS) {
        const e = easeInOutCubic(ara((n - DAGILMA_MS) / 370))
        u.strokeStyle = u.fillStyle = KEMIK
        u.lineWidth = 2.5
        u.lineJoin = 'round'
        V(P, e)
        V(F, e)
      }
    } else {
      const e = easeInOutCubic((n - ORTULME_MS) / 730)
      H(true, e)
      H(false, e)
    }
    if (!W && n >= SIKISMA_MS) {
      W = true
      onCovered()
    }
    requestAnimationFrame(ie)
  }
  document.body.appendChild(s)
  document.documentElement.classList.add('lw-playing')
  requestAnimationFrame(ie)
}
export function yuvarlakKutu(e: any, t: any, n: any, r: any, i: any, a: any) {
  const o = Math.max(0, Math.min(a, r / 2, i / 2))
  e.beginPath()
  e.moveTo(t + o, n)
  e.arcTo(t + r, n, t + r, n + i, o)
  e.arcTo(t + r, n + i, t, n + i, o)
  e.arcTo(t, n + i, t, n, o)
  e.arcTo(t, n, t + r, n, o)
  e.closePath()
}
