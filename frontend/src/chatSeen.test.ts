import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CHAT_SEEN_EVENT, CHAT_SEEN_KEY, freshIds, freshMessages,
  markChatSeen, parseStamp, readChatSeenAt,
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