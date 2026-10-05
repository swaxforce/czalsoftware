/**
 * Sohbet "okundu" işareti ve okunmamış mesaj sayımı.
 *
 * Sayaç neden çalışmıyordu? Üç kök neden vardı:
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
 * 3) ANAHTAR KULLANICIYA BAĞLI DEĞİLDİ. İşaret `chat_seen_at` adıyla TEK
 *    bir yerde tutuluyordu; kullanıcı çıkıp yeniden girince (veya başka biri
 *    aynı cihazda girse) o kullanıcının eski mesajları "yeni" sayılıyor,
 *    yani "tekrar giriş yapınca eski mesajı yeni sanma" şikâyeti bu geliyordu.
 *    Artık anahtar kullanıcı kimliğini içerir: `chat_seen_at:7`.
 *
 * Ayrıca okunmamış liste mesaj KİMLİĞİYLE tutulur; böylece her yoklamada aynı
 * mesaj yeniden sayılıp sayaç şişmez.
 */

export const CHAT_SEEN_KEY = 'chat_seen_at'
/** Okundu işareti değişince aynı sekmedeki diğer bileşenlere haber verir. */
export const CHAT_SEEN_EVENT = 'chat-seen'

/**
 * Kullanıcıya özel depolama anahtarı.
 *
 * Anahtar kullanıcı içerir; böylece A kullanıcısının okundu işareti B
 * kullanıcısını etkilemez ve çıkıp girince eski mesajlar yeniden "yeni"
 * sayılmaz.
 */
export function chatSeenKey(userId?: number | null): string {
  return userId ? `${CHAT_SEEN_KEY}:${userId}` : CHAT_SEEN_KEY
}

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

/** Kayıtlı okundu işareti. Kayıt yoksa "şimdi" sayılır ve yazılır (geçmiş sayılmaz).
 *  `userId` verilirse işaret o kullanıcıya özeldir. */
export function readChatSeenAt(now = Date.now(), userId?: number | null): number {
  try {
    const stored = localStorage.getItem(chatSeenKey(userId))
    if (stored) {
      const value = Number(stored)
      if (Number.isFinite(value) && value > 0) return value
    }
    localStorage.setItem(chatSeenKey(userId), String(now))
    return now
  } catch {
    // localStorage kapalıysa (gizli sekme) sayfa ömrü boyunca "şimdi" yeterli.
    return now
  }
}

/** Okundu işaretini ileri alır ve aynı sekmedeki bileşenleri haberdar eder. */
export function markChatSeen(at = Date.now(), userId?: number | null): number {
  try {
    localStorage.setItem(chatSeenKey(userId), String(at))
  } catch { /* yazamazsa da etkinlik gider */ }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CHAT_SEEN_EVENT))
  }
  return at
}

/**
 * SAHTE YENİ MESAJ DÜZELTMESİ
 * ─────────────────────────────
 * Şikâyet: "siteye girince hâlâ eski mesajı yeni mesaj gibi bildiriyor".
 *
 * Neden oluyordu? `chat_seen_at:<id>` kalıcı bir işarettir. Kullanıcı
 * dün sohbeti açmış, bugün siteye girmiş; işaret DÜN'de kalmış, aradaki
 * (dün akşam yazılmış) mesajların hepsi "okunmamış" çıkıyor. Yani sayaç
 * doğru çalışıyor ama "yeni" tanımı yanlış: kullanıcı siteye GİRERKEN
 * ortada duran her şey geçmiş sayılmalı, yalnızca o andan SONRA gelen
 * mesajlar yeni olmalı.
 *
 * Çözüm: `baselineChatSeen` — ilk yüklemede geçmişi okunmuş sayar.
 *
 * Saat farkı tuzağı: `markChatSeen(Date.now())` tarayıcı saatini yazar,
 * mesaj damgaları SUNUCU saatidir (UTC). Sunucu saati tarayıcıdan ilerideyse
 * yeni mesaj "geçmiş" görünür (hiç sayılmaz), gerideyse eski mesaj "yeni"
 * görünür (şikâyet edilen durum). Bu yüzden taban `Math.max(enYeniDamga, şimdi)`:
 * iki saat kayması hangi yönde olursa olsun eski mesaj yeni sayılmaz.
 */

/** Sohbetteki en yeni mesajın damgası (liste boşsa 0). */
export function latestStamp<T extends { created_at: string | number }>(list: T[]): number {
  return list.reduce((max, m) => Math.max(max, parseStamp(m.created_at)), 0)
}

/**
 * Sayfa açılışı başlangıcı: o an var olan mesajların TAMAMI okunmuş sayılır.
 *
 * Sonraki yoklamalarda yalnızca bu andan sonra gelen mesajlar sayılır.
 * Hem ChatWidget hem NotificationCenter İLK yüklemede çağırır (bileşen başına
 * bir kez; yoksa her yoklamada sayaç sıfırlanırdı).
 */
export function baselineChatSeen<T extends { created_at: string | number }>(
  list: T[],
  userId?: number | null,
  now = Date.now(),
): number {
  const at = Math.max(latestStamp(list), now)
  return markChatSeen(at, userId)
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