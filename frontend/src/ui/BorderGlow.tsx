import { useCallback, useEffect, useRef } from 'react'
import './BorderGlow.css'

function parseHSL(hslStr: string) {
  const m = hslStr.match(/([\d.]+)\s*([\d.]+)%?\s*([\d.]+)%?/)
  if (!m) return { h: 40, s: 80, l: 80 }
  return { h: parseFloat(m[1]), s: parseFloat(m[2]), l: parseFloat(m[3]) }
}

function buildGlowVars(glowColor: string, intensity: number) {
  const { h, s, l } = parseHSL(glowColor)
  const base = `${h}deg ${s}% ${l}%`
  const ops = [100, 60, 50, 40, 30, 20, 10]
  const keys = ['', '-60', '-50', '-40', '-30', '-20', '-10']
  const vars: Record<string, string> = {}
  for (let i = 0; i < ops.length; i++) {
    vars[`--glow-color${keys[i]}`] = `hsl(${base} / ${Math.min(ops[i] * intensity, 100)}%)`
  }
  return vars
}

const POS = ['80% 55%', '69% 34%', '8% 6%', '41% 38%', '86% 85%', '82% 18%', '51% 4%']
const GKEYS = ['--gradient-one', '--gradient-two', '--gradient-three', '--gradient-four', '--gradient-five', '--gradient-six', '--gradient-seven']
const CMAP = [0, 1, 2, 0, 1, 2, 1]

function buildGradientVars(colors: string[]) {
  const vars: Record<string, string> = {}
  for (let i = 0; i < 7; i++) {
    const c = colors[Math.min(CMAP[i], colors.length - 1)]
    vars[GKEYS[i]] = `radial-gradient(at ${POS[i]}, ${c} 0px, transparent 50%)`
  }
  vars['--gradient-base'] = `linear-gradient(${colors[0]} 0 100%)`
  return vars
}

export default function BorderGlow({
  children, className = '', edgeSensitivity = 30, glowColor = '222 60% 62%',
  backgroundColor = '#ffffff', borderRadius = 18, glowRadius = 32,
  glowIntensity = 1.0, coneSpread = 25, animated = false,
  colors = ['#c084fc', '#f472b6', '#38bdf8'], fillOpacity = 0.35,
}: {
  children: React.ReactNode; className?: string; edgeSensitivity?: number
  glowColor?: string; backgroundColor?: string; borderRadius?: number
  glowRadius?: number; glowIntensity?: number; coneSpread?: number
  animated?: boolean; colors?: string[]; fillOpacity?: number
}) {
  const cardRef = useRef<HTMLDivElement>(null)

  const onMove = useCallback((e: React.PointerEvent) => {
    const card = cardRef.current
    if (!card) return
    const rect = card.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const cx = rect.width / 2
    const cy = rect.height / 2
    const dx = x - cx
    const dy = y - cy
    let kx = Infinity
    let ky = Infinity
    if (dx !== 0) kx = cx / Math.abs(dx)
    if (dy !== 0) ky = cy / Math.abs(dy)
    const edge = Math.min(Math.max(1 / Math.min(kx, ky), 0), 1)
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90
    if (deg < 0) deg += 360
    card.style.setProperty('--edge-proximity', `${(edge * 100).toFixed(2)}`)
    card.style.setProperty('--cursor-angle', `${deg.toFixed(2)}deg`)
  }, [])

  useEffect(() => {
    if (!animated || !cardRef.current) return
    const card = cardRef.current
    card.classList.add('sweep-active')
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / 2200)
      card.style.setProperty('--edge-proximity', `${(Math.sin(t * Math.PI) * 100).toFixed(1)}`)
      card.style.setProperty('--cursor-angle', `${(110 + t * 355).toFixed(1)}deg`)
      if (t < 1) raf = requestAnimationFrame(tick)
      else card.classList.remove('sweep-active')
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [animated])

  return (
    <div
      ref={cardRef}
      onPointerMove={onMove}
      className={`border-glow-card ${className}`}
      style={{
        '--card-bg': backgroundColor,
        '--edge-sensitivity': edgeSensitivity,
        '--border-radius': `${borderRadius}px`,
        '--glow-padding': `${glowRadius}px`,
        '--cone-spread': coneSpread,
        '--fill-opacity': fillOpacity,
        ...buildGlowVars(glowColor, glowIntensity),
        ...buildGradientVars(colors),
      } as React.CSSProperties}
    >
      <span className="edge-light" />
      <div className="border-glow-inner">{children}</div>
    </div>
  )
}
