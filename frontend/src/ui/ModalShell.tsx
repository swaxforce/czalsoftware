import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Icon } from './Icon'

/**
 * Ortak modal kabuğu.
 *
 * Eskiden zimmet / QR / ürün düzenleme pencereleri çıplak <div> idi:
 * Escape ile kapanmıyor, ekran okuyucuya "diyalog" olduğu bildirilmiyor,
 * odak pencereye taşınmıyor ve kapanınca geri dönmüyordu; kapatma düğmesi
 * de yalnızca "×" metnini okutuyordu. Bu kabuk bu dört eksiği tek yerde
 * kapatır; içerik ve davranış (form gönderimi vb.) değişmez.
 */
export function ModalShell({ title, onClose, children, className = '', closeOnBackdrop = false }: {
  title: string
  onClose: () => void
  children: ReactNode
  className?: string
  /** Arka plana tıklayınca kapansın mı? Form içeren pencerelerde kapalı
   *  (yanlışlıkla tıklama yazılanları silmesin). */
  closeOnBackdrop?: boolean
}) {
  const titleId = useId()
  const boxRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const box = boxRef.current
    // İlk form alanına, yoksa pencerenin kendisine odaklan.
    const first = box?.querySelector<HTMLElement>('input, select, textarea, button:not(.modal-close)')
    ;(first ?? box)?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); return }
      if (e.key !== 'Tab' || !box) return
      // Basit odak tuzağı: Tab pencerenin dışına kaçmaz.
      const nodes = Array.from(box.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ))
      if (nodes.length === 0) return
      const firstNode = nodes[0]
      const lastNode = nodes[nodes.length - 1]
      if (e.shiftKey && document.activeElement === firstNode) { e.preventDefault(); lastNode.focus() }
      else if (!e.shiftKey && document.activeElement === lastNode) { e.preventDefault(); firstNode.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      previous?.focus?.()
    }
  }, [])

  return (
    <div className="modal-backdrop" onClick={closeOnBackdrop ? onClose : undefined}>
      <div
        ref={boxRef}
        className={`modal ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="modal-close" onClick={onClose} aria-label="Pencereyi kapat">
          <Icon name="close" size={16} />
        </button>
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </div>
  )
}
