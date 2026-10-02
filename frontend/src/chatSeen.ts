/**
 * Sohbet "okundu" işareti ve okunmamış mesaj sayımı.
 *
 * Sayaç neden çalışmıyordu? İki kök neden vardı:
 *
 * 1) `seenAt` varsayılanı 0'dı (`localStorage.getItem(...) || 0`). Tarayıcıda
 *    anahtar yokken GEÇMİŞTEKİ tüm mesajlar "okunmamış" sayılıyordu; rozet
 *    "1"de takılı kalıyordu. Artık anahtar yoksa "şimdi" kabul edilir:
 *    ilk girişte geçmiş okunmuş sayılır, yalnız yeni mesajlar sayılır.
 *
 * 2) Zaman damgası yorumu. Sunucu naive (zaman dilimsiz) ISO döndürürse
 *    `new Date('...T20:00:00')` tarayıcıda YEREL saat sanılır; UTC+3'te 3 saat
 *    geriye kayar ve yeni mesaj "eski" görünüp hiç sayılmazdı. `parseStamp`
 *    zaman dilimi yoksa UTC kabul eder → iki uçlu hata biter.
 *
 * Ayrıca okunmamış liste mesaj KİMLİĞİYLE tutulur; böylece her yoklamada aynı
 * mesaj yeniden sayılıp sayaç şişmez.
 */

export const CHAT_SEEN_KEY = 'chat_seen_at'
/** Okundu işareti değişince aynı sekmedeki diğer bileşenlere haber verir. */
export const CHAT_SEEN_EVENT = 'chat-seen'

/** Zaman damgasını milisaniyeye çevirir; zaman dilimi yoksa UTC kabul eder. */
export function parseStamp(value?: string | number | null): number {
  if (value === null || value === undefined || value === '') return 0
  if (typeof value === 'number') return value
  // "2026-10-02T20:00:00" gibi zaman dilimsiz metin UTC sayılır (sunucu UTC yazar).
  const text = /[zZ]|[+-]\d{2}:?\d{2}$/.test(value) ? value : `${value}Z`
  const parsed = new Date(text).getTime()
  if (!Number.isNaN(parsed)) return parsed
  const fallback = new Date(value).getTime()
  return Number.isNaN(fallback) ? 0 : fallback
}

/** Kayıtlı okundu işareti. Kayıt yoksa "şimdi" sayılır ve yazılır (geçmiş sayılmaz). */
export function readChatSeenAt(now = Date.now()): number {
  try {
    const stored = localStorage.getItem(CHAT_SEEN_KEY)
    if (stored) {
      const value = Number(stored)
      if (Number.isFinite(value) && value > 0) return value
    }
    localStorage.setItem(CHAT_SEEN_KEY, String(now))
    return now
  } catch {
    // localStorage kapalıysa (gizli sekme) sayfa ömrü boyunca "şimdi" yeterli.
    return now
  }
}

/** Okundu işaretini ileri alır ve aynı sekmedeki bileşenleri haberdar eder. */
export function markChatSeen(at = Date.now()): number {
  try {
    localStorage.setItem(CHAT_SEEN_KEY, String(at))
  } catch { /* yazamazsa da etkinlik gider */ }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CHAT_SEEN_EVENT))
  }
  return at
}

/** Benden sonra yazılan (okunmamış) mesajlar. */
export function freshMessages<T extends { id: number; user_id: number; created_at: string }>(
  list: T[],
  meId: number | undefined,
  seenAt: number,
): T[] {
  return list.filter((m) => m.user_id !== meId && parseStamp(m.created_at) > seenAt)
}

/** Okunmamış mesajların kimlikleri (tekrarsız). */
export function freshIds(
  list: Array<{ id: number; user_id: number; created_at: string }>,
  meId: number | undefined,
  seenAt: number,
): number[] {
  return Array.from(new Set(freshMessages(list, meId, seenAt).map((m) => m.id)))
}