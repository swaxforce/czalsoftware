import { useCallback, useRef } from 'react'
import './Spotlight.css'

/**
 * React Bits — Spotlight (imleç takipli aydınlatma).
 *
 * Kaynak: https://reactbits.dev/components/spotlight-card
 *
 * Kartın üzerine gelince imlecin olduğu bölge yumuşak bir ışıkla aydınlanır
 * ve kart hafifçe büyür. Efekt iki katmandan oluşur:
 *   1. `--spot-x/--spot-y` ile konumlanan geniş radyal "ışık lekesi"
 *   2. kenarlarda beliren ince ışık çerçevesi
 *
 * Not: WebGL/three kullanan orijinal sürümün yerine CSS değişkenleri
 * kullanıldı; projede harici 3D bağımlılığı yok ve bu kartlarda performans
 * önceliği. `prefers-reduced-motion` altında animasyonlar durur.
 */

export type SpotlightProps = {
  children: React.ReactNode
  className?: string
  /** Işık lekesinin rengi. */
  color?: string
  /** Leşenin yarıçapı (px). */
  size?: number
  /** Leşenin yoğunluğu (0-1). */
  intensity?: number
  /** Kenar ışığını kapat (yalın görünüm isteniyorsa). */
  borderGlow?: boolean
}

export function Spotlight({
  children,
  className = '',
  color = 'rgba(91, 91, 246, .26)',
  size = 260,
  intensity = 1,
  borderGlow = true,
}: SpotlightProps) {
  const ref = useRef<HTMLDivElement>(null)

  // İmlecin kart içindeki yüzde konumu CSS değişkenine yazılır.
  // Yazma işi her karede değil, yalnızca hareket ederken yapılır.
  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    el.style.setProperty('--spot-x', `${e.clientX - rect.left}px`)
    el.style.setProperty('--spot-y', `${e.clientY - rect.top}px`)
  }, [])

  return (
    <div
      ref={ref}
      className={`spotlight ${className}`.trim()}
      onPointerMove={onPointerMove}
      style={
        {
          '--spot-color': color,
          '--spot-size': `${size}px`,
          '--spot-intensity': intensity,
        } as React.CSSProperties
      }
    >
      {/* Işık lekesi: yalnızca imleç üzerindeyken görünür. */}
      <span className="spotlight__light" aria-hidden="true" />
      {borderGlow ? <span className="spotlight__rim" aria-hidden="true" /> : null}
      <div className="spotlight__body">{children}</div>
    </div>
  )
}

export default Spotlight

/* -------------------------------------------------------------------------- */
/* Uygulama geneli imleç aydınlatması                                        */
/* -------------------------------------------------------------------------- */

/**
 * Aydınlanacak yüzeyler. JSX'i değiştirmeden, tek bir dinleyiciyle hepsini
 * kapsar: yeni bir kart eklendiğinde buraya sınıf eklemek yeterli.
 */
export const SPOTLIGHT_TARGET_CLASSES = [
  '.stat-card',
  '.quick-card',
  '.team-card',
  '.bento-card',
  '.request-card',
  '.plan-card',
  '.note-card',
  '.task-card',
  '.announcement',
  // Yeni yüzeyler: hepsi aynı imleç lekesini alsın.
  '.code-card',
  '.feature-card',
  '.public-card',
  '.plan-card-mini',
  '.panel',
  '.room-card',
  '.shelf-card',
  '.item-card',
  '.contact-section',
] as const

/** `closest()` için tek seçici dizesi. */
const SPOTLIGHT_TARGETS = SPOTLIGHT_TARGET_CLASSES.join(', ')

/**
 * Belge genelinde tek bir `pointermove` dinleyicisi kurar.
 *
 * Neden bileşen sarmalamak yerine bu yol? Kartlar zaten `<article>`,
 * `<button>` ve `<div>` karışımı; her birini `Spotlight` ile sarmak hem
 * JSX'i şişirir hem de grid/düzen kurallarını bozabilirdi. Burada imlecin
 * altındaki en yakın yüzey bulunur ve konum ona yazılır.
 *
 * Yazma işlemi olay başına tek bir `setProperty` çağrısıdır; her karede
 * React render'ı tetiklenmez.
 *
 * @returns Temizleme fonksiyonu (test/StrictMode için).
 */
export function initPointerSpotlight(): () => void {
  if (typeof window === 'undefined') return () => {}

  let active: HTMLElement | null = null

  const onMove = (event: PointerEvent) => {
    // `closest` yalnızca Element üzerinde var; hedef metin düğümü olabilir.
    const node = event.target instanceof Element ? event.target : null
    const el = node?.closest<HTMLElement>(SPOTLIGHT_TARGETS) ?? null

    // Yüzey değiştiyse yenisini bulduk; hepsinden tek seferde temizle.
    if (active && active !== el) {
      active.style.removeProperty('--spot-x')
      active.style.removeProperty('--spot-y')
    }
    active = el
    if (!active) return

    const rect = active.getBoundingClientRect()
    active.style.setProperty('--spot-x', `${event.clientX - rect.left}px`)
    active.style.setProperty('--spot-y', `${event.clientY - rect.top}px`)
  }

  window.addEventListener('pointermove', onMove, { passive: true })
  return () => {
    window.removeEventListener('pointermove', onMove)
    if (active) {
      active.style.removeProperty('--spot-x')
      active.style.removeProperty('--spot-y')
    }
    active = null
  }
}