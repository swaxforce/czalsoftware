import { useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { temaGecisi } from './gecis'
import type { Tema } from '../tema'

/** Pilin sökülü ve takılı yeri arasındaki yol (SVG birimi). */
export const PIL_YOLU = 16
const SVG_ENI = 100

/** Bırakılan yere göre pil takılı mı? 0 takılı, PIL_YOLU sökülü yerdir. */
export const pilTakiliMi = (konum: number) => konum < PIL_YOLU / 2

/**
 * Tema düğmesi: pil LED devresine takılınca site aydınlanır, sökülünce kararır.
 * Dokunmak, tıklamak, sürüklemek ve klavye aynı işi yapar.
 */
export function PilDugmesi({ tema, onToggle }: { tema: Tema; onToggle: () => void }) {
  const acik = tema === 'light'
  const svg = useRef<SVGSVGElement>(null)
  const led = useRef<SVGGElement>(null)
  const tutus = useRef<{ x: number; oran: number; suruklendi: boolean } | null>(null)
  const tiklamaYok = useRef(false)
  const [konum, setKonum] = useState<number | null>(null)
  const yer = konum ?? (acik ? 0 : PIL_YOLU)
  const bagli = konum === null ? acik : konum < 1

  const degistir = () => temaGecisi(led.current, acik, onToggle)
  const konumBul = (e: PointerEvent) => {
    const t = tutus.current!
    return Math.min(PIL_YOLU, Math.max(0, (acik ? 0 : PIL_YOLU) + (e.clientX - t.x) * t.oran))
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={acik}
      aria-label="Açık tema"
      title={acik ? 'Pili sök: koyu tema' : 'Pili tak: açık tema'}
      className={`vt-pil${bagli ? ' is-bagli' : ''}${konum === null ? '' : ' is-tutulan'}`}
      onPointerDown={(e) => {
        tiklamaYok.current = false
        if (e.button !== 0) return
        const en = svg.current?.getBoundingClientRect().width || SVG_ENI
        tutus.current = { x: e.clientX, oran: SVG_ENI / en, suruklendi: false }
        e.currentTarget.setPointerCapture?.(e.pointerId)
      }}
      onPointerMove={(e) => {
        const t = tutus.current
        if (!t) return
        if (Math.abs(e.clientX - t.x) > 4) t.suruklendi = true
        if (t.suruklendi) setKonum(konumBul(e))
      }}
      onPointerUp={(e) => {
        const t = tutus.current
        if (t?.suruklendi) {
          // Tarayıcı sürüklemeden sonra da "click" gönderir; iki kez değişmesin.
          tiklamaYok.current = true
          if (pilTakiliMi(konumBul(e)) !== acik) degistir()
        }
        tutus.current = null
        setKonum(null)
      }}
      onPointerCancel={() => {
        tutus.current = null
        setKonum(null)
      }}
      onClick={(e) => {
        // Klavyeden gelen tıklamada detail 0'dır, o hiç atlanmaz.
        if (tiklamaYok.current && e.detail !== 0) {
          tiklamaYok.current = false
          return
        }
        degistir()
      }}
    >
      <svg ref={svg} viewBox={`0 0 ${SVG_ENI} 40`} aria-hidden="true" focusable="false">
        <path className="vt-pil__tel" d="M26 14h20M26 26h20" />
        <g ref={led}>
          <path className="vt-pil__isin" d="M5 11 1.5 8M15 5V1M25 11l3.5-3" />
          <path className="vt-pil__led" d="M7 28V18a8 8 0 0 1 16 0v10z" />
          <path className="vt-pil__taban" d="M5 28h20v4H5z" />
          <path className="vt-pil__tel" d="M23 14h4M25 30h1v-4" />
        </g>
        <g className="vt-pil__pil" style={{ transform: `translateX(${yer}px)` }}>
          <path className="vt-pil__uc" d="M46 11h6v6h-6zM46 23h6v6h-6z" />
          <rect className="vt-pil__govde" x="51" y="6" width="31" height="28" rx="4" />
          <path className="vt-pil__bant" d="M73 6h5a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4h-5z" />
          <path className="vt-pil__isaret" d="M57 14h7M60.5 10.5v7M57 26h7" />
        </g>
      </svg>
    </button>
  )
}
