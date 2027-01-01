import { flushSync } from 'react-dom'
export const altSayfaMi = (e: any) => e.startsWith('#/')
export function kartKonumu(e: any, t?: any) {
  return (
    (t ? [t] : [...document.querySelectorAll('.vt main a')].filter((t: any) => t.getAttribute('href') === e))
      .map((e: any) => e.getBoundingClientRect())
      .find((e: any) => e.width > 0 && e.bottom > 90 && e.top < window.innerHeight) ?? null
  )
}
export function insetMetni(e: any, t: any, n: any) {
  const r = (e: any) => `${Math.max(0, Math.round(e))}px`
  return `inset(${r(e.top)} ${r(t - e.right)} ${r(n - e.bottom)} ${r(e.left)} round 18px)`
}
export const gecisYok = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || typeof document.startViewTransition != 'function'
export function sayfaGecisi({ from, to, clicked, update }: any) {
  if (gecisYok() || (!altSayfaMi(from) && !altSayfaMi(to))) {
    update()
    return
  }
  const i = altSayfaMi(to)
  perdeAc(i, i ? kartKonumu(to, clicked) : null, () => kartKonumu(from), update)
}
export function ekranGecisi({ opening, target, update }: any) {
  if (gecisYok()) {
    update()
    return
  }
  const r = () => document.querySelector(target)?.getBoundingClientRect() ?? null
  perdeAc(opening, opening ? r() : null, r, update, 'vt-gecis--ekran')
}
export function perdeAc(e: any, t: any, n: any, r: any, i = '') {
  const a = document.documentElement
  const o = ['vt-gecis', e ? '' : 'vt-gecis--kapan', i].filter(Boolean)
  a.classList.remove('vt-gecis--kapan', 'vt-gecis--ekran')
  a.classList.add(...o)
  let s = t
  const c: Animation[] = []
  const l = document.startViewTransition(() => {
    flushSync(r)
    if (!e) {
      s = n()
    }
  })
  l.ready
    .then(() => {
      const t = window.innerWidth
      const n = window.innerHeight
      const r = 'inset(0px 0px 0px 0px round 0px)'
      const i = `::view-transition-${e ? 'new' : 'old'}(root)`
      const o = s && insetMetni(s, t, n)
      const l: KeyframeAnimationOptions = {
        duration: o ? 520 : 260,
        easing: 'cubic-bezier(.45, .05, .15, 1)',
        fill: 'both',
      }
      if (o) {
        c.push(
          a.animate(
            {
              clipPath: e ? [o, r] : [r, o],
            },
            {
              ...l,
              pseudoElement: i,
            },
          ),
        )
      }
      c.push(
        a.animate(
          e
            ? [
                {
                  opacity: 0,
                },
                {
                  opacity: 1,
                  offset: o ? 0.06 : 1,
                },
                {
                  opacity: 1,
                },
              ]
            : [
                {
                  opacity: 1,
                },
                {
                  opacity: 1,
                  offset: o ? 0.93 : 0,
                },
                {
                  opacity: 0,
                },
              ],
          {
            ...l,
            pseudoElement: i,
          },
        ),
      )
    })
    .catch(() => {})
  l.finished
    .catch(() => {})
    .finally(() => {
      c.forEach((e: any) => e.cancel())
      if (sonGecis === l) {
        a.classList.remove('vt-gecis', 'vt-gecis--kapan', 'vt-gecis--ekran')
      }
    })
  sonGecis = l
}
/** En son başlayan geçiş: eskisi biterken yenisinin sınıflarını silmesin. */
let sonGecis: ViewTransition | null = null
