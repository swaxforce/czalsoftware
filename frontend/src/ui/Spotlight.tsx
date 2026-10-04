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
 * Aydınlanacak yüzeyler. Tek kaynak burasıdır: CSS'te sınıf listesi TEKRAR
 * edilmez. `initPointerSpotlight()` bulduğu yüzeye `.spot-surface` (yapısal,
 * bir kez eklenir) ve `.is-spotlit` (anlık) sınıflarını yazar; lekeyi üreten
 * tek CSS kuralı `.spot-surface::after` üzerinden çalışır.
 *
 * Bu sayede yeni bir kart eklemek için YALNIZCA buraya sınıf eklemek yeterli.
 * Daha önce liste JS ile CSS arasında bölünmüştü; JS'e `.panel` eklenmiş ama
 * CSS'te karşılığı olmadığı için panolar hiç aydınlanmıyordu.
 *
 * KURAL: Bir sınıf buraya eklenmeden önce o sınıfın kendi `::before`/`::after`
 * efektleri olmamalı. Çakışan sınıflar bilinçli olarak dışarıda bırakıldı:
 *  · `.bento-card`        → kendi `.bento-card__spot` + kenar ışığı var
 *  · `.border-glow-card`  → kendi conic kenar ışığı var
 *  · `.pc-card-wrapper`   → ProfileCard'ın kendi parallax/holo katmanları var
 */
export const SPOTLIGHT_TARGET_CLASSES = [
  // Ana pano ve hızlı işlemler
  '.stat-card',
  '.quick-card',
  '.panel',
  '.team-card',
  // Kulüp alanları
  '.code-card',
  '.feature-card',
  '.public-card',
  '.hello-strip',
  '.club-hero',
  '.club-counts',
  '.stats-board',
  '.bars',
  '.bar-row',
  '.mini-list article',
  '.admin-list article',
  '.plan-card',
  '.plan-card-mini',
  '.note-card',
  '.task-card',
  '.request-card',
  '.announcement',
  '.timeline-card',
  '.space-card',
  '.project-card',
  // Envanter / zimmet
  '.loan-card',
  '.shelf-line',
  '.shelf-slot',
  '.notice-row',
  // Yönetim ve ayarlar
  '.settings-card',
  '.approval-card',
  '.identity-card',
  // Kabuk ve vitrin
  '.user-chip',
  '.login-panel',
  '.skeleton-card',
  '.contact-section',
] as const

/** `closest()` için tek seçici dizesi. */
const SPOTLIGHT_TARGETS = SPOTLIGHT_TARGET_CLASSES.join(', ')

/**
 * Yapısal sınıf: bir kez eklendiğinde kartın `position`/`isolation` düzeni
 * hazırlanır ve leke elemanı kalıcı olur. Böylece `.is-spotlit` her girip
 * çıktığında opaklık geçişi GERÇEKTEN animasyon olur (yoksa leke her seferinde
 * sıfırdan oluşur ve geçiş oynamaz).
 */
export const SPOT_SURFACE_CLASS = 'spot-surface'

/** Anlık sınıf: imleç bu yüzeyin üzerindeyken bulunur. */
export const SPOT_LIT_CLASS = 'is-spotlit'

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

  // Dokunmatik cihazda "imlecin olduğu yer" kavramı yok. Sürükleme sırasında
  // leke yanlış yerde belirip ekranı kaydırmayı yorumlayabilirdi.
  if (!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return () => {}

  let active: HTMLElement | null = null

  /** Yüzeyden leke sınıflarını ve konum değişkenlerini temizler. */
  const clear = (el: HTMLElement | null) => {
    if (!el) return
    el.classList.remove(SPOT_LIT_CLASS)
    el.style.removeProperty('--spot-x')
    el.style.removeProperty('--spot-y')
  }

  const onMove = (event: PointerEvent) => {
    // `closest` yalnızca Element üzerinde var; hedef metin düğümü olabilir.
    const node = event.target instanceof Element ? event.target : null
    const el = node?.closest<HTMLElement>(SPOTLIGHT_TARGETS) ?? null

    // Yüzey değiştiyse hepsinden tek seferde temizle.
    if (active && active !== el) clear(active)
    active = el
    if (!active) return

    // Yapısal sınıf bir kez yazılır; her karede eklemek gereksiz iş.
    if (!active.classList.contains(SPOT_SURFACE_CLASS)) {
      active.classList.add(SPOT_SURFACE_CLASS)
    }
    active.classList.add(SPOT_LIT_CLASS)

    const rect = active.getBoundingClientRect()
    active.style.setProperty('--spot-x', `${event.clientX - rect.left}px`)
    active.style.setProperty('--spot-y', `${event.clientY - rect.top}px`)
  }

  // Pencereyi terk edince (imleç dışarı çıktı, sekme değişti) leke kartın
  // üstünde asılı kalmasın.
  const onLeave = () => {
    clear(active)
    active = null
  }

  window.addEventListener('pointermove', onMove, { passive: true })
  document.addEventListener('pointerleave', onLeave)
  return () => {
    window.removeEventListener('pointermove', onMove)
    document.removeEventListener('pointerleave', onLeave)
    clear(active)
    active = null
  }
}