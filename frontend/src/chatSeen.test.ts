import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CHAT_SEEN_EVENT, CHAT_SEEN_KEY, baselineChatSeen, freshIds, freshMessages,
  latestStamp, markChatSeen, parseStamp, readChatSeenAt,
} from './chatSeen'

/** Node ortamında localStorage/window yok; tarayıcı davranışını taklit ediyoruz. */
function stubBrowser() {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => { store.set(k, String(v)) },
    removeItem: (k: string) => { store.delete(k) },
    clear: () => store.clear(),
  })
  const listeners = new Map<string, Set<() => void>>()
  vi.stubGlobal('window', {
    addEventListener: (type: string, fn: () => void) => {
      const set = listeners.get(type) ?? new Set()
      set.add(fn)
      listeners.set(type, set)
    },
    removeEventListener: (type: string, fn: () => void) => { listeners.get(type)?.delete(fn) },
    dispatchEvent: (event: { type: string }) => {
      listeners.get(event.type)?.forEach((fn) => fn())
      return true
    },
  })
  return { store, listeners }
}

afterEach(() => { vi.unstubAllGlobals() })

/**
 * Sohbet sayacı neden bozuktu? Zaman dilimsiz (naive) ISO damgası tarayıcıda
 * YEREL saat sanılıyordu; UTC+3'te 3 saat kayıyor ve yeni mesaj "eski" görünüp
 * hiç sayılmıyordu. `parseStamp` zaman dilimi yoksa UTC kabul eder.
 */
describe('parseStamp', () => {
  it('zaman dilimi yoksa UTC kabul eder (tarayıcı kayması olmaz)', () => {
    expect(parseStamp('2026-10-02T20:00:00')).toBe(Date.UTC(2026, 9, 2, 20, 0, 0))
  })

  it('Z ve saat farkı ekini doğru yorumlar', () => {
    expect(parseStamp('2026-10-02T20:00:00Z')).toBe(Date.UTC(2026, 9, 2, 20, 0, 0))
    expect(parseStamp('2026-10-02T23:00:00+03:00')).toBe(Date.UTC(2026, 9, 2, 20, 0, 0))
  })

  it('boş ve geçersiz değerde 0 döner', () => {
    expect(parseStamp(undefined)).toBe(0)
    expect(parseStamp(null)).toBe(0)
    expect(parseStamp('')).toBe(0)
    expect(parseStamp('tarih degil')).toBe(0)
    expect(parseStamp(1234)).toBe(1234)
  })
})

describe('okundu işareti', () => {
  it('kayıt yoksa "şimdi" der ve yazar (eskiden 0 idi → her şey okunmamış sayılıyordu)', () => {
    const { store } = stubBrowser()
    const now = Date.UTC(2026, 9, 2, 20, 0, 0)
    expect(readChatSeenAt(now)).toBe(now)
    expect(store.get(CHAT_SEEN_KEY)).toBe(String(now))
  })

  it('kayıtlı işareti korur', () => {
    const { store } = stubBrowser()
    store.set(CHAT_SEEN_KEY, '1700000000000')
    expect(readChatSeenAt()).toBe(1700000000000)
  })

  it('markChatSeen işareti yazar ve aynı sekmedeki bileşenlere haber verir', () => {
    const { store, listeners } = stubBrowser()
    const heard: string[] = []
    window.addEventListener(CHAT_SEEN_EVENT, () => heard.push('okundu'))

    const stamp = markChatSeen(1700000000123)

    expect(stamp).toBe(1700000000123)
    expect(store.get(CHAT_SEEN_KEY)).toBe('1700000000123')
    expect(listeners.get(CHAT_SEEN_EVENT)?.size).toBe(1)
    expect(heard).toEqual(['okundu'])
  })
})

describe('okunmamış mesajlar', () => {
  const me = 7
  const seenAt = Date.UTC(2026, 9, 2, 20, 0, 0)
  const list = [
    { id: 1, user_id: 9, created_at: '2026-10-02T19:59:00' },   // okundu (önce)
    { id: 2, user_id: 9, created_at: '2026-10-02T20:05:00' },   // YENİ (naive UTC)
    { id: 3, user_id: me, created_at: '2026-10-02T20:06:00' },  // kendi mesajım
    { id: 4, user_id: 9, created_at: '2026-10-02T20:05:00Z' },  // YENİ (Z ekli)
  ]

  it('yalnızca başkasının, işaretten SONRA gelen mesajlarını sayar', () => {
    expect(freshMessages(list, me, seenAt).map((m) => m.id)).toEqual([2, 4])
    expect(freshIds(list, me, seenAt)).toEqual([2, 4])
  })

  it('aynı mesaj tekrar geldiğinde sayıyı şişirmez (kimlik tekilleştirme)', () => {
    const repeated = [...list, ...list]
    expect(freshIds(repeated, me, seenAt)).toEqual([2, 4])
  })

  it('hepsi okunmuşsa boş döner (rozet 0 olur)', () => {
    const old = list.filter((m) => m.created_at < '2026-10-02T20:00:00')
    expect(freshIds(old, me, seenAt)).toEqual([])
  })
})
/**
 * SAYFA A\u00c7ILI\u015eI TABANI \u2014 "siteye girince eski mesaj yeni gibi bildiriliyor"
 *
 * Regresyon testi. \u015eikayet: kullan\u0131c\u0131 d\u00fcn sohbeti okumu\u015f, bug\u00fcn siteye girmi\u015f;
 * kal\u0131c\u0131 chat_seen_at i\u015fareti d\u00fcn\u00fcn kald\u0131\u0131 i\u00e7in aradaki t\u00fcm mesajlar
 * "yeni" say\u0131l\u0131yor ve bildirim zili yan\u0131p s\u00f6n\u00fcyordu. D\u00fczeltme: a\u00e7\u0131l\u0131\u015fta
 * o an var olan mesajlar okunmu\u015f say\u0131l\u0131r (aselineChatSeen).
 */
describe('sayfa a\u00e7\u0131l\u0131\u015f\u0131 taban\u0131', () => {
  it('latestStamp listedeki en yeni mesaj\u0131 bulur', () => {
    const list = [
      { created_at: '2026-10-02T19:00:00' },
      { created_at: '2026-10-02T20:30:00' },
      { created_at: '2026-10-02T20:05:00' },
    ]
    expect(latestStamp(list)).toBe(Date.UTC(2026, 9, 2, 20, 30, 0))
  })

  it('bo\u015f listede 0 d\u00f6ner (\u00e7\u00f6k\u00fcm yoksa hata vermez)', () => {
    expect(latestStamp([])).toBe(0)
  })

  it('a\u00e7\u0131l\u0131\u015ftaki t\u00fcm mesajlar okunmu\u015f say\u0131l\u0131r', () => {
    const { store } = stubBrowser()
    const list = [
      { id: 1, user_id: 9, created_at: '2026-10-02T19:00:00' },
      { id: 2, user_id: 9, created_at: '2026-10-02T20:00:00' },
    ]
    const simdi = Date.UTC(2026, 9, 2, 21, 0, 0)

    baselineChatSeen(list, 7, simdi)

    const isaret = Number(store.get('chat_seen_at:7'))
    // D\u00fcn\u00fcn kal\u0131m\u015f eski bir i\u015faret olsa bile hi\u00e7bir mesaj yeni say\u0131lmamal\u0131.
    expect(freshMessages(list, 7, isaret), 'eski mesaj yeni say\u0131ld\u0131').toEqual([])
  })

  it('d\u0131nden kal\u0131m\u015f i\u015faret \u00e7\u00f6z\u00fcm\u00fc girmeyi engeller', () => {
    const { store } = stubBrowser()
    // Kullan\u0131c\u0131 d\u00fcn g\u00f6rm\u00fc\u015f, i\u015faret d\u00fcn\u00fcn.
    store.set('chat_seen_at:7', String(Date.UTC(2026, 9, 1, 10, 0, 0)))
    const list = [{ id: 5, user_id: 9, created_at: '2026-10-02T12:00:00' }]
    const simdi = Date.UTC(2026, 9, 2, 12, 0, 1)

    baselineChatSeen(list, 7, simdi)

    expect(freshMessages(list, 7, Number(store.get('chat_seen_at:7')))).toEqual([])
  })

  it('tabandan SONRA gelen mesaj h\u00e2l\u00e2 say\u0131l\u0131r', () => {
    const { store } = stubBrowser()
    const eskiler = [{ id: 1, user_id: 9, created_at: '2026-10-02T20:00:00' }]
    const simdi = Date.UTC(2026, 9, 2, 20, 1, 0)

    baselineChatSeen(eskiler, 7, simdi)
    const isaret = Number(store.get('chat_seen_at:7'))

    // Taban\u0131n ar\u0131s\u0131nda gelen yeni mesaj SAYILMALI.
    const yeni = [...eskiler, { id: 2, user_id: 9, created_at: '2026-10-02T20:02:00' }]
    expect(freshMessages(yeni, 7, isaret).map((m) => m.id)).toEqual([2])
  })

  it('sunucu saati taray\u0131c\u0131dan ilerideyse yeni mesaj kaybolmaz', () => {
    // Saat fark\u0131 tuza\u0131\u011f\u0131: taray\u0131c\u0131 saati gerideyse Date.now() taban
    // olu\u015fturmak yeni mesaj\u0131 "ge\u00e7mi\u015f" yapard\u0131. Taban max(enYeni, \u015fimdi).
    const { store } = stubBrowser()
    const list = [{ id: 1, user_id: 9, created_at: '2026-10-02T20:00:00' }]
    const tarayiciSaati = Date.UTC(2026, 9, 2, 19, 0, 0) // sunucudan 1 saat geri

    baselineChatSeen(list, 7, tarayiciSaati)

    expect(Number(store.get('chat_seen_at:7'))).toBeGreaterThanOrEqual(
      Date.UTC(2026, 9, 2, 20, 0, 0),
    )
  })

  it('kendi mesaj\u0131m her zaman okunmu\u015f say\u0131l\u0131r', () => {
    const { store } = stubBrowser()
    const list = [{ id: 1, user_id: 7, created_at: '2026-10-02T20:00:00' }]
    const simdi = Date.UTC(2026, 9, 2, 20, 0, 1)

    baselineChatSeen(list, 7, simdi)

    expect(freshMessages(list, 7, Number(store.get('chat_seen_at:7')))).toEqual([])
  })
})