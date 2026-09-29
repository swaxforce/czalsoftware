import { useEffect, useMemo, useState } from 'react'
import { useBrowserNotifications, useRelativeTime } from './hooks'
import { type Request } from './Modules'

export type Notice = {
  id: string
  icon: string
  text: string
  hint?: string
  tone: 'info' | 'warn' | 'danger'
  to?: string
}

/**
 * Bildirim Merkezi — backend'de yeni tablo yok: mevcut veriden türetilir.
 * (bekleyen talep, geciken zimmet, düşük stok, yaklaşan bakım, açık arıza)
 * Tarayıcı bildirimi isteği kullanıcı etkileşiminde sorulur.
 */
export function NotificationCenter({ request, items, assignments, staff, go }: {
  request: Request; items: any[]; assignments: any[]; staff: boolean
  go: (view: 'loans' | 'inventory' | 'maintenance') => void
}) {
  const [open, setOpen] = useState(false)
  const [loans, setLoans] = useState<any[]>([])
  const [maintenance, setMaintenance] = useState<any[]>([])
  const { supported, permission, ask } = useBrowserNotifications()

  useEffect(() => {
    void request('/api/v1/loans?status=pending').then(setLoans).catch(() => setLoans([]))
    void request('/api/v1/maintenance?only_open=true').then(setMaintenance).catch(() => setMaintenance([]))
  }, [request])

  // Esc ile bildirim panelini kapat (modal davranışı ile tutarlı).
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const notices = useMemo<Notice[]>(() => {
    const out: Notice[] = []
    if (staff) {
      loans.forEach((l) => out.push({
        id: `loan-${l.id}`, icon: '🎒', tone: 'info',
        text: `${l.user_name} → ${l.item_name}`,
        hint: 'Onay bekleyen ödünç talebi', to: 'loans',
      }))
    }
    const today = new Date().toISOString().slice(0, 10)
    assignments
      .filter((a) => !a.returned_at && a.due_date && a.due_date < today)
      .forEach((a) => out.push({
        id: `late-${a.id}`, icon: '⏰', tone: 'danger',
        text: `${items.find((i) => i.id === a.item_id)?.name ?? 'Ürün'} gecikti`,
        hint: `Son iade tarihi ${a.due_date}`, to: 'inventory',
      }))
    items
      .filter((i) => i.quantity <= i.min_quantity)
      .slice(0, 5)
      .forEach((i) => out.push({
        id: `low-${i.id}`, icon: '📦', tone: 'warn',
        text: `${i.name}: ${i.quantity} / min. ${i.min_quantity}`,
        hint: 'Stok minimumun altında', to: 'inventory',
      }))
    maintenance
      .filter((m) => m.next_service_at && !m.resolved)
      .slice(0, 3)
      .forEach((m) => out.push({
        id: `mnt-${m.id}`, icon: '🔧', tone: 'warn',
        text: `${m.item_name} bakımı bekliyor`,
        hint: m.description.slice(0, 60), to: 'maintenance',
      }))
    return out
  }, [loans, assignments, items, maintenance, staff])

  const warnCount = notices.filter((n) => n.tone !== 'info').length
  // Bildirim hedefi güvenliğe alınır (beklenmeyen bir değer gelirse envantere düşer).
  const target = (to?: string) => (
    to === 'loans' || to === 'maintenance' || to === 'inventory' ? to : 'inventory'
  ) as 'loans' | 'inventory' | 'maintenance'

  return (
    <div className="notice-center">
      <button
        className={`notice-bell ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-label="Bildirimler"
        title="Bildirimler"
      >
        🔔
        {notices.length > 0 && (
          <span className={`notice-count ${warnCount ? 'warn' : ''}`}>{notices.length}</span>
        )}
      </button>

      {open && (
        <>
          <div className="notice-backdrop" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="notice-panel" role="dialog" aria-label="Bildirim merkezi">
            <header>
              <strong>Bildirimler</strong>
              <small>{notices.length} kayıt</small>
              <button onClick={() => setOpen(false)} aria-label="Kapat">×</button>
            </header>

            {supported && permission !== 'granted' && (
              <div className="notice-perm">
                <p>Yeni sohbet mesajlarında <b>telefona bildirim</b> gelsin mi?</p>
                <button onClick={() => void ask()}>🔔 Bildirimleri aç</button>
              </div>
            )}

            <div className="notice-list">
              {notices.map((n) => (
                <button
                  key={n.id}
                  className={`notice-row ${n.tone}`}
                  onClick={() => { go(target(n.to)); setOpen(false) }}
                >
                  <span className="avatar tiny">{n.icon}</span>
                  <div>
                    <strong>{n.text}</strong>
                    {n.hint && <small>{n.hint}</small>}
                  </div>
                </button>
              ))}
              {notices.length === 0 && (
                <p className="empty chat-empty">
                  <span className="empty-illustration" aria-hidden="true">🎉</span>
                  Her şey yolunda! Bekleyen talep, geciken zimmet veya düşük stok yok.
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

/** Üst bar için: "Son güncelleme 2 dk önce · şimdi yenile". */
export function LastUpdated({ stamp, onRefresh, busy }: {
  stamp: number | null; onRefresh: () => void; busy?: boolean
}) {
  const label = useRelativeTime(stamp)
  return (
    <div className="last-updated">
      <span title="Veri en son ne zaman çekildi">🕒 {stamp ? label : 'yükleniyor'}</span>
      <button onClick={onRefresh} disabled={busy} title="Verileri yenile (R)">
        {busy ? <><span className="spinner" aria-hidden="true" /> yenileniyor</> : '↻ Yenile'}
      </button>
    </div>
  )
}
