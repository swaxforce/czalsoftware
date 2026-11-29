import { useEffect, useMemo, useRef, useState } from 'react'
import { useBrowserNotifications, usePolling, useRelativeTime, useSwipeDismiss } from './hooks'
import {
  CHAT_SEEN_EVENT, baselineChatSeen, freshMessages, markChatSeen, readChatSeenAt,
} from './chatSeen'
import { type Request } from './Modules'
import { Icon, type IconName } from './ui/Icon'

export type Notice = {
  id: string
  icon: IconName
  text: string
  hint?: string
  tone: 'info' | 'warn' | 'danger'
  to?: string
}

/**
 * Bildirim Merkezi — backend'de yeni tablo yok: mevcut veriden türetilir.
 * (gelen sohbet mesajı, bekleyen talep, geciken zimmet, düşük stok, yaklaşan bakım, açık arıza)
 * Tarayıcı bildirimi isteği kullanıcı etkileşiminde sorulur.
 *
 * Zil rozeti: okunmamış mesaj varsa nabız gibi atar (mobilde de göze çarpar).
 */
export function NotificationCenter({ request, items, assignments, staff, meId, go }: {
  request: Request; items: any[]; assignments: any[]; staff: boolean
  /** Gelen mesajı "başkası yazdı" diye ayırmak için: benim kullanıcı id'im. */
  meId?: number
  go: (view: 'loans' | 'inventory' | 'maintenance') => void
}) {
  const [open, setOpen] = useState(false)
  const [loans, setLoans] = useState<any[]>([])
  const [maintenance, setMaintenance] = useState<any[]>([])
  /** Sohbet mesajları: "mesaj geldi" uyarısı en çok gözden kaçan şeydi. */
  const [chat, setChat] = useState<any[]>([])
  // readChatSeenAt: kayıt yoksa "şimdi" der. Eskiden `|| 0` idi ve geçmişteki
  // tüm mesajlar okunmamış sayıldığı için rozet "1"de takılı kalıyordu.
  const [seenAt, setSeenAt] = useState(() => readChatSeenAt(Date.now(), meId))
  // İlk yükleme yapıldı mı? Yalnızca bir kez taban alınır; her yoklamada
  // taban alınırsa yeni mesajlar da okunmuş sayılır ve sayaç hiç artmaz.
  const baselined = useRef(false)
  const { supported, permission, ask, notify } = useBrowserNotifications()
  // Mobilde çekmece: sağa çekerek kapatma.
  const drawer = useSwipeDismiss(() => setOpen(false), { direction: 1 })

  useEffect(() => {
    void request('/api/v1/loans?status=pending').then(setLoans).catch(() => setLoans([]))
    void request('/api/v1/maintenance?only_open=true').then(setMaintenance).catch(() => setMaintenance([]))
  }, [request])

  /** Sohbet mesajlarını çeker (sohbet kapalıysa sessizce boş kalır). */
  function loadChat() {
    void request('/api/v1/chat/messages')
      .then((data) => {
        const list = Array.isArray(data) ? data : []
        setChat(list)
        // SAYFA AÇILIŞI tabanı: ilk yüklemede o an var olan mesajların tamamı
        // okunmuş sayılır. Kalıcı `chat_seen_at` işareti dün kalmış olsa bile
        // "eski mesaj yeni gibi bildiriliyor" şikâyeti böylece biter; sonraki
        // yoklamalarda yalnızca o andan sonra gelenler yeşil nokta üretir.
        // (ChatWidget da aynı işareti kullanır: tek kaynak `chat_seen_at`.)
        if (!baselined.current) {
          baselined.current = true
          setSeenAt(baselineChatSeen(list, meId))
        }
      })
      .catch(() => { /* sohbet kapalıysa sessiz geç */ })
    // ChatWidget sohbet balonundan okuyunca bu anahtarı günceller;
    // oradaki okuma da zil rozetine yansısın diye seenAt'i tazele.
    setSeenAt(readChatSeenAt(Date.now(), meId))
  }

  // Sohbet: açılışta bir kez, sonra 30 saniyede bir (panel kapalıyken de).
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- yalnızca açılışta bir kez yükle
  useEffect(() => { loadChat() }, [])
  usePolling(() => loadChat(), 30000)

  // ChatWidget sohbeti okuyunca aynı sekmede anında haber ver (rozet düşsün).
  // Ağ isteği yok: sadece seenAt anahtarını tazele.
  const refreshSeen = () => setSeenAt(readChatSeenAt(Date.now(), meId))
  useEffect(() => {
    window.addEventListener(CHAT_SEEN_EVENT, refreshSeen)
    return () => window.removeEventListener(CHAT_SEEN_EVENT, refreshSeen)
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- refreshSeen sabit davranış
  }, [])

  /** Panel açılınca mesajlar "görüldü" sayılır (rozet sıfırlanır). */
  function toggle() {
    const next = !open
    setOpen(next)
    if (next) setSeenAt(markChatSeen(Date.now(), meId))
  }

  // Esc ile bildirim panelini kapat (modal davranışı ile tutarlı).
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const notices = useMemo<Notice[]>(() => {
    const out: Notice[] = []
    // Gelen mesajlar listenin başında: kim ne yazmış, hemen görünsün.
    // Yalnızca seenAt'ten SONRA gelenler "okunmamış" sayılır — mesaj
    // okunduktan sonra zil sayacı da düşer (daha hiç düşmüyordu).
    chat
      .filter((m) => freshMessages([m], meId, seenAt).length > 0)
      .slice(-6)
      .reverse()
      .forEach((m) => out.push({
        id: `chat-${m.id}`, icon: 'chat', tone: 'info',
        text: `${m.user_name}: ${String(m.content).slice(0, 70)}`,
        hint: `Sohbet · ${new Date(m.created_at).toLocaleString('tr-TR', {
          day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
        })}`,
      }))
    if (staff) {
      loans.forEach((l) => out.push({
        id: `loan-${l.id}`, icon: 'transfer', tone: 'info',
        text: `${l.user_name} → ${l.item_name}`,
        hint: 'Onay bekleyen ödünç talebi', to: 'loans',
      }))
    }
    const today = new Date().toISOString().slice(0, 10)
    assignments
      .filter((a) => !a.returned_at && a.due_date && a.due_date < today)
      .forEach((a) => out.push({
        id: `late-${a.id}`, icon: 'alarm', tone: 'danger',
        text: `${items.find((i) => i.id === a.item_id)?.name ?? 'Ürün'} gecikti`,
        hint: `Son iade tarihi ${a.due_date}`, to: 'inventory',
      }))
    items
      .filter((i) => i.quantity <= i.min_quantity)
      .slice(0, 5)
      .forEach((i) => out.push({
        id: `low-${i.id}`, icon: 'package', tone: 'warn',
        text: `${i.name}: ${i.quantity} / min. ${i.min_quantity}`,
        hint: 'Stok minimumun altında', to: 'inventory',
      }))
    maintenance
      .filter((m) => m.next_service_at && !m.resolved)
      .slice(0, 3)
      .forEach((m) => out.push({
        id: `mnt-${m.id}`, icon: 'wrench', tone: 'warn',
        text: `${m.item_name} bakımı bekliyor`,
        hint: m.description.slice(0, 60), to: 'maintenance',
      }))
    return out
    // seenAt dahil: okundu işareti rozetin anında (yeniden) hesaplanmasını sağlar.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [loans, assignments, items, maintenance, staff, chat, meId, seenAt])

  /** Benden sonra gelen (okunmamış) mesajlar: zil bunlarla nabız atar. */
  const freshChat = freshMessages(chat, meId, seenAt)

  // Okunmamış mesaj varsa tarayıcı bildirimi (izin verilmişse).
  useEffect(() => {
    const latest = freshChat[0]
    if (!latest || permission !== 'granted') return
    notify('Yeni mesaj', `${latest.user_name}: ${String(latest.content).slice(0, 80)}`, `chat-${latest.id}`)
    // freshChat her yoklamada yeniden hesaplanır; en yeni mesaj görüldü sayılana
    // kadar tekrar bildirim gitmemesi için bağımlılık yalnızca mesaj kimliği.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [freshChat[0]?.id, permission])

  const warnCount = notices.filter((n) => n.tone !== 'info').length
  // Bildirim hedefi güvenliğe alınır (beklenmeyen bir değer gelirse envantere düşer).
  const target = (to?: string) => (
    to === 'loans' || to === 'maintenance' || to === 'inventory' ? to : 'inventory'
  ) as 'loans' | 'inventory' | 'maintenance'

  return (
    <div className="notice-center">
      <button
        className={`notice-bell ${open ? 'is-open' : ''} ${freshChat.length ? 'has-fresh' : ''}`}
        onClick={toggle}
        aria-label="Bildirimler"
        title={freshChat.length ? `${freshChat.length} yeni mesaj var` : 'Bildirimler'}
      >
        <Icon name="bell" />
        {notices.length > 0 && (
          <span className={`notice-count ${warnCount ? 'warn' : ''}`}>{notices.length}</span>
        )}
        {freshChat.length > 0 && <span className="notice-dot" aria-hidden="true" />}
      </button>

      {open && (
        <>
          <div className="notice-backdrop" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            className="notice-panel is-open"
            role="dialog"
            aria-label="Bildirim merkezi"
            style={drawer.style}
            {...drawer.handlers}
          >
            <header>
              <strong>Bildirimler</strong>
              <small>
                {notices.length} kayıt
                {freshChat.length > 0 ? ` · ${freshChat.length} yeni mesaj` : ''}
              </small>
              <button onClick={() => setOpen(false)} aria-label="Kapat">×</button>
            </header>

            {freshChat.length > 0 && (
              <div className="notice-fresh">
                <p>Sohbette senden sonra <b>{freshChat.length} mesaj</b> yazıldı. Sağ alttaki sohbet balonundan okuyabilirsin.</p>
                <button onClick={() => setOpen(false)}>Tamam, okudum</button>
              </div>
            )}

            {supported && permission !== 'granted' && (
              <div className="notice-perm">
                <p>Yeni sohbet mesajlarında <b>telefona bildirim</b> gelsin mi?</p>
                <button onClick={() => void ask()}>Bildirimleri aç</button>
              </div>
            )}

            <div className="notice-list">
              {notices.map((n) => (
                <button
                  key={n.id}
                  className={`notice-row ${n.tone}`}
                  onClick={() => { if (n.to) go(target(n.to)); setOpen(false) }}
                >
                  <span className={`notice-icon tone-${n.tone}`}><Icon name={n.icon} size={14} /></span>
                  <div>
                    <strong>{n.text}</strong>
                    {n.hint && <small>{n.hint}</small>}
                  </div>
                </button>
              ))}
              {notices.length === 0 && (
                <p className="empty chat-empty">
                  <span className="empty-illustration" aria-hidden="true"><Icon name="check" size={18} /></span>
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
      <span title="Veri en son ne zaman çekildi">{stamp ? `Güncellendi: ${label}` : 'yükleniyor'}</span>
      <button onClick={onRefresh} disabled={busy} title="Verileri yenile (R)">
        {busy ? <><span className="spinner" aria-hidden="true" /> Yenileniyor</> : <><Icon name="refresh" size={14} /> Yenile</>}
      </button>
    </div>
  )
}
