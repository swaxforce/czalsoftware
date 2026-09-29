import { useEffect, useRef, useState } from 'react'
import { useCountdown, usePolling, useReveal } from './hooks'

/** App.tsx'ten gelen ortak istek imzası. */
export type Request = (path: string, options?: RequestInit) => Promise<any>

export const roleName = (role?: string | null) =>
  ({ admin: 'Admin', senior: 'Senior', junior: 'Junior' } as Record<string, string>)[role ?? 'junior'] ?? 'Junior'

export function initialsOf(name?: string | null) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'OX'
  return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('')
}

// ═══════════════════════════════════════════════════════════════
// 1) Kaydırmayla beliren kutu sarmalayıcı
// ═══════════════════════════════════════════════════════════════
export function Reveal({ children, motion, className = '' }: {
  children: React.ReactNode
  motion: boolean
  className?: string
}) {
  const { ref, className: cls } = useReveal<HTMLDivElement>(motion)
  return <div ref={ref} className={`${cls} ${className}`}>{children}</div>
}

// ═══════════════════════════════════════════════════════════════
// 2) Kısa ömürlü sohbet (7 gün) — kulüp geneli + ekip odaları
// ═══════════════════════════════════════════════════════════════
export type ChatMessage = {
  id: number; user_id: number; user_name: string; user_role: string
  content: string; scope: string; team_id: number | null
  created_at: string; expires_in: number
}
type ChatRoom = {
  team_id: number | null; name: string
  member_count: number; message_count: number; last_message_at: string | null
}

export function ChatWidget({ request, me, staff }: {
  request: Request; me: any; staff: boolean
}) {
  const [open, setOpen] = useState(false)
  const [rooms, setRooms] = useState<ChatRoom[]>([])
  const [roomId, setRoomId] = useState<number | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [unread, setUnread] = useState(0)
  const seenAt = useRef(Date.now())
  const nextRoom = useCountdown(Date.now() + 7 * 86400000)

  async function loadRooms() {
    try {
      const data = await request('/api/v1/chat/rooms')
      setRooms(Array.isArray(data) ? data : [])
    } catch { /* sohbet kapalıysa sessiz geç */ }
  }

  async function loadMessages(id: number | null, markRead = true) {
    try {
      const query = id === null ? '' : `?team_id=${id}`
      const data = await request(`/api/v1/chat/messages${query}`)
      const list: ChatMessage[] = Array.isArray(data) ? data : []
      setMessages(list)
      if (markRead) setUnread(0)
      else {
        // Kapalıyken gelen mesajları say (rozet).
        const fresh = list.filter(
          (m) => m.user_id !== me?.id && new Date(m.created_at).getTime() > seenAt.current,
        )
        if (fresh.length) setUnread((n) => n + fresh.length)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sohbet yüklenemedi.')
    }
  }

  useEffect(() => { void loadRooms() }, [])
  useEffect(() => { void loadMessages(roomId, open) }, [roomId, open])
  // Kapalıyken de 20 sn'de bir yeni mesaj var mı diye bak.
  usePolling(() => loadMessages(roomId, false), 20000, !open && !!me)

  async function send(event: React.FormEvent) {
    event.preventDefault()
    const text = draft.trim()
    if (!text) return
    setBusy(true)
    setError('')
    try {
      await request('/api/v1/chat/messages', {
        method: 'POST',
        body: JSON.stringify(
          roomId === null ? { content: text } : { content: text, team_id: roomId },
        ),
      })
      setDraft('')
      await loadMessages(roomId)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mesaj gönderilemedi.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {/* Sağ altta yüzen buton */}
      <button
        className={`chat-fab ${open ? 'is-open' : ''}`}
        onClick={() => { setOpen((v) => !v); seenAt.current = Date.now() }}
        aria-label="Sohbet"
      >
        {open ? '✕' : '💬'}
        {unread > 0 && !open && <span className="chat-badge">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <div className="chat-panel" role="dialog" aria-label="Kulüp sohbeti">
          <header className="chat-head">
            <div>
              <strong>💬 Sohbet</strong>
              <small>⏳ Bu sohbet {nextRoom} sonra kendiliğinden silinir</small>
            </div>
            {staff && (
              <button
                className="chat-clear"
                title="Sohbeti temizle"
                onClick={async () => {
                  if (!window.confirm('Bu sohbet odasındaki mesajlar silinsin mi?')) return
                  await request(
                    `/api/v1/chat/messages${roomId === null ? '' : `?team_id=${roomId}`}`,
                    { method: 'DELETE' },
                  )
                  await loadMessages(roomId)
                }}
              >🧹</button>
            )}
          </header>

          <div className="chat-rooms">
            {rooms.map((r) => (
              <button
                key={r.team_id ?? 'club'}
                className={roomId === r.team_id ? 'selected' : ''}
                onClick={() => setRoomId(r.team_id)}
              >
                {r.name} <em>{r.message_count}</em>
              </button>
            ))}
            {rooms.length === 0 && <p className="hint">Sohbet odası yüklenemedi.</p>}
          </div>

          <div className="chat-log">
            {messages.length === 0 ? (
              <p className="empty chat-empty">
                <span className="empty-illustration" aria-hidden="true">💬</span>
                Henüz mesaj yok. İlk mesajı sen yaz!
              </p>
            ) : messages.map((m) => (
              <div key={m.id} className={`chat-msg ${m.user_id === me?.id ? 'mine' : ''}`}>
                <span className="avatar tiny">{initialsOf(m.user_name)}</span>
                <div>
                  <small>
                    <b>{m.user_name}</b>{' '}
                    <em className={`role-badge ${m.user_role}`}>{roleName(m.user_role)}</em>{' '}
                    {new Date(m.created_at).toLocaleTimeString('tr-TR', {
                      hour: '2-digit', minute: '2-digit',
                    })}
                  </small>
                  <p>{m.content}</p>
                </div>
              </div>
            ))}
          </div>

          <form className="chat-input" onSubmit={send}>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={roomId === null ? 'Kulüp geneline yaz…' : 'Ekip sohbetine yaz…'}
              maxLength={500}
            />
            <button className="primary-button" disabled={busy || !draft.trim()}>➤</button>
          </form>
          {error && <p className="chat-error">{error}</p>}
        </div>
      )}
    </>
  )
}



// ═══════════════════════════════════════════════════════════════
// 3) Ödünç talepleri — üye ister, staff onaylar
// ═══════════════════════════════════════════════════════════════
export type Loan = {
  id: number; item_id: number; item_name: string; user_id: number; user_name: string
  quantity: number; reason: string | null; status: 'pending' | 'approved' | 'rejected' | 'cancelled'
  assignment_id: number | null; decision_note: string | null
  created_at: string; decided_at: string | null
}
const loanStatus: Record<Loan['status'], { label: string }> = {
  pending: { label: '⏳ Bekliyor' },
  approved: { label: '✅ Onaylandı' },
  rejected: { label: '⛔ Reddedildi' },
  cancelled: { label: '↩️ İptal' },
}

export function LoansPanel({ request, staff, me, motion, setNotice, setError }: {
  request: Request; staff: boolean; me: any; motion: boolean
  setNotice: (m: string) => void; setError: (m: string) => void
}) {
  const [loans, setLoans] = useState<Loan[]>([])
  const [items, setItems] = useState<any[]>([])
  const [filter, setFilter] = useState<'all' | Loan['status']>('all')

  async function load() {
    try {
      setLoans(await request('/api/v1/loans'))
    } catch { setLoans([]) }
  }
  useEffect(() => { void load() }, [])
  useEffect(() => {
    if (!staff) return
    void request('/api/v1/items?limit=200').then(setItems).catch(() => setItems([]))
  }, [staff])

  async function act(id: number, action: 'approve' | 'reject', userName: string) {
    const note = action === 'reject'
      ? window.prompt(`${userName} için ret gerekçesi (isteğe bağlı):`, 'Stok uygun değil') ?? ''
      : window.prompt('Onay notu (isteğe bağlı):', 'Kulüp içi kullanım') ?? ''
    try {
      await request(`/api/v1/loans/${id}/${action}`, {
        method: 'POST', body: JSON.stringify({ note: note || null }),
      })
      setNotice(action === 'approve' ? 'Talep onaylandı, zimmet oluşturuldu ✅' : 'Talep reddedildi.')
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'İşlem başarısız.')
    }
  }

  async function requestLoan(item: any) {
    const reason = window.prompt(
      `${item.name} için ne kadar ödünç istiyorsun ve neden?`, '1 adet — kulüp projesi',
    ) ?? ''
    if (!reason.trim()) return
    try {
      await request('/api/v1/loans', {
        method: 'POST',
        body: JSON.stringify({ item_id: item.id, quantity: 1, reason: reason.trim() }),
      })
      setNotice('Talebin gönderildi! Yetkili onayladığında zimmetlenir.')
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Talep gönderilemedi.')
    }
  }

  const shown = filter === 'all' ? loans : loans.filter((l) => l.status === filter)
  const pending = loans.filter((l) => l.status === 'pending').length
  const available = items.filter((i) => i.quantity > 0 && i.status === 'available')


  return (
    <div className="loans-page">
      <Reveal motion={motion}>
        <section className="club-hero">
          <div>
            <p className="eyebrow">CZAL SOFTWARE · ÖDÜNÇ AKIŞI</p>
            <h1>Ödünç talepleri</h1>
            <p className="muted">
              {staff
                ? 'Üyelerin taleplerini onayla veya reddet; onaylanan talep otomatik zimmet olur.'
                : 'İhtiyacın olan ürünü iste; yetkili arkadaşın onaylayınca sana zimmetlenir.'}
            </p>
          </div>
          <div className="club-counts">
            <span><b>{pending}</b> bekleyen</span>
            <span><b>{loans.length}</b> toplam</span>
          </div>
        </section>
      </Reveal>

      <Reveal motion={motion}>
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>Talepler</h2>
              <p className="muted">{staff ? 'Tüm üyelerin talepleri' : 'Senin taleplerin'}</p>
            </div>
            <div className="toolbar">
              <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
                <option value="all">Tümü</option>
                <option value="pending">Bekleyen</option>
                <option value="approved">Onaylanan</option>
                <option value="rejected">Reddedilen</option>
                <option value="cancelled">İptal</option>
              </select>
            </div>
          </div>

          <div className="admin-list">
            {shown.map((l) => (
              <article key={l.id} className={`loan-card ${l.status}`}>
                <span className="avatar">{initialsOf(l.user_name)}</span>
                <div className="loan-info">
                  <strong>{l.item_name} × {l.quantity}</strong>
                  <small>
                    {staff ? `${l.user_name} · ` : ''}
                    {new Date(l.created_at).toLocaleString('tr-TR')}
                  </small>
                  {l.reason && <small className="muted">“{l.reason}”</small>}
                  {l.decision_note && <small className="muted">↩︎ {l.decision_note}</small>}
                </div>
                <div className="row-actions">
                  <span className={`status ${l.status === 'approved' ? 'available' : l.status === 'pending' ? 'in_use' : 'retired'}`}>
                    {loanStatus[l.status].label}
                  </span>
                  {l.status === 'pending' && staff && (
                    <>
                      <button onClick={() => void act(l.id, 'approve', l.user_name)}>Onayla</button>
                      <button className="danger-button" onClick={() => void act(l.id, 'reject', l.user_name)}>Reddet</button>
                    </>
                  )}
                  {l.status === 'pending' && !staff && l.user_id === me?.id && (
                    <button onClick={async () => {
                      try {
                        await request(`/api/v1/loans/${l.id}/cancel`, { method: 'POST' })
                        setNotice('Talebin iptal edildi.')
                        await load()
                      } catch (e) {
                        setError(e instanceof Error ? e.message : 'İptal edilemedi.')
                      }
                    }}>İptal</button>
                  )}
                </div>
              </article>
            ))}
            {shown.length === 0 && (
              <p className="empty">
                <span className="empty-illustration" aria-hidden="true">🎒</span>
                {loans.length === 0
                  ? 'Henüz ödünç talebi yok. Aşağıdan stoktaki ürünlerden isteyebilirsin.'
                  : 'Bu durumda talep yok.'}
              </p>
            )}
          </div>
        </div>
      </Reveal>

      <Reveal motion={motion}>
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>Stoktaki ürünler</h2>
              <p className="muted">Talep oluşturmak için ürüne dokun</p>
            </div>
          </div>
          <div className="member-grid">
            {available.slice(0, 12).map((i) => (
              <article key={i.id} className="member-card">
                <span className="avatar">{initialsOf(i.name)}</span>
                <div>
                  <strong>{i.name}</strong>
                  <small>{i.quantity} adet stokta</small>
                </div>
                <button onClick={() => void requestLoan(i)}>Ödünç iste</button>
              </article>
            ))}
            {available.length === 0 && <p className="empty">Şu an talep edilebilir stokta ürün yok.</p>}
          </div>
        </div>
      </Reveal>
    </div>
  )
}



// ═══════════════════════════════════════════════════════════════
// 4) Bakım / arıza geçmişi
// ═══════════════════════════════════════════════════════════════
export type Maintenance = {
  id: number; item_id: number; item_name: string
  kind: 'repair' | 'preventive' | 'inspection' | 'cleaning'
  description: string; cost: number | null; resolved: boolean
  resolved_at: string | null; next_service_at: string | null
  created_by_name: string | null; created_at: string
}
const kindLabels: Record<Maintenance['kind'], string> = {
  repair: '🔧 Onarım', preventive: '🛡️ Periyodik', inspection: '🔍 Kontrol', cleaning: '🧹 Temizlik',
}

export function MaintenancePanel({ request, items, staff, motion, setNotice, setError }: {
  request: Request; items: any[]; staff: boolean; motion: boolean
  setNotice: (m: string) => void; setError: (m: string) => void
}) {
  const [logs, setLogs] = useState<Maintenance[]>([])
  const [onlyOpen, setOnlyOpen] = useState(false)

  async function load() {
    try {
      setLogs(await request(`/api/v1/maintenance${onlyOpen ? '?only_open=true' : ''}`))
    } catch { setLogs([]) }
  }
  useEffect(() => { void load() }, [onlyOpen])

  async function openLog() {
    const itemId = window.prompt(
      `Hangi ürün için arıza kaydı açılsın?\n${items.slice(0, 20).map((i, n) => `${n + 1}) ${i.name}`).join('\n')}`,
    )
    if (!itemId) return
    const item = items[Number(itemId) - 1]
    const description = window.prompt(`${item?.name ?? 'Ürün'} — arıza açıklaması:`, 'Ekran kartı arızalı') ?? ''
    if (description.trim().length < 3) return
    const dueDate = window.prompt('Bakım hatırlatıcı tarihi (YYYY-AA-GG, boş bırakılabilir):', '') ?? ''
    try {
      await request('/api/v1/maintenance', {
        method: 'POST',
        body: JSON.stringify({
          item_id: item?.id, kind: 'repair', description: description.trim(),
          resolved: false, due_date: dueDate.trim() || null,
        }),
      })
      setNotice('Arıza kaydı açıldı; ürün "bakımda" durumuna alındı.')
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Kayıt açılamadı.')
    }
  }

  return (
    <div className="maintenance-page">
      <Reveal motion={motion}>
        <section className="club-hero">
          <div>
            <p className="eyebrow">CZAL SOFTWARE · BAKIM GÜNLÜĞÜ</p>
            <h1>Bakım & arıza</h1>
            <p className="muted">Kimin ne zaman neyi tamir ettiği, yaklaşan bakımlar ve açık arızalar.</p>
          </div>
          <div className="club-counts">
            <span><b>{logs.filter((l) => !l.resolved).length}</b> açık arıza</span>
            {staff && <button className="primary-button" onClick={() => void openLog()}>+ Arıza kaydı aç</button>}
          </div>
        </section>
      </Reveal>

      <Reveal motion={motion}>
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>Kayıtlar</h2>
              <p className="muted">{logs.length} kayıt</p>
            </div>
            <div className="toolbar">
              <label className="switch-line">
                <input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} />
                Sadece açık arızalar
              </label>
            </div>
          </div>
          <div className="admin-list">
            {logs.map((l) => (
              <article key={l.id} className={l.resolved ? '' : 'overdue'}>
                <div className="loan-info">
                  <strong>{kindLabels[l.kind]} · {l.item_name}</strong>
                  <small>{l.description}</small>
                  <small className="muted">
                    {l.created_by_name ? `${l.created_by_name} · ` : ''}
                    {new Date(l.created_at).toLocaleDateString('tr-TR')}
                    {l.cost ? ` · ${l.cost} ₺` : ''}
                  </small>
                  {l.next_service_at && (
                    <small className={!l.resolved ? 'danger-text' : 'muted'}>
                      🗓️ Sonraki bakım: {new Date(l.next_service_at).toLocaleDateString('tr-TR')}
                    </small>
                  )}
                </div>
                <div className="row-actions">
                  <span className={`status ${l.resolved ? 'available' : 'maintenance'}`}>
                    {l.resolved ? '✅ Çözüldü' : '🔴 Açık'}
                  </span>
                  {!l.resolved && staff && (
                    <button onClick={async () => {
                      try {
                        await request(`/api/v1/maintenance/${l.id}/resolve`, { method: 'POST' })
                        setNotice('Bakım kapatıldı; ürün tekrar kullanılabilir.')
                        await load()
                      } catch (e) {
                        setError(e instanceof Error ? e.message : 'Kapatılamadı.')
                      }
                    }}>Çözüldü</button>
                  )}
                </div>
              </article>
            ))}
            {logs.length === 0 && (
              <p className="empty">
                <span className="empty-illustration" aria-hidden="true">🔧</span>
                Henüz bakım kaydı yok. Her şey yolunda görünüyor!
              </p>
            )}
          </div>
        </div>
      </Reveal>
    </div>
  )
}



// ═══════════════════════════════════════════════════════════════
// 5) SVG oda & dolap haritası
// ═══════════════════════════════════════════════════════════════
export type Location = {
  id: number; name: string; kind: 'room' | 'cabinet' | 'shelf' | 'bin'
  parent_id: number | null; map_x: number | null; map_y: number | null
  map_w: number; map_h: number; slots: number
}
const kindIcon: Record<Location['kind'], string> = {
  room: '🪟', cabinet: '🚪', shelf: '📚', bin: '🗄️',
}

export function RoomMap({ request, items, staff, motion, setNotice, setError }: {
  request: Request; items: any[]; staff: boolean; motion: boolean
  setNotice: (m: string) => void; setError: (m: string) => void
}) {
  const [locations, setLocations] = useState<Location[]>([])
  const [selected, setSelected] = useState<Location | null>(null)

  async function load() {
    try {
      setLocations(await request('/api/v1/locations'))
    } catch { setLocations([]) }
  }
  useEffect(() => { void load() }, [])

  const placed = locations.filter((l) => l.map_x !== null && l.map_y !== null)
  const unplaced = locations.filter((l) => l.map_x === null || l.map_y === null)
  const itemsAt = (id: number) => items.filter((i) => i.location_id === id)

  async function savePosition(loc: Location) {
    const x = window.prompt('Harita X konumu (0-100):', String(loc.map_x ?? 10))
    if (x === null) return
    const y = window.prompt('Harita Y konumu (0-100):', String(loc.map_y ?? 10))
    if (y === null) return
    const slots = window.prompt('Kaç raf/göz var?', String(loc.slots)) ?? String(loc.slots)
    try {
      await request(`/api/v1/locations/${loc.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: loc.name, kind: loc.kind, parent_id: loc.parent_id,
          map_x: Number(x), map_y: Number(y),
          map_w: loc.map_w, map_h: loc.map_h, slots: Number(slots) || 1,
        }),
      })
      setNotice(`${loc.name} haritaya yerleştirildi.`)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Konum kaydedilemedi.')
    }
  }


  return (
    <div className="map-page">
      <Reveal motion={motion}>
        <section className="club-hero">
          <div>
            <p className="eyebrow">CZAL SOFTWARE · KULÜP HARİTASI</p>
            <h1>Oda & dolap haritası</h1>
            <p className="muted">Ekipmanın hangi odada, hangi dolapta durduğu. Kutuyu seç, içindekileri gör.</p>
          </div>
          <div className="club-counts">
            <span><b>{placed.length}</b> yerleştirilmiş</span>
            <span><b>{unplaced.length}</b> harita dışı</span>
          </div>
        </section>
      </Reveal>

      <Reveal motion={motion}>
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>Kulüp planı</h2>
              <p className="muted">Kutuyu tıkla → dolabın rafları ve içindeki ürünler</p>
            </div>
          </div>
          <div className="room-svg">
            <svg viewBox="0 0 100 70" role="img" aria-label="Kulüp oda haritası">
              <defs>
                <pattern id="mapgrid" width="5" height="5" patternUnits="userSpaceOnUse">
                  <path d="M 5 0 L 0 0 0 5" fill="none" stroke="rgba(120,130,160,.25)" strokeWidth="0.2" />
                </pattern>
              </defs>
              <rect x="0" y="0" width="100" height="70" fill="url(#mapgrid)" rx="2" />
              {placed.map((l) => {
                const count = itemsAt(l.id).length
                const fill = l.kind === 'cabinet' ? 'rgba(107,138,253,.22)'
                  : l.kind === 'shelf' ? 'rgba(52,211,153,.20)' : 'rgba(212,84,63,.18)'
                const isSel = selected?.id === l.id
                return (
                  <g
                    key={l.id} className={`map-node ${isSel ? 'selected' : ''}`}
                    onClick={() => setSelected(l)} role="button" tabIndex={0}
                    onKeyDown={(e) => { if (e.key === 'Enter') setSelected(l) }}
                  >
                    <rect
                      x={l.map_x ?? 0} y={l.map_y ?? 0} width={l.map_w} height={l.map_h}
                      rx="1.5" fill={fill} stroke={isSel ? '#6b8afd' : 'rgba(120,130,160,.6)'}
                      strokeWidth={isSel ? 0.6 : 0.3}
                    />
                    <text x={(l.map_x ?? 0) + 1.5} y={(l.map_y ?? 0) + 4} fontSize="2.6" fill="currentColor">
                      {kindIcon[l.kind]} {l.name.length > 16 ? `${l.name.slice(0, 16)}…` : l.name}
                    </text>
                    <text x={(l.map_x ?? 0) + 1.5} y={(l.map_y ?? 0) + 7.6} fontSize="2.2" fill="currentColor" opacity=".7">
                      {count} ürün
                    </text>
                  </g>
                )
              })}
              {placed.length === 0 && (
                <text x="50" y="35" textAnchor="middle" fontSize="3" fill="currentColor" opacity=".6">
                  Haritaya yerleştirilmiş oda yok
                </text>
              )}
            </svg>
          </div>
        </div>
      </Reveal>


      {selected && (
        <Reveal motion={motion}>
          <div className="panel">
            <div className="panel-head">
              <div>
                <h2>{kindIcon[selected.kind]} {selected.name}</h2>
                <p className="muted">{selected.slots} raf · {itemsAt(selected.id).length} ürün</p>
              </div>
              <div className="row-actions">
                {staff && <button onClick={() => void savePosition(selected)}>📍 Konumunu düzenle</button>}
                <button onClick={() => setSelected(null)}>Kapat</button>
              </div>
            </div>
            {selected.slots > 1 && (
              <div className="shelf-row">
                {Array.from({ length: selected.slots }).map((_, i) => {
                  const onShelf = itemsAt(selected.id).filter((_, idx) => idx % selected.slots === i)
                  return (
                    <div key={i} className={`shelf ${onShelf.length ? 'full' : ''}`}>
                      <strong>Raf {i + 1}</strong>
                      {onShelf.length === 0
                        ? <small className="muted">Boş</small>
                        : onShelf.map((it) => <small key={it.id}>• {it.name}</small>)}
                    </div>
                  )
                })}
              </div>
            )}
            <div className="admin-list">
              {itemsAt(selected.id).map((i) => (
                <article key={i.id}>
                  <span><strong>{i.name}</strong> · {i.quantity} adet · {i.serial_number || 'seri yok'}</span>
                </article>
              ))}
              {itemsAt(selected.id).length === 0 && <p className="empty">Bu konumda kayıtlı ürün yok.</p>}
            </div>
          </div>
        </Reveal>
      )}

      {unplaced.length > 0 && (
        <Reveal motion={motion}>
          <div className="panel">
            <div className="panel-head">
              <div>
                <h2>Harita dışı konumlar</h2>
                <p className="muted">Haritaya yerleştirmek için tıkla</p>
              </div>
            </div>
            <div className="member-grid">
              {unplaced.map((l) => (
                <article key={l.id} className="member-card">
                  <span className="avatar">{kindIcon[l.kind]}</span>
                  <div>
                    <strong>{l.name}</strong>
                    <small>{itemsAt(l.id).length} ürün · {l.slots} raf</small>
                  </div>
                  {staff && <button onClick={() => void savePosition(l)}>Yerleştir</button>}
                </article>
              ))}
            </div>
          </div>
        </Reveal>
      )}

      {locations.length === 0 && (
        <p className="empty">
          <span className="empty-illustration" aria-hidden="true">🗺️</span>
          Henüz oda/dolap tanımı yok.
        </p>
      )}
    </div>
  )
}



// ═══════════════════════════════════════════════════════════════
// 6) Pano istatistikleri (harici kütüphanesiz CSS grafikler)
// ═══════════════════════════════════════════════════════════════
export type Stats = {
  totals: Record<string, number>
  by_category: { name: string; quantity: number; items: number }[]
  most_assigned: { name: string; count: number }[]
  monthly_movements: { month: string; count: number }[]
}

function Bars({ rows, unit }: { rows: { label: string; value: number }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  if (rows.length === 0) return <p className="empty chart-empty">Veri yok.</p>
  return (
    <div className="bars">
      {rows.map((r) => (
        <div key={r.label} className="bar-row">
          <span className="bar-label" title={r.label}>{r.label}</span>
          <span className="bar-track">
            <span className="bar-fill" style={{ width: `${Math.round((r.value / max) * 100)}%` }}>
              <em>{r.value} {unit}</em>
            </span>
          </span>
        </div>
      ))}
    </div>
  )
}

export function StatsBoard({ request, motion }: { request: Request; motion: boolean }) {
  const [stats, setStats] = useState<Stats | null>(null)
  useEffect(() => {
    void request('/api/v1/stats/overview').then(setStats).catch(() => setStats(null))
  }, [request])

  if (!stats) {
    return <p className="empty"><span className="empty-illustration" aria-hidden="true">📊</span>İstatistikler yüklenemedi.</p>
  }
  const t = stats.totals
  const monthNames = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']
  const monthLabel = (m: string) => {
    const [y, mo] = m.split('-')
    return `${monthNames[Number(mo) - 1] ?? mo} ${String(y).slice(2)}`
  }

  return (
    <div className="stats-board">
      <Reveal motion={motion}>
        <section className="stats-grid">
          <article className="stat-card accent"><span>TOPLAM VARLIK</span><strong>{t.items}</strong><small>{t.quantity} adet</small></article>
          <article className="stat-card"><span>AKTİF ZİMMET</span><strong>{t.active_loans}</strong><small>üyede</small></article>
          <article className="stat-card"><span>ÜYE</span><strong>{t.members}</strong><small>aktif</small></article>
          <article className="stat-card warning"><span>DÜŞÜK STOK</span><strong>{t.low_stock}</strong><small>minimum altı</small></article>
          <article className="stat-card"><span>BEKLEYEN TALEP</span><strong>{t.pending_loans}</strong><small>onay bekliyor</small></article>
          <article className="stat-card danger"><span>AÇIK ARIZA</span><strong>{t.open_maintenance}</strong><small>bakımda</small></article>
        </section>
      </Reveal>

      <Reveal motion={motion}>
        <div className="panel">
          <div className="panel-head"><div><h2>Kategori dağılımı</h2><p className="muted">Hangi kategoride kaç adet var</p></div></div>
          <Bars
            unit="adet"
            rows={stats.by_category.map((c) => ({ label: c.name, value: c.quantity }))}
          />
        </div>
      </Reveal>

      <Reveal motion={motion}>
        <div className="panel">
          <div className="panel-head"><div><h2>En çok zimmetlenenler</h2><p className="muted">En çok talep edilen ekipman</p></div></div>
          <Bars
            unit="kez"
            rows={stats.most_assigned.map((a) => ({ label: a.name, value: a.count }))}
          />
        </div>
      </Reveal>

      <Reveal motion={motion}>
        <div className="panel">
          <div className="panel-head"><div><h2>Aylık stok hareketi</h2><p className="muted">Giriş + çıkış sayısı</p></div></div>
          <Bars
            unit="işlem"
            rows={stats.monthly_movements.map((m) => ({ label: monthLabel(m.month), value: m.count }))}
          />
        </div>
      </Reveal>
    </div>
  )
}

