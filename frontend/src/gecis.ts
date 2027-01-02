import { API } from './api'
import { STOK_SITE_URL } from './site'

/**
 * Ana siteye girmiş üye stok sitesini ve Kuzgun'u tekrar giriş yapmadan açar.
 *
 * Her tıklamada sunucudan 60 saniyelik, tek kullanımlık belirteç alınır ve
 * yalnız aşağıdaki adreslere `#` parçası olarak verilir: bu parça hiçbir
 * sunucuya gönderilmez. Belirteç alınamazsa site kendi giriş ekranıyla açılır.
 */
const HEDEFLER = { kuzgun: 'https://kuzgun-web.onrender.com', stok: new URL(STOK_SITE_URL).origin } as const
export type Hedef = keyof typeof HEDEFLER
const BEKLEME_MS = 12_000
const BELIRTEC = /^[\w-]+\.[\w-]+$/

/** Adres geçişli sitelerden birine mi gidiyor? */
export function gecisHedefi(adres: string): Hedef | null {
  let koken = ''
  try { koken = new URL(adres).origin } catch { return null }
  return (Object.keys(HEDEFLER) as Hedef[]).find((h) => HEDEFLER[h] === koken) ?? null
}

/** Belirteçli adres; açılacak sayfa (`#urun/5`) varsa stok sitesi için korunur. */
export function gecisAdresi(adres: string, belirtec: unknown): string {
  const hedef = gecisHedefi(adres)
  if (!hedef || typeof belirtec !== 'string' || !BELIRTEC.test(belirtec)) return adres
  const sayfa = hedef === 'stok' ? new URL(adres).hash.slice(1) : ''
  return `${HEDEFLER[hedef]}/#gecis=${belirtec}${sayfa ? `&git=${encodeURIComponent(sayfa)}` : ''}`
}

type BelirtecAl = (hedef: Hedef) => Promise<{ belirtec?: unknown } | null>
let belirtecAl: BelirtecAl | null = null
/** Panel, oturum açıkken belirteç alma yolunu buraya verir; çıkınca null. */
export const gecisiKur = (al: BelirtecAl | null) => { belirtecAl = al }

async function belirtecli(adres: string): Promise<string> {
  const hedef = gecisHedefi(adres)
  if (!hedef || !belirtecAl) return adres
  try {
    const sure = new Promise<null>((r) => window.setTimeout(() => r(null), BEKLEME_MS))
    return gecisAdresi(adres, (await Promise.race([belirtecAl(hedef), sure]))?.belirtec)
  } catch {
    return adres
  }
}

/** Yeni sekmede açar. Tarayıcı sekmeyi engellediyse false döner. */
export async function yeniSekmedeAc(adres: string): Promise<boolean> {
  if (!belirtecAl || !gecisHedefi(adres)) {
    window.open(adres, '_blank', 'noopener,noreferrer')
    return true
  }
  // Sekme tıklama anında açılır; yanıt beklendikten sonra tarayıcı engellerdi.
  const sekme = window.open('', '_blank')
  if (!sekme) return false
  sekme.opener = null
  sekme.document.title = 'Açılıyor'
  sekme.document.body.textContent = 'Açılıyor…'
  const son = await belirtecli(adres)
  if (sekme.closed) return true
  const git = sekme.document.createElement('a')
  git.href = son
  git.rel = 'noopener noreferrer'
  git.referrerPolicy = 'no-referrer'
  sekme.document.body.append(git)
  git.click()
  return true
}

/** Aynı sekmede gider; bu sayfa geçmişte kalmaz. */
export async function gecisleGit(adres: string) {
  window.location.replace(await belirtecli(adres))
}

/** Ctrl/Shift ile ya da orta tuşla açan üyenin tıklaması tarayıcıya bırakılır. */
export const duzTiklama = (e: { button: number; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }) =>
  e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey

// ── Stok sitesi tarafı ──────────────────────────────────────────────────

/** Ana sitedeki oturumla gelmek için: okutulan ürün varsa dönüşte o açılır. */
export const stokGecisAdresi = (anaSite: string, urun?: number) => `${anaSite}/#stok-gecis${urun ? `/urun/${urun}` : ''}`

/** Ana sitede `#stok-gecis[/urun/5]`: stok sitesinde açılacak sayfa (yoksa ''), değilse null. */
export function istenenStokSayfasi(hash: string): string | null {
  const e = hash.match(/^#stok-gecis(?:\/(urun\/\d{1,9}))?$/)
  return e ? (e[1] ?? '') : null
}

/** Stok sitesine belirteçle gelindiyse belirteç ve açılacak sayfa. */
export function gelenGecis(hash: string): { belirtec: string; sayfa: string } | null {
  if (!hash.startsWith('#gecis=')) return null
  const p = new URLSearchParams(hash.slice(1))
  const belirtec = p.get('gecis') ?? ''
  const sayfa = p.get('git') ?? ''
  return { belirtec: BELIRTEC.test(belirtec) ? belirtec : '', sayfa: /^(urun\/\d{1,9}|panel\/\w+)$/.test(sayfa) ? sayfa : '' }
}

/** Belirteci oturuma çevirir; olmazsa bu tarayıcıdaki eski oturum ya da giriş ekranı kalır. */
export async function gecisiTamamla(belirtec: string): Promise<void> {
  if (!belirtec) return
  try {
    const yanit = await fetch(`${API}/api/v1/gecis/stok/oturum`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ belirtec }),
      signal: AbortSignal.timeout(BEKLEME_MS),
    })
    if (!yanit.ok) return
    const oturum = await yanit.json()
    localStorage.setItem('access_token', oturum.access_token)
    localStorage.setItem('refresh_token', oturum.refresh_token)
  } catch { /* giriş ekranı */ }
}
