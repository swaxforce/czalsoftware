'use client'

/**
 * React Bits — MagicBento (bento grid).
 *
 * Not: Orijinal sürüm `gsap` kullanır. Projede gsap yok ve bu kartlarda
 * animasyon zaten CSS ile verildiği için yalnızca "tıklama halkası" ve
 * "kenar ışığı" JS ile kurgulanmıştır; dış bağımlılık eklenmedi.
 */

import { useCallback, useRef } from 'react'
import './MagicBento.css'

type BentoCardProps = {
  children: React.ReactNode
  className?: string
  glowColor?: string
  clickEffect?: boolean
}

function BentoCard({ children, className = '', glowColor, clickEffect = true }: BentoCardProps) {
  const ref = useRef<HTMLDivElement>(null)

  // Kenar ışığı: imleç kartın kenarına yaklaştıkça o yönde parlar.
  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    el.style.setProperty('--glow-x', `${((e.clientX - rect.left) / rect.width) * 100}%`)
    el.style.setProperty('--glow-y', `${((e.clientY - rect.top) / rect.height) * 100}%`)
  }, [])

  // Tıklama halkası: basılan yerden yayılan yumuşak daire.
  const onClick = useCallback((e: React.MouseEvent) => {
    const el = ref.current
    if (!el || !clickEffect) return
    const rect = el.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const far = Math.max(
      Math.hypot(x, y), Math.hypot(x - rect.width, y),
      Math.hypot(x, y - rect.height), Math.hypot(x - rect.width, y - rect.height),
    )
    const ring = document.createElement('span')
    ring.className = 'bento-ring'
    ring.style.left = `${x - far}px`
    ring.style.top = `${y - far}px`
    ring.style.width = `${far * 2}px`
    ring.style.height = `${far * 2}px`
    if (glowColor) ring.style.background = `radial-gradient(circle, ${glowColor}55 0%, ${glowColor}22 32%, transparent 70%)`
    el.appendChild(ring)
    ring.addEventListener('animationend', () => ring.remove(), { once: true })
  }, [clickEffect, glowColor])

  return (
    <div
      ref={ref}
      className={`bento-card${className ? ` ${className}` : ''}`}
      style={glowColor ? ({ '--glow-color': glowColor } as React.CSSProperties) : undefined}
      onPointerMove={onPointerMove}
      onClick={onClick}
    >
      {/* İmleci takip eden aydınlatma lekesi (metnin altında kalır). */}
      <span className="bento-card__spot" aria-hidden="true" />
      {children}
    </div>
  )
}

/** Ağır bant işi (harita, görev tahtası) iki kolon kaplar; panel özeti gibi yüzeyler tek kolon. */
export function Bento({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`bento-grid ${className}`.trim()}>{children}</div>
}

export { BentoCard }
