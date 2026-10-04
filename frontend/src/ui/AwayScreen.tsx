import { useEffect, useState } from 'react'
import { AWAY_DURATIONS, formatRemaining } from '../away'
import './AwayScreen.css'
/**
 * MASADAN KALKTIM — animasyonlu bekleme ekranı
 * ────────────────────────────────────────────
 * Kullanıcı isteği: "bi kategori yap sadece beklemek için; masadan kalkacağın
 * zaman kalkarsın, o animasyonlu şekilde oynar, basınca o ekran açılır."
 *
 * Tasarım kararı — neden three.js/ModelViewer değil:
 * İstenen örnekteki `ModelViewer` üç paket ister (`three`, `@react-three/fiber`,
 * `@react-three/drei`) ve paket boyutuna ~1 MB ekler. Bu projede ağır 3D
 * bağımlılığı yok (React Bits bileşenlerinin tamamı CSS/SVG'ye uyarlanmış
 * durumda). Aynı "canlı, animasyonlu ekran" hissi CSS ile verildi: nefes alan
 * halkalar, dönen akrep/yelkovan, süzülen ışık küreleri. İstenirse sonradan
 * gerçek 3D modele geçilebilir; bileşen tek dosya olduğu için değişim kolay.
 *
 * Davranış:
 *  - `open` değilse hiçbir şey çizilmez.
 *  - Süre seçilmemişse "hazırlık" modu: süre kartları + Vazgeç.
 *  - Süre seçiliyse "uzakta" modu: geri sayım + Geri döndüm + Ekranı gizle.
 *  - Süre bitince `onReturn()` çağrılır (ekran kendiliğinden kapanır).
 *  - Esc: uzaktayken döner, hazırlık modunda kapatır (klavye erişilebilirliği).
 */
export type AwayScreenProps = {
  open: boolean
  /** Bitiş zamanı (epoch ms). `null` ise henüz süre seçilmedi. */
  until: number | null
  /** Ekranda gösterilecek kişi adı (opsiyonel). */
  name?: string
  onStart: (minutes: number | null) => void
  onReturn: () => void
  onClose: () => void
}
export default function AwayScreen({
  open,
  until,
  name,
  onStart,
  onReturn,
  onClose,
}: AwayScreenProps) {
  // Geri sayım için saniyelik saat. Yalnızca ekran açıkken çalışır.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!open) return
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [open])
  const active = Boolean(until && until > now)
  // Süre dolduğunda durumu temizle. `now` her saniye güncellendiği için
  // ekran kendiliğinden kapanır; kullanıcı bir şey yapmak zorunda kalmaz.
  useEffect(() => {
    if (open && until && until <= now) onReturn()
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- onReturn kimlik değişimi önemsiz
  }, [now, until, open])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (active) onReturn()
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, active, onClose, onReturn])
  if (!open) return null
  const remaining = formatRemaining(until ? until - now : 0)
  return (
    <div className="away-screen" role="dialog" aria-modal="true" aria-label="Masadan kalktım">
      {/* Arka planda süzülen ışık küreleri: ekranı "canlı" tutar. */}
      <span className="away-screen__orb away-screen__orb--1" aria-hidden="true" />
      <span className="away-screen__orb away-screen__orb--2" aria-hidden="true" />
      <div className="away-screen__card">
        <div className="away-screen__art" aria-hidden="true">
          <svg viewBox="0 0 120 120" fill="none" className="away-screen__clock">
            <circle className="away-screen__ring" cx="60" cy="60" r="46" />
            <circle className="away-screen__ring away-screen__ring--2" cx="60" cy="60" r="34" />
            {/* Akrep (kısa) ve yelkovan (uzun) zıt yönlerde döner. */}
            <line className="away-screen__hand away-screen__hand--hour" x1="60" y1="60" x2="60" y2="40" />
            <line className="away-screen__hand away-screen__hand--minute" x1="60" y1="60" x2="88" y2="60" />
            <circle className="away-screen__pivot" cx="60" cy="60" r="4" />
          </svg>
          {/* Uyku "z"leri: yavaşça yükselip kaybolur. */}
          <span className="away-screen__zzz">z</span>
          <span className="away-screen__zzz away-screen__zzz--2">z</span>
          <span className="away-screen__zzz away-screen__zzz--3">Z</span>
        </div>
        <h2>{active ? 'Masada değilim' : 'Masadan kalkıyorum'}</h2>
        <p className="away-screen__status">
          {active ? (
            <>
              {name ? <b>{name}</b> : null}
              {name ? ' · ' : null}
              {remaining ? `dönüşe ${remaining}` : 'dönene kadar buradayım'}
            </>
          ) : (
            'Ne kadar uzak kalacaksın? Süre bitince ekran kendiliğinden kapanır.'
          )}
        </p>
        {active ? (
          <div className="away-screen__actions">
            <button className="primary-button" onClick={onReturn}>👋 Geri döndüm</button>
            <button className="ghost-button" onClick={onClose}>Ekranı gizle</button>
          </div>
        ) : (
          <>
            <div className="away-screen__durations">
              {AWAY_DURATIONS.map((d) => (
                <button key={d.label} className="away-chip" onClick={() => onStart(d.minutes)}>
                  {d.label}
                </button>
              ))}
            </div>
            <button className="ghost-button" onClick={onClose}>Vazgeç</button>
          </>
        )}
      </div>
      <p className="away-screen__hint">
        Bu ekran yalnızca bu cihazda görünür; durum sunucuya yazılmaz.
      </p>
    </div>
  )
}
