import { useEffect, useRef } from 'react'
import { Icon, type IconName } from './ui/Icon'
import './MobileTabs.css'

/**
 * Mobil sayfa geçiş şeridi.
 *
 * Masaüstünde sol menü var; telefonda o menü gizli olduğu için kullanıcı
 * "şu an neredeyim, nereye gidebilirim" sorusunu ekranda cevaplayan bir
 * şeride ihtiyaç duyuyordu. Yatay kaydırmalı sekmeler + kayan gösterge
 * (pill) ile "eski arayüzden farklı" ama sade bir his verir.
 *
 * Erişilebilirlik: sekmeler `role="tab"` ve `aria-selected` taşır; ok tuşları
 * ile gezinilebilir (WCAG 2.1 sekme kalıbı).
 */

export type MobileTabItem = {
  id: string
  label: string
  /** Sekme rozetinde gösterilecek ikon (Hugeicons adı). */
  iconName?: IconName
  /** Sekme rozetinde gösterilecek ikon (emoji veya kısa metin). */
  icon?: string
  /** Sağ üstte uyarı rozeti (ör. bekleyen onay). */
  badge?: number
}

export default function MobileTabs({
  items,
  active,
  onChange,
}: {
  items: MobileTabItem[]
  active: string
  onChange: (id: string) => void
}) {
  const listRef = useRef<HTMLDivElement>(null)

  // Aktif sekme görünür alana kaydırılır: 8 sekmeli bir grupta son sekme
  // açıldığında ekranın dışında kalmasın.
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const el = list.querySelector<HTMLElement>(`[data-tab-id="${CSS.escape(active)}"]`)
    if (!el) return
    const target = el.offsetLeft - list.clientWidth / 2 + el.clientWidth / 2
    list.scrollTo({ left: Math.max(0, target), behavior: 'smooth' })
  }, [active])

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!delta) return
    e.preventDefault()
    const index = items.findIndex((i) => i.id === active)
    const next = items[(index + delta + items.length) % items.length]
    if (next) onChange(next.id)
  }

  return (
    <div className="mtabs-outer">
      <div
        ref={listRef}
        className="mtabs"
        role="tablist"
        aria-label="Sayfalar"
        onKeyDown={onKeyDown}
      >
        {items.map((item) => {
          const selected = item.id === active
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              data-tab-id={item.id}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className={`mtab${selected ? ' is-active' : ''}`}
              onClick={() => onChange(item.id)}
            >
              {item.iconName ? (
                <span className="mtab-icon" aria-hidden="true"><Icon name={item.iconName} size={18} /></span>
              ) : item.icon ? (
                <span className="mtab-icon" aria-hidden="true">{item.icon}</span>
              ) : null}
              <span className="mtab-label">{item.label}</span>
              {item.badge ? (
                <em className="mtab-badge">{item.badge > 9 ? '9+' : item.badge}</em>
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}