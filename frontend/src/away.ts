/**
 * "Masadan kalktım" (uzaklaşma) ekranının durumu.
 *
 * Neden localStorage? Bu bir KİŞİSEL durum: kullanıcı masadan kalkarken
 * açar, döndüğünde kapatır. Sunucuya yazmak yeni tablo/migration isterdi;
 * veri de başka üyelere gösterilmiyor (bildirim sistemi WhatsApp/sohbet
 * üzerinden zaten var). Sayfa yenilense bile ekran kaybolmasın diye
 * bitiş zamanı tarayıcıda saklanır.
 */
const KEY = 'away_until'
/** Kayıtlı bitiş zamanı; süresi geçmişse `null` (ekran açılmaz). */
export function readAwayUntil(): number | null {
  try {
    const raw = localStorage.getItem(KEY)
    const value = raw ? Number(raw) : 0
    if (!Number.isFinite(value) || value <= Date.now()) return null
    return value
  } catch {
    return null
  }
}
/** Bitiş zamanını yazar; `null` verilirse temizler. */
export function writeAwayUntil(until: number | null): void {
  try {
    if (until && until > Date.now()) localStorage.setItem(KEY, String(until))
    else localStorage.removeItem(KEY)
  } catch {
    /* gizli mod: sessizce geç, ekran yine de çalışır */
  }
}
/** "1 sa 12 dk" / "23 dk" / "az kaldı" biçiminde kalan süre. */
export function formatRemaining(ms: number): string {
  if (ms <= 0) return ''
  const totalMinutes = Math.ceil(ms / 60000)
  if (totalMinutes <= 1) return 'az kaldı'
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) return `${totalMinutes} dk`
  if (minutes === 0) return `${hours} sa`
  return `${hours} sa ${minutes} dk`
}
/** Hazır süre seçenekleri: `minutes: null` = "dönene kadar" (8 saat). */
export const AWAY_DURATIONS: { label: string; minutes: number | null }[] = [
  { label: '10 dakika', minutes: 10 },
  { label: '30 dakika', minutes: 30 },
  { label: '1 saat', minutes: 60 },
  { label: 'Dönene kadar', minutes: null },
]
/** "Dönene kadar" seçeneğinin varsayılan süresi (ekran kendiliğinden kapanır). */
export const AWAY_MAX_MINUTES = 8 * 60
export function awayUntilFromMinutes(minutes: number | null): number {
  return Date.now() + (minutes ?? AWAY_MAX_MINUTES) * 60000
}
