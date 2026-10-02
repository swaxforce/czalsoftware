import { useCallback, useEffect, useRef, useState } from 'react'
import type { TouchEvent } from 'react'

/**
 * Aşağı kaydırdıkça kutu kutu beliren animasyon.
 *
 * IntersectionObserver ile çalışır (scroll dinleyicisi yok → performans).
 * `enabled=false` ise (Ayarlar > Animasyonlar kapalı) anında görünür.
 */
export function useReveal<T extends HTMLElement = HTMLDivElement>(enabled = true) {
  const ref = useRef<T | null>(null)
  const [shown, setShown] = useState(!enabled)

  useEffect(() => {
    if (!enabled) {
      setShown(true)
      return
    }
    const node = ref.current
    if (!node) return
    if (typeof IntersectionObserver === 'undefined') {
      setShown(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setShown(true)
            observer.disconnect()
          }
        })
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [enabled])

  return { ref, className: shown ? 'reveal show' : 'reveal' }
}

/** Belirli aralıklarla geri çağırma (sohbet, sayaç, canlı sayaç). */
export function usePolling(fn: () => void | Promise<void>, ms: number, active = true) {
  const saved = useRef(fn)
  saved.current = fn
  useEffect(() => {
    if (!active || ms <= 0) return
    const id = window.setInterval(() => { void saved.current() }, ms)
    return () => window.clearInterval(id)
  }, [ms, active])
}

/** Geri sayım: "3 gün 4 saat" gibi kalan süre metni. */
export function useCountdown(target?: string | number | null) {
  const [label, setLabel] = useState('')
  useEffect(() => {
    if (!target) {
      setLabel('')
      return
    }
    const end = new Date(target).getTime()
    const tick = () => {
      const diff = Math.max(0, end - Date.now())
      const days = Math.floor(diff / 86400000)
      const hours = Math.floor((diff % 86400000) / 3600000)
      const mins = Math.floor((diff % 3600000) / 60000)
      setLabel(days > 0 ? `${days} gün ${hours} sa` : hours > 0 ? `${hours} sa ${mins} dk` : `${mins} dk`)
    }
    tick()
    const id = window.setInterval(tick, 60000)
    return () => window.clearInterval(id)
  }, [target])
  return label
}


/** İnternet bağlantısı var mı? (üstte turuncu şerit için) */
export function useOnline() {
  const [online, setOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )
  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])
  return online
}

/** "2 dk önce" / "3 sa önce" biçiminde göreli zaman. */
export function useRelativeTime(stamp?: number | null, everyMs = 20000) {
  const [, force] = useState(0)
  useEffect(() => {
    if (!stamp) return
    const id = window.setInterval(() => force((n) => n + 1), everyMs)
    return () => window.clearInterval(id)
  }, [stamp, everyMs])
  if (!stamp) return '—'
  const diff = Date.now() - stamp
  if (diff < 15000) return 'az önce'
  const min = Math.floor(diff / 60000)
  if (min < 60) return `${min} dk önce`
  const hour = Math.floor(min / 60)
  if (hour < 24) return `${hour} sa önce`
  const day = Math.floor(hour / 24)
  return `${day} gün önce`
}

/**
 * Klavye kısayolları.
 * - `/` : arama kutusuna odaklanır
 * - `Ctrl/Cmd + K` : hızlı menüyü açar
 * - `R` : verileri yeniler
 * - `?` : kısayol yardımını açar
 * - `Esc` : açık pencere / menü / aramayı kapatır
 */
export function useHotkeys(handlers: {
  focusSearch?: () => void
  toggleMenu?: () => void
  refresh?: () => void
  help?: () => void
  close?: () => void
}) {
  const saved = useRef(handlers)
  saved.current = handlers
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      const typing = !!el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
      const meta = e.ctrlKey || e.metaKey

      if (meta && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        saved.current.toggleMenu?.()
        return
      }
      if (typing) {
        // Yazarken Esc ile alandan çıkılır; diğer kısayollar yazıyı bozmaz.
        if (e.key === 'Escape') (el as HTMLInputElement).blur()
        return
      }
      if (e.key === '/') {
        e.preventDefault()
        saved.current.focusSearch?.()
        return
      }
      // Shift+? her klavyede "?" üretir; "R" ile veri yenileme.
      if (e.key === '?') { saved.current.help?.(); return }
      if (e.key.toLowerCase() === 'r' && !meta && !e.altKey) { saved.current.refresh?.(); return }
      if (e.key === 'Escape') saved.current.close?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

/** Tarayıcı bildirimi izni ister (kullanıcı etkileşiminde çağrılmalı). */
export function useBrowserNotifications() {
  const [supported, setSupported] = useState(false)
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default')

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return
    setSupported(true)
    setPermission(Notification.permission)
  }, [])

  const ask = useCallback(async () => {
    if (!('Notification' in window)) return 'unsupported' as const
    const result = await Notification.requestPermission()
    setPermission(result)
    return result
  }, [])

  const notify = useCallback((title: string, body: string, tag?: string) => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return
    try {
      new Notification(title, { body, tag, icon: '/icon-192.png', badge: '/favicon.svg' })
    } catch { /* bildirim gösterilemezse sessiz geç */ }
  }, [])

  return { supported, permission, ask, notify }
}

/**
 * Dokunarak kaydırıp kapatma (mobil çekmece).
 *
 * Sağa çekince (direction: 1) veya sola çekince (direction: -1) kapanır.
 * Yalnızca hareket yatay baskınsa devreye girer; böylece içerideki dikey
 * kaydırma (mesaj listesi) bozulmaz. `style` çekme sırasında parmağı takip
 * ettirir, bırakınca CSS animasyonuna geri döner.
 */
export function useSwipeDismiss(
  onDismiss: () => void,
  options: { axis?: 'x' | 'y'; direction?: 1 | -1; threshold?: number } = {},
) {
  const { axis = 'x', direction = 1, threshold = 70 } = options
  const [offset, setOffset] = useState(0)
  const start = useRef<{ x: number; y: number } | null>(null)
  const dragging = useRef(false)
  const saved = useRef(onDismiss)
  saved.current = onDismiss

  const onTouchStart = (e: TouchEvent<HTMLElement>) => {
    const touch = e.touches[0]
    if (!touch) return
    start.current = { x: touch.clientX, y: touch.clientY }
    dragging.current = false
  }

  const onTouchMove = (e: TouchEvent<HTMLElement>) => {
    const from = start.current
    const touch = e.touches[0]
    if (!from || !touch) return
    const dx = touch.clientX - from.x
    const dy = touch.clientY - from.y
    if (!dragging.current) {
      // Yatay niyet yoksa sayfanın kendi kaydırmasına karışma.
      const along = axis === 'x' ? dx : dy
      const cross = axis === 'x' ? dy : dx
      if (Math.abs(along) < 12 || Math.abs(along) < Math.abs(cross)) return
      dragging.current = true
    }
    const value = axis === 'x' ? dx : dy
    // Yalnızca kapatma yönüne doğru çekilebilir.
    if (direction === 1 ? value > 0 : value < 0) setOffset(value)
  }

  const onTouchEnd = () => {
    if (dragging.current && Math.abs(offset) > threshold) saved.current()
    setOffset(0)
    start.current = null
    dragging.current = false
  }

  return {
    handlers: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd },
    style: offset
      ? { transform: `translate${axis.toUpperCase()}(${offset}px)`, transition: 'none' }
      : undefined,
  }
}

/** localStorage tabanlı son görülen sekme hatırlama. */
export function useLastView(view: string, views: string[]) {
  const [last, setLast] = useState<string | null>(() => localStorage.getItem('last_view'))
  useEffect(() => {
    if (views.includes(view)) {
      localStorage.setItem('last_view', view)
      setLast(view)
    }
  }, [view, views])
  return last
}

