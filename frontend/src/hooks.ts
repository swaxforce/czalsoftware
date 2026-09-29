import { useEffect, useRef, useState } from 'react'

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
