import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from '../ui/Icon'

export type MenuSatiri = {
  label: string
  icon?: IconName
  /** Kırmızı yazılır (silme gibi). */
  danger?: boolean
  hidden?: boolean
  onClick: () => void
}

const GENISLIK = 200

const satirlar = () => Array.from(document.querySelectorAll<HTMLElement>('.more-pop [role="menuitem"]'))

/**
 * "⋯" menüsü: bir satırdaki seyrek işlemleri tek düğmede toplar.
 * Menü `body`ye çizilir (portal), böylece kaydırılan tabloların içinde
 * kesilmez. Ok tuşları, Home/End ve Esc ile de kullanılır.
 */
export function DahaMenusu({ items, label = 'Diğer işlemler', children, className = '' }: {
  items: MenuSatiri[]
  label?: string
  /** Verilirse üç nokta yerine bu yazı görünür. */
  children?: ReactNode
  className?: string
}) {
  const [yer, setYer] = useState<{ top: number; left: number } | null>(null)
  const dugme = useRef<HTMLButtonElement | null>(null)
  const gorunen = items.filter((i) => !i.hidden)

  useEffect(() => {
    if (!yer) return
    satirlar()[0]?.focus()
    const kapat = () => setYer(null)
    const odagaDon = () => { kapat(); dugme.current?.focus() }
    const icinde = (hedef: EventTarget | null) => Boolean((hedef as Element | null)?.closest?.('.more-pop'))
    let genislik = window.innerWidth

    const onScroll = (e: Event) => { if (!icinde(e.target)) kapat() }
    // Telefonda klavye açılınca yükseklik değişir; yalnız genişlik değişimi kapatır.
    const onResize = () => {
      if (window.innerWidth !== genislik) kapat()
      genislik = window.innerWidth
    }
    const onDown = (e: PointerEvent) => {
      if (!icinde(e.target) && !dugme.current?.contains(e.target as Node)) kapat()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Tab') { odagaDon(); return }
      const list = satirlar()
      const i = list.indexOf(document.activeElement as HTMLElement)
      const hedef = e.key === 'ArrowDown' ? i + 1
        : e.key === 'ArrowUp' ? (i < 0 ? list.length - 1 : i - 1)
        : e.key === 'Home' ? 0
        : e.key === 'End' ? list.length - 1
        : null
      if (hedef === null) return
      e.preventDefault()
      list[(hedef + list.length) % list.length]?.focus()
    }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onResize)
    }
  }, [yer])

  if (gorunen.length === 0) return null

  /** Düğmenin altına açılır; altta yer yoksa üstüne çıkar. */
  function ac() {
    if (yer) { setYer(null); return }
    const r = dugme.current?.getBoundingClientRect()
    if (!r) return
    const alt = r.bottom + 6
    const boy = Math.min(gorunen.length * 44 + 12, window.innerHeight - 16)
    setYer({
      top: alt + boy > window.innerHeight - 8 ? Math.max(8, r.top - boy - 6) : alt,
      left: Math.max(8, Math.min(window.innerWidth - GENISLIK - 8, r.right - GENISLIK)),
    })
  }

  return (
    <>
      <button
        ref={dugme}
        type="button"
        className={`more-btn${children ? ' more-btn--text' : ''} ${className}`}
        aria-haspopup="menu"
        aria-expanded={Boolean(yer)}
        aria-label={children ? undefined : label}
        title={label}
        onClick={ac}
      >
        {children ?? <Icon name="more" size={16} />}
      </button>
      {yer && createPortal(
        <div className="more-pop" role="menu" aria-label={label} style={yer}>
          {gorunen.map((i) => (
            <button
              key={i.label}
              type="button"
              role="menuitem"
              className={i.danger ? 'danger' : ''}
              onClick={() => { setYer(null); dugme.current?.focus(); i.onClick() }}
            >
              {i.icon && <Icon name={i.icon} size={15} />}
              {i.label}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  )
}
