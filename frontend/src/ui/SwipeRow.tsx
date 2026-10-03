'use client'

/**
 * React Bits — SwipeRow.
 *
 * Mobilde sola kaydırınca eylem çubuğu açılır; ilk eylem tam kaydırmada
 * uygulanır. Backend'de arşivleme ucu yok, bu yüzden `onCommit` çağıran
 * yer `setNotice` ile kullanıcı bilgilendirilir; sunucu değişmez.
 */

import { useEffect, useRef, useState } from 'react'
import './SwipeRow.css'

export type SwipeAction = {
  id: string
  label: string
  icon?: React.ReactNode
  /** Kapalı görünümde gösterilir. */
  dismiss?: boolean
}

type SwipeRowProps = {
  children: React.ReactNode
  actions: SwipeAction[]
  onAction?: (action: SwipeAction) => void
  /** Etiket: ekran okuyucu için satırın ne olduğu. */
  label?: string
  disabled?: boolean
}

const COMMIT_AT = 0.55

export default function SwipeRow({ children, actions, onAction, label = 'Satır', disabled = false }: SwipeRowProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; start: number; base: number; moved: boolean } | null>(null)
  const [open, setOpen] = useState(false)
  const [x, setX] = useState(0)

  // Pencere genişliği: eylem çubuğu genişliğini ve commit eşiğini belirler.
  const width = rootRef.current?.offsetWidth ?? 360
  const drawer = actions.length * 76

  useEffect(() => {
    const el = rootRef.current
    if (!el) return undefined
    const ro = new ResizeObserver(() => setOpen(false))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const reset = () => {
    drag.current = null
    setX(0)
    setOpen(false)
  }

  const run = (action: SwipeAction) => {
    onAction?.(action)
    reset()
  }

  // Sadece fare/pen ile sürükleme: dokunmatikte native kaydırma çakışmasın.
  const onPointerDown = (e: React.PointerEvent) => {
    if (disabled || e.pointerType === 'touch' || e.button !== 0) return
    drag.current = { id: e.pointerId, start: e.clientX, base: open ? -drawer : 0, moved: false }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = Math.min(0, e.clientX - d.start + d.base)
    d.moved = true
    setX(dx)
    setOpen(dx < -12)
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = Math.min(0, e.clientX - d.start + d.base)
    drag.current = null
    if (dx <= -width * COMMIT_AT && actions[0]) {
      run(actions[0])
      return
    }
    if (d.moved) {
      const snap = dx < -drawer / 2
      setX(snap ? -drawer : 0)
      setOpen(snap)
      return
    }
    // Tıklama: açıkken kapat, kapalıyken çubuğu göster.
    if (open) {
      reset()
    } else {
      setX(-drawer)
      setOpen(true)
    }
  }

  return (
    <div
      ref={rootRef}
      className={`swipe-row${open ? ' is-open' : ''}${disabled ? ' is-disabled' : ''}`}
      role="group"
      aria-label={label}
      style={{ '--swipe-drawer': `${drawer}px`, '--swipe-x': `${x}px` } as React.CSSProperties}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={reset}
    >
      {/* Eylem çubuğu: kaydırılan satırın arkasından çıkar. */}
      <div className="swipe-row__actions" aria-hidden={!open}>
        {actions.map((a, i) => (
          <button
            key={a.id}
            type="button"
            className={`swipe-row__action${i === 0 ? ' is-primary' : ''}`}
            style={i === 0 ? { right: (actions.length - 1 - i) * 76 } : { right: (actions.length - 1 - i) * 76 }}
            onClick={() => run(a)}
            tabIndex={open ? 0 : -1}
          >
            <span aria-hidden="true">{a.icon ?? (i === 0 ? '🗄️' : '✕')}</span>
            <small>{a.label}</small>
          </button>
        ))}
      </div>
      <div className="swipe-row__surface">{children}</div>
    </div>
  )
}
