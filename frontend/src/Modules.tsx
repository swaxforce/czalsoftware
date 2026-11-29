import { useEffect, useRef, useState } from 'react'
import { useCountdown, usePolling, useReveal, useBrowserNotifications, useSwipeDismiss } from './hooks'
import type { AskConfirmFn, AskFormFn } from './Dialogs'
import {
  CHAT_SEEN_EVENT, baselineChatSeen, freshIds, markChatSeen, parseStamp, readChatSeenAt,
} from './chatSeen'
import { Icon } from './ui/Icon'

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
// 2) Kısa ömürlü sohbet (her pazartesi temizlenir) — kulüp + ekipler
// ═══════════════════════════════════════════════════════════════

/**
 * Sohbetin sıfırlanacağı an: sıradaki pazartesi 00:00 (YEREL saat).
 * Backend UTC ile çalışır; sunucudan veri gelene kadar (offline / ilk
 * açılış) gösterecek yaklaşık bir hedef. Gerçek hedef `expires_in` ile
 * gelir ve bir sonraki adımda bunu ezer.
 */
export function defaultChatResetAt(from: Date = new Date()): number {
  const d = new Date(from)
  d.setHours(0, 0, 0, 0)
  const weekday = d.getDay() // 0 = pazar ... 1 = pazartesi
  // `|| 7`: bugün PAZARTESİ ise sıfırlama bu sabah 00:00'da oldu; hedef
  // "bugün" değil BİR SONRAKİ pazartesi olmalı (yoksa sayaç 0'da
  // takılı kalırdı).
  const daysUntilMonday = ((1 - weekday) + 7) % 7 || 7
  d.setDate(d.getDate() + daysUntilMonday)
  return d.getTime()
}

export type ChatMessage = {
  id: number; user_id: number; user_name: string; user_role: string
  content: string; scope: string; team_id: number | null
  created_at: string; expires_in: number
  // ── Sabitleme / düzenleme ──
  pinned: boolean; pinned_until: string | null; edited: boolean
  can_modify: boolean; can_pin: boolean
}
type ChatRoom = {
  team_id: number | null; name: string
  member_count: number; message_count: number; last_message_at: string | null
  pinned_count: number
  /** Kullanıcı bu odaya girebilir mi (üyelik kontrolü). */
  can_access: boolean
  /** Kullanıcı bu ekibin üyesi mi. */
  is_member: boolean
}

/** Kişiyle konuşma özeti (GET /chat/private/conversations). */
type PrivateConversation = {
  user_id: number; user_name: string; user_role: string
  avatar_url: string | null
  last_message: string; last_at: string | null
  unread_count: number; last_read_at: string | null
}
/** Özel mesaj satırı (GET/POST /chat/private/{id}). */
type PrivateMessage = {
  id: number; sender_id: number; recipient_id: number
  content: string; created_at: string; read_at: string | null
  is_mine: boolean; sender_name: string; sender_role: string
}
/** Üye dizininden gelen kişi satırı (yeni konuşma başlatmak için). */
type DirectoryUser = {
  id: number; full_name?: string; role?: string; avatar_url?: string | null
}

/**
 * Sabitleme süreleri. Kullanıcı "2 hafta / 1 ay / 2 ay" gibi hazır
 * seçenekler görür; `null` = sabitlemeyi kaldır.
 *
 * `unlimited`: sunucuya `days` DEĞİL çok ileri bir bitiş tarihi gider.
 * Neden: backend `days` alanına 365 gün üst sınırı koyar (kötü niyetli
 * ya da hatalı büyük değerleri kesmek için); `pinned_until` ise serbesttir
 * ve gelecekte olduğu sürece kabul edilir. 9999-12-31 pratikte "sonsuz"
 * demektir — haftalık süpürmede `pinned_until > now` olduğu için mesaj
 * her hafta korunur, kullanıcı "Sınırsız" seçtiğini görür.
 */
export const PIN_PRESETS: { label: string; days: number | null; unlimited?: boolean }[] = [
  { label: 'Sabitlemeyi kaldır', days: null },
  { label: '2 hafta', days: 14 },
  { label: '1 ay', days: 30 },
  { label: '2 ay', days: 60 },
  { label: '3 ay', days: 90 },
  { label: 'Sınırsız', days: null, unlimited: true },
]

/** Özel sohbette tutulan mesaj sayısı (backend `PRIVATE_DIALOG_LIMIT` ile aynı). */
export const OZEL_SINIR = 200
/** Bu sayının üstünde arayüz üstte uyarı şeridi gösterir. */
export const OZEL_UYARI_ESIGI = 180

export function ChatWidget({ request, me, staff, askConfirm, openSignal = 0, onUnread }: {
  request: Request; me: any; staff: boolean; askConfirm: AskConfirmFn
  /** Değiştiğinde sohbet çekmecesi AÇILIR (menüden "Sohbet" girdisi için). */
  openSignal?: number
  /** Okunmamış sayısı değiştiğinde bildirilir (menü rozeti için). */
  onUnread?: (n: number) => void
}) {
  const [open, setOpen] = useState(false)
  // TAM EKRAN modu. Kullanıcı menüdeki "Sohbet" girdisine tıklayınca sohbet
  // AÇILIR ve ekranı kaplar: 350px'lik köşe kutusu mesaj okumak için yetersiz
  // kalıyordu. `is-fullscreen` sınıfı CSS'te `inset: 0` uygular; düğme
  // (⛶) kullanıcı isterse küçük kutuya geri döndürür.
  const [fullscreen, setFullscreen] = useState(false)
  // Menüden "Sohbet" seçildiğinde `openSignal` artar; artışı izleyip açılır.
  const lastSignal = useRef(openSignal)
  useEffect(() => {
    if (openSignal !== lastSignal.current) {
      lastSignal.current = openSignal
      // Menüden gelen açılış her zaman tam ekran: kullanıcı bu yolu
      // "sohbeti okuyayım" diye seçiyor, kutu modu değil.
      setFullscreen(true)
      setOpen(true)
    }
  }, [openSignal])
  const [rooms, setRooms] = useState<ChatRoom[]>([])
  const [roomId, setRoomId] = useState<number | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Okunmamışlar KİMLİKLE tutulur: her 20 sn'lik yoklamada aynı mesaj yeniden
  // sayılıp sayaç şişmez (eskiden `setUnread(n => n + fresh.length)` ile
  // binlerce olabiliyordu). Böylece rozet gerçek sayıyı gösterir.
  const [unreadIds, setUnreadIds] = useState<number[]>([])
  // ── Özel sohbet (kişiler arası DM) ──
  // Sekme: kulüp/ekip odaları mı, kişiler arası özel konuşma mı.
  const [sekme, setSekme] = useState<'kulup' | 'ozel'>('kulup')
  /** Konuşma listesi: son mesaj + okunmamış sayısı (sunucudan). */
  const [convs, setConvs] = useState<PrivateConversation[]>([])
  /** Üye dizini: henüz mesajlaşılmamış kişilerle yeni konuşma başlatmak için. */
  const [kisiler, setKisiler] = useState<DirectoryUser[]>([])
  /** Açık olan karşı taraf (null => kişi listesi görünür). */
  const [aktif, setAktif] = useState<{ id: number; name: string } | null>(null)
  const [ozelMesajlar, setOzelMesajlar] = useState<PrivateMessage[]>([])
  const [ozelTaslak, setOzelTaslak] = useState('')
  /** Özel sohbet okunmamış toplamı (rozet = kulüp + özel). */
  const ozelOkunmamis = convs.reduce((n, c) => n + c.unread_count, 0)
  const unread = unreadIds.length + ozelOkunmamis
  // Okunmamış sayısı menüye bildirilir (menüdeki "Sohbet" rozeti için).
  useEffect(() => { onUnread?.(unread) }, [unread, onUnread])
  // İlk açılışta geçmiş mesajlar okunmuş sayılır (eskiden 0'dan başlıyordu ve
  // rozet hiç sıfırlanmıyordu).
  const seenAt = useRef(readChatSeenAt(Date.now(), me?.id))
  // "Siteye girince eski mesaj yeni gibi görünüyor" şikâyetinin kaynağı:
  // kalıcı `chat_seen_at` işareti dün kalmışsa aradaki tüm mesajlar yeni
  // sayılıyor. `baselined` bir kez true olduğunda, o an var olan mesajların
  // tamamı okunmuş işaretlenir (baselineChatSeen) ve bundan sonra yalnızca
  // o andan sonra gelenler sayılır.
  const baselined = useRef(false)
  // Geri sayım hedefi SUNUCUDAN gelir (`expires_in`): backend mesajları her
  // pazartesi 00:00'da (UTC) siliyor. ÖNEMLİ: hedef her render'da yeniden
  // hesaplanırsa sayaç hiç azalmaz — çünkü `Date.now() + 7gün` her render'da
  // ileri kayar. Bu yüzden yalnızca mesaj listesi değiştiğinde güncellenir
  // ve hedef `Date.now()` tabanlı KALICI bir zamana çevrilir.
  const [resetAt, setResetAt] = useState<number>(() => defaultChatResetAt())
  useEffect(() => {
    const seconds = messages[0]?.expires_in
    if (typeof seconds === 'number' && seconds > 0) {
      setResetAt(Date.now() + seconds * 1000)
    }
  }, [messages])
  const nextRoom = useCountdown(resetAt)
  // Mobilde çekmece: sağa doğru çekince kapanır (dokunmatikte tek elle kullanım).
  const drawer = useSwipeDismiss(() => setOpen(false), { direction: 1 })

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
      if (markRead) {
        // Panel açıkken okunanlar "görüldü" sayılır. Ortak işaret (chatSeen)
        // sayesinde üst bardaki bildirim zili de aynı anda sıfırlanır.
        setUnreadIds([])
        baselined.current = true
        seenAt.current = markChatSeen(Date.now(), me?.id)
      } else if (!baselined.current) {
        // SAYFA AÇILIŞI: o an var olan mesajların tamamı geçmiştir. Kalıcı
        // `chat_seen_at` işareti dün kalmış olsa bile eski mesaj "yeni" gibi
        // sayılmasın diye burada başlangıç noktası sabitleniyor.
        baselined.current = true
        seenAt.current = baselineChatSeen(list, me?.id)
        setUnreadIds([])
      } else {
        // Kapalıyken gelen mesajlar kimliğe göre eklenir: aynı mesaj her
        // yoklamada yeniden sayılmaz, sayaç gerçek sayıyı gösterir.
        setUnreadIds((prev) => Array.from(new Set([...prev, ...freshIds(list, me?.id, seenAt.current)])))
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sohbet yüklenemedi.')
    }
  }

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- yalnızca açılışta bir kez yükle
  useEffect(() => { void loadRooms() }, [])

  // ── Özel sohbet fonksiyonları ────────────────────────────────────────
  async function loadConvs() {
    try {
      const data = await request('/api/v1/chat/private/conversations')
      setConvs(Array.isArray(data) ? data : [])
    } catch { /* özel sohbet kapalıysa sessiz geç */ }
  }

  /** Üye dizini (yeni konuşma başlatılacak kişiler). */
  async function loadKisiler() {
    try {
      const data = await request('/api/v1/auth/directory')
      setKisiler(Array.isArray(data) ? data : [])
    } catch { setKisiler([]) }
  }

  /**
   * Kişiyle konuşma penceresini açar/yeniler.
   * `okunduIsaretle=false` iken yalnızca çeker: kapalıyken yapılan yoklamada
   * rozet düşmez (kullanıcı mesajı AÇIP göredin düşer).
   */
  async function loadOzelThread(userId: number, okunduIsaretle = true) {
    try {
      const data = await request(`/api/v1/chat/private/${userId}`)
      setOzelMesajlar(Array.isArray(data) ? data : [])
      if (okunduIsaretle) void loadConvs() // okundu işareti sunucuda doldu → listeyi tazele
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Konuşma yüklenemedi.')
    }
  }

  /** Kişi listesi + mevcut konuşmaları birleştirip sıralar. */
  function ozelKisiler(): Array<{
    id: number; name: string; role: string
    conv: PrivateConversation | null
  }> {
    const convByUser = new Map(convs.map((c) => [c.user_id, c]))
    const rows: Array<{ id: number; name: string; role: string; conv: PrivateConversation | null }> = []
    // Önce mevcut konuşmalar (son mesaja göre, en yeni üstte).
    const sirali = [...convs].sort((a, b) =>
      String(b.last_at ?? '').localeCompare(String(a.last_at ?? '')))
    for (const c of sirali) {
      if (c.user_id !== me?.id) {
        rows.push({ id: c.user_id, name: c.user_name, role: c.user_role, conv: c })
      }
    }
    // Henüz mesajlaşılmamış kişiler (dizinden).
    for (const u of kisiler) {
      if (u.id === me?.id || convByUser.has(u.id)) continue
      rows.push({ id: u.id, name: u.full_name || `Üye #${u.id}`, role: u.role || 'junior', conv: null })
    }
    return rows
  }

  function kisiAc(id: number, name: string) {
    setAktif({ id, name })
    setOzelMesajlar([])
    void loadOzelThread(id)
  }

  async function ozelGonder(event: React.FormEvent) {
    event.preventDefault()
    const text = ozelTaslak.trim()
    if (!text || !aktif) return
    setBusy(true)
    setError('')
    try {
      await request(`/api/v1/chat/private/${aktif.id}`, {
        method: 'POST',
        body: JSON.stringify({ content: text }),
      })
      setOzelTaslak('')
      await loadOzelThread(aktif.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mesaj gönderilemedi.')
    } finally {
      setBusy(false)
    }
  }

  /**
   * Uyarı şeridindeki "Şimdi temizle": bu kişiyle diyaloğun TÜMÜNÜ siler.
   * Özel sohbette sabitleme yoktur; yani silinen her şeyin geri dönüşü
   * yoktur — bu yüzden onay sorulur.
   */
  async function diyaloguTemizle() {
    if (!aktif) return
    const ok = await askConfirm({
      title: 'Konuşma temizlensin mi?',
      body: `“${aktif.name}” ile aranızdaki tüm mesajlar kalıcı olarak silinecek. Bu işlem geri alınamaz.`,
      tone: 'danger',
      confirmText: 'Tümünü sil',
    })
    if (!ok) return
    try {
      await request(`/api/v1/chat/private/${aktif.id}`, { method: 'DELETE' })
      setOzelMesajlar([])
      await loadConvs()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Konuşma silinemedi.')
    }
  }
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- roomId/open değişince yükle; loadMessages her render'da yeniden oluşur
  useEffect(() => { void loadMessages(roomId, open) }, [roomId, open])
  // Kapalıyken de 20 sn'de bir yeni mesaj var mı diye bak.
  usePolling(() => loadMessages(roomId, false), 20000, !open && !!me)

  // ── Özel sohbet yükleme/yoklama ──
  // Açılışta konuşma listesi + üye dizini bir kez çekilir (rozet için).
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- yalnızca açılışta bir kez
  useEffect(() => { void loadConvs(); void loadKisiler() }, [])
  // Konuşma listesi her 20 sn'de bir tazelenir: kapalıyken gelen özel
  // mesajın rozeti canlı güncellenir (okundu işareti SUNUCUDA durur,
  // buradan çekmek okumaz).
  usePolling(loadConvs, 20000, !!me)
  // Açık pencere yenilenir; `okunduIsaretle=false`: yoklama mesajı
  // kullanıcı görmeden okundu saymaz.
  usePolling(
    () => { if (aktif) void loadOzelThread(aktif.id, false) },
    15000,
    open && sekme === 'ozel' && !!aktif,
  )

  // Yeni mesaj geldiğinde tarayıcı bildirimi (izin verilmişse ve panel kapalıyken).
  const { permission, notify } = useBrowserNotifications()
  // "En son bildirilen" ZAMANI ayrı tutulur: eskiden seenAt ilerletiliyordu ve
  // aynı değişken rozeti de sıfırladığı için sayaç bozuk görünüyordu.
  const notifiedUntil = useRef(seenAt.current)
  useEffect(() => {
    if (permission !== 'granted' || open) return
    const latest = messages[messages.length - 1]
    if (!latest || latest.user_id === me?.id) return
    const stamp = parseStamp(latest.created_at)
    if (stamp <= notifiedUntil.current) return
    notifiedUntil.current = stamp
    notify(
      'Yeni mesaj',
      `${latest.user_name}: ${latest.content.slice(0, 80)}`,
      `chat-${latest.id}`,
    )
  }, [messages, open, permission, notify, me])

  // Bildirim zilinden (veya başka sekmeden) "okundu" bilgisi gelirse rozet de
  // anında temizlenir; iki sayaç aynı işaretten beslenir.
  useEffect(() => {
    const sync = () => {
      seenAt.current = readChatSeenAt(Date.now(), me?.id)
      setUnreadIds([])
    }
    window.addEventListener(CHAT_SEEN_EVENT, sync)
    return () => window.removeEventListener(CHAT_SEEN_EVENT, sync)
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- sync her render'da yeniden oluşur; dinleyici bir kez bağlanmalı
  }, [])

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

  // ── Düzenleme (yanlış mesaj düzeltme) ───────────────────────────────────
  const [duzenlenenId, setDuzenlenenId] = useState<number | null>(null)
  const [duzenlemeMetni, setDuzenlemeMetni] = useState('')

  async function duzenleKaydet(id: number) {
    const metin = duzenlemeMetni.trim()
    if (!metin) return
    setBusy(true)
    setError('')
    try {
      await request(`/api/v1/chat/messages/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ content: metin }),
      })
      setDuzenlenenId(null)
      setDuzenlemeMetni('')
      await loadMessages(roomId)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mesaj düzenlenemedi.')
    } finally {
      setBusy(false)
    }
  }

  // ── Silme ──────────────────────────────────────────────────────────────
  async function sil(id: number) {
    const ok = await askConfirm({
      title: 'Mesaj silinsin mi?',
      body: 'Bu mesaj kalıcı olarak silinecek. Emin misin?',
      tone: 'danger',
      confirmText: 'Sil',
    })
    if (!ok) return
    try {
      await request(`/api/v1/chat/messages/${id}`, { method: 'DELETE' })
      await loadMessages(roomId)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mesaj silinemedi.')
    }
  }

  // ── Sabitleme ──────────────────────────────────────────────────────────
  // `null` = sabitlemeyi kaldır, sayı = o kadar gün sabit kal.
  // `unlimited` = 9999'a kadar bitiş tarihi (sonsuz sabitleme).
  async function sabitle(id: number, days: number | null, unlimited = false) {
    try {
      const govde = unlimited
        ? { pinned_until: '9999-12-31T23:59:59Z' }
        : days === null ? {} : { days }
      await request(`/api/v1/chat/messages/${id}/pin`, {
        method: 'POST',
        body: JSON.stringify(govde),
      })
      await Promise.all([loadMessages(roomId), loadRooms()])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sabitleme yapılamadı.')
    }
  }

  return (
    <>
      {/* Sağ altta yüzen buton */}
      <button
        className={`chat-fab ${open ? 'is-open' : ''}`}
        onClick={() => {
          // Açarken okundu sayılır: rozet ve bildirim zili birlikte sıfırlanır.
          if (!open) { setUnreadIds([]); seenAt.current = markChatSeen(Date.now(), me?.id) }
          // Yüzen buton KÜÇÜK kutu modunu açar; tam ekran yalnızca menüden
          // (veya ⛶ düğmesinden) seçilir — her açılışta ekranı kaplamasın.
          if (open) setFullscreen(false)
          setOpen((v) => !v)
        }}
        aria-label="Sohbet"
        title={unread ? `${unread} yeni mesaj` : 'Sohbet'}
      >
        {open ? <Icon name="close" size={20} /> : <Icon name="chat" size={20} />}
        {unread > 0 && !open && <span className="chat-badge">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <>
          {/* Mobilde karartma: dışına dokununca çekmece kapanır (masaüstünde gizli). */}
          <div className="chat-backdrop" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            className={`chat-panel is-open ${fullscreen ? 'is-fullscreen' : ''}`}
            role="dialog"
            aria-label="Kulüp sohbeti"
            aria-modal={fullscreen || undefined}
            style={drawer.style}
            {...drawer.handlers}
          >
            <header className="chat-head">
              <div>
                <strong>Sohbet</strong>
                <small>Sohbet {nextRoom} sonra (pazartesi) temizlenir</small>
              </div>
              <div className="chat-head-actions">
                {staff && (
                  <button
                    className="chat-clear"
                    title="Sohbeti temizle"
                    aria-label="Sohbeti temizle"
                    onClick={async () => {
                      const ok = await askConfirm({
                        title: 'Sohbet temizlensin mi?',
                        body: 'Bu odadaki mesajlar silinir; diğer odalar etkilenmez.',
                        tone: 'danger',
                        confirmText: 'Temizle',
                      })
                      if (!ok) return
                      await request(
                        `/api/v1/chat/messages${roomId === null ? '' : `?team_id=${roomId}`}`,
                        { method: 'DELETE' },
                      )
                      await loadMessages(roomId)
                    }}
                  ><Icon name="eraser" /></button>
                )}
                <button
                    className="chat-expand"
                    onClick={() => setFullscreen((v) => !v)}
                    aria-label={fullscreen ? 'Sohbeti küçült' : 'Sohbeti tam ekran yap'}
                    title={fullscreen ? 'Küçült' : 'Tam ekran'}
                  >
                    {/* Emoji DEĞİL: `⛶`/`🗗` Android'de boş kutu olarak
                        çiziliyordu ("küçültme ikonu bozuk"). CSS ikonu
                        her cihazda aynı görünür. */}
                    <span className={`ico-corners ${fullscreen ? 'is-min' : ''}`} aria-hidden="true" />
                  </button>
                {/* Mobilde çekmeceyi kapatma: sağa kaydırmaya ek olarak tek dokunuş. */}
                <button
                  className="chat-close"
                  onClick={() => setOpen(false)}
                  aria-label="Sohbeti kapat"
                  title="Kapat"
                ><Icon name="close" /></button>
              </div>
            </header>

          {/* Sekmeler: kulüp/ekip odaları ↔ kişiler arası özel sohbet. */}
          <div className="chat-tabs" role="tablist" aria-label="Sohbet türü">
            <button
              role="tab"
              aria-selected={sekme === 'kulup'}
              className={sekme === 'kulup' ? 'selected' : ''}
              onClick={() => { setSekme('kulup'); setAktif(null) }}
            >Kulüp</button>
            <button
              role="tab"
              aria-selected={sekme === 'ozel'}
              className={sekme === 'ozel' ? 'selected' : ''}
              onClick={() => setSekme('ozel')}
            >
              Özel
              {ozelOkunmamis > 0 && (
                <span className="tab-badge">{ozelOkunmamis > 9 ? '9+' : ozelOkunmamis}</span>
              )}
            </button>
          </div>

          {sekme === 'kulup' && (<>
          <div className="chat-rooms">
            {rooms.map((r) => (
              <button
                key={r.team_id ?? 'club'}
                className={roomId === r.team_id ? 'selected' : ''}
                // Üye olmayan odaya TIKLANAMAZ: sunucu 403 dönecek, burada
                // erken duruyoruz ki kullanıcı boş ekranla karşılaşmasın.
                disabled={!r.can_access}
                title={r.can_access
                  ? (r.is_member ? 'Ekip sohbeti' : 'Ekip sohbeti (hoca gözetiminde)')
                  : 'Bu ekibe üye olmalısın'}
                onClick={() => setRoomId(r.team_id)}
              >
                {r.name}
                {r.pinned_count > 0 && <span className="pin-chip" title="Sabitli mesaj"><Icon name="pin" size={12} />{r.pinned_count}</span>}
                <em>{r.can_access ? r.message_count : <Icon name="lock" size={12} />}</em>
              </button>
            ))}
            {rooms.length === 0 && <p className="hint">Sohbet odası yüklenemedi.</p>}
          </div>

          <div className="chat-log">
            {messages.length === 0 ? (
              <p className="empty chat-empty">
                <span className="empty-illustration" aria-hidden="true"><Icon name="chat" size={18} /></span>
                Henüz mesaj yok. İlk mesajı sen yaz!
              </p>
            ) : messages.map((m) => (
              <div
                key={m.id}
                className={`chat-msg ${m.user_id === me?.id ? 'mine' : ''} ${m.pinned ? 'is-pinned' : ''}`}
              >
                <span className="avatar tiny">{initialsOf(m.user_name)}</span>
                <div className="chat-msg-body">
                  <small>
                    <b>{m.user_name}</b>{' '}
                    <em className={`role-badge ${m.user_role}`}>{roleName(m.user_role)}</em>{' '}
                    {new Date(m.created_at).toLocaleTimeString('tr-TR', {
                      hour: '2-digit', minute: '2-digit',
                    })}
                    {m.edited && <span className="msg-edited" title="Düzenlendi">· düzenlendi</span>}
                  </small>

                  {m.pinned && (
                    <span className="msg-pin" title={
                      m.pinned_until
                        ? `${new Date(m.pinned_until).toLocaleDateString('tr-TR')} tarihine kadar sabit`
                        : 'Sabitlendi'
                    }>Sabit</span>
                  )}

                  {duzenlenenId === m.id ? (
                    <div className="msg-edit">
                      <textarea
                        value={duzenlemeMetni}
                        onChange={(e) => setDuzenlemeMetni(e.target.value)}
                        maxLength={500}
                        rows={2}
                        autoFocus
                      />
                      <div className="msg-edit-actions">
                        <button
                          className="primary-button small"
                          disabled={busy || !duzenlemeMetni.trim()}
                          onClick={() => duzenleKaydet(m.id)}
                        >Kaydet</button>
                        <button
                          className="ghost-button small"
                          onClick={() => { setDuzenlenenId(null); setDuzenlemeMetni('') }}
                        >Vazgeç</button>
                      </div>
                    </div>
                  ) : (
                    <p>{m.content}</p>
                  )}

                  {/* Düzenle / sil / sabitle — yalnızca sunucu yetki verdiyse. */}
                  {m.can_modify && duzenlenenId !== m.id && (
                    <div className="msg-actions">
                      <button
                        title="Düzelt"
                        aria-label="Mesajı düzenle"
                        onClick={() => {
                          setDuzenlenenId(m.id)
                          setDuzenlemeMetni(m.content)
                        }}
                      ><Icon name="edit" size={14} /></button>
                      <button
                        title="Sil"
                        aria-label="Mesajı sil"
                        onClick={() => sil(m.id)}
                      ><Icon name="trash" size={14} /></button>
                      {m.can_pin && (
                        <details className="pin-menu">
                          <summary title="Sabitle" aria-label={m.pinned ? 'Sabitleme seçenekleri (sabitli)' : 'Sabitle'}><Icon name={m.pinned ? 'pin' : 'attach'} size={14} /></summary>
                          <div className="pin-options">
                            {PIN_PRESETS.map((p) => (
                              <button
                                key={p.label}
                                onClick={() => sabitle(m.id, p.days, p.unlimited)}
                              >{p.label}</button>
                            ))}
                          </div>
                        </details>
                      )}
                    </div>
                  )}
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
            <button className="primary-button" disabled={busy || !draft.trim()} aria-label="Gönder"><Icon name="send" /></button>
          </form>
          </>)}

          {/* ── Özel sohbet: kişi listesi ↔ konuşma ─────────────────── */}
          {sekme === 'ozel' && (
            !aktif ? (
              // Kişi listesi: önce mevcut konuşmalar, sonra dizindeki üyeler.
              <div className="ozel-kisiler">
                {ozelKisiler().length === 0 ? (
                  <p className="hint">Henüz kimse yok. Üye eklenince burada görünür.</p>
                ) : ozelKisiler().map((k) => (
                  <button
                    key={k.id}
                    className="ozel-kisi"
                    onClick={() => kisiAc(k.id, k.name)}
                  >
                    <span className="avatar tiny">{initialsOf(k.name)}</span>
                    <span className="ozel-kisi-govde">
                      <strong>{k.name}</strong>
                      <small>
                        {k.conv
                          ? (k.conv.last_message || 'Mesaj yok')
                          : `Yeni konuşma · ${roleName(k.role)}`}
                      </small>
                    </span>
                    {k.conv && k.conv.unread_count > 0 && (
                      <span className="tab-badge">{k.conv.unread_count > 9 ? '9+' : k.conv.unread_count}</span>
                    )}
                  </button>
                ))}
              </div>
            ) : (
              <>
                <div className="ozel-baslik">
                  <button
                    className="ghost-button small"
                    onClick={() => { setAktif(null); setOzelMesajlar([]); void loadConvs() }}
                    aria-label="Kişi listesine dön"
                  >←</button>
                  <strong>{aktif.name}</strong>
                  <small>Sadece siz ikiniz görür</small>
                </div>
                {/* Mesaj sayısı sınıra yaklaşınca üstte küçük uyarı.
                    Kullanıcı isterse diyaloğu baştan temizleyebilir;
                    sınır aşılırsa en eskiler sunucuda otomatik silinir. */}
                {ozelMesajlar.length >= OZEL_UYARI_ESIGI && (
                  <div className="ozel-uyari" role="status">
                    <span>
                      Bu konuşmada <b>{ozelMesajlar.length}</b> mesaj var
                      (sınır <b>{OZEL_SINIR}</b>). Sınır dolunca en eskiler
                      otomatik silinir — istersen şimdi temizleyebilirsin.
                    </span>
                    <button
                      className="ghost-button small"
                      disabled={busy}
                      onClick={() => void diyaloguTemizle()}
                    >Şimdi temizle</button>
                  </div>
                )}
                <div className="chat-log">
                  {ozelMesajlar.length === 0 ? (
                    <p className="empty chat-empty">
                      <span className="empty-illustration" aria-hidden="true"><Icon name="lock" size={18} /></span>
                      Henüz mesaj yok. İlk mesajı sen yaz!
                    </p>
                  ) : ozelMesajlar.map((m) => (
                    <div key={m.id} className={`chat-msg ${m.is_mine ? 'mine' : ''}`}>
                      {!m.is_mine && <span className="avatar tiny">{initialsOf(m.sender_name)}</span>}
                      <div className="chat-msg-body">
                        <small>
                          <b>{m.is_mine ? 'Sen' : m.sender_name}</b>{' '}
                          <em className={`role-badge ${m.sender_role}`}>{roleName(m.sender_role)}</em>{' '}
                          {new Date(m.created_at).toLocaleTimeString('tr-TR', {
                            hour: '2-digit', minute: '2-digit',
                          })}
                        </small>
                        <p>{m.content}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <form className="chat-input" onSubmit={ozelGonder}>
                  <input
                    value={ozelTaslak}
                    onChange={(e) => setOzelTaslak(e.target.value)}
                    placeholder={`${aktif.name} kişisine yaz…`}
                    maxLength={500}
                  />
                  <button className="primary-button" disabled={busy || !ozelTaslak.trim()} aria-label="Gönder"><Icon name="send" /></button>
                </form>
              </>
            )
          )}
          {error && <p className="chat-error">{error}</p>}
          </div>
        </>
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
  pending: { label: 'Bekliyor' },
  approved: { label: 'Onaylandı' },
  rejected: { label: 'Reddedildi' },
  cancelled: { label: 'İptal' },
}

export function LoansPanel({ request, staff, me, motion, askForm, askConfirm, setNotice, setError }: {
  request: Request; staff: boolean; me: any; motion: boolean
  askForm: AskFormFn; askConfirm: AskConfirmFn
  setNotice: (m: string) => void; setError: (m: string) => void
}) {
  const [loans, setLoans] = useState<Loan[]>([])
  const [items, setItems] = useState<any[]>([])
  const [filter, setFilter] = useState<'all' | Loan['status']>('all')
  const [itemQuery, setItemQuery] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)

  async function load() {
    try {
      setLoans(await request('/api/v1/loans'))
    } catch { setLoans([]) }
  }
  /** Ürün listesi HER rol için gerekli: üye stoktan talep oluşturuyor.
   *  (Önceden yalnızca staff için çekiliyordu; üye her zaman "talep edilebilir
   *   ürün yok" görüyordu ve hiç talepte bulunamıyordu.) */
  async function loadItems() {
    try { setItems(await request('/api/v1/items?limit=200')) } catch { setItems([]) }
  }
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- yalnızca açılışta bir kez yükle
  useEffect(() => { void load() }, [])
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- yalnızca açılışta bir kez yükle
  useEffect(() => { void loadItems() }, [])

  async function act(id: number, action: 'approve' | 'reject', userName: string) {
    const values = await askForm({
      title: action === 'approve' ? 'Talebi onayla' : 'Talebi reddet',
      body: action === 'approve'
        ? `${userName} · Onaylanınca stok düşer ve zimmet kaydı oluşur.`
        : `${userName} · Reddedilen talep stok ve zimmeti değiştirmez.`,
      fields: [{
        name: 'note',
        label: 'Not (isteğe bağlı)',
        placeholder: action === 'approve' ? 'Kulüp içi kullanım' : 'Stok uygun değil',
        hint: 'Talep kartında görünür.',
      }],
      confirmText: action === 'approve' ? 'Onayla' : 'Reddet',
      tone: action === 'approve' ? 'default' : 'danger',
    })
    if (values === null) return
    const note = values.note.trim()
    try {
      await request(`/api/v1/loans/${id}/${action}`, {
        method: 'POST', body: JSON.stringify({ note: note || null }),
      })
      setNotice(action === 'approve' ? 'Talep onaylandı, zimmet oluşturuldu' : 'Talep reddedildi.')
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'İşlem başarısız.')
    }
  }

  /** Üye stoktan talep oluşturur: adet + gerekçe tek pencerede sorulur. */
  async function requestLoan(item: any) {
    const values = await askForm({
      title: `${item.name} için ödünç talebi`,
      body: `Stokta ${item.quantity} adet var. Yetkili onaylayınca üzerine zimmetlenir.`,
      confirmText: 'Talebi gönder',
      fields: [
        { name: 'quantity', label: 'Kaç adet?', type: 'number', min: 1, max: item.quantity, defaultValue: '1' },
        {
          name: 'reason', label: 'Ne için kullanacaksın?', required: true,
          placeholder: 'örn. kulüp projesi / ders sunumu',
          hint: 'Onaylayan yetkili bu gerekçeyi görür.',
        },
      ],
    })
    if (values === null) return
    const quantity = Number(values.quantity || '1')
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > item.quantity) {
      setError(`1 ile ${item.quantity} arasında bir adet gir.`)
      return
    }
    setBusyId(item.id)
    try {
      await request('/api/v1/loans', {
        method: 'POST',
        body: JSON.stringify({ item_id: item.id, quantity, reason: values.reason.trim() }),
      })
      setNotice('Talebin gönderildi! Yetkili onayladığında zimmetlenir.')
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Talep gönderilemedi.')
    } finally {
      setBusyId(null)
    }
  }

  /** Bekleyen talebi geri çeker (stok/zimmet değişmez). */
  async function cancelLoan(loan: Loan) {
    const ok = await askConfirm({
      title: 'Talep iptal edilsin mi?',
      body: `“${loan.item_name} × ${loan.quantity}” talebi iptal edilecek. Dilediğin zaman yeniden talep açabilirsin.`,
      tone: 'danger',
      confirmText: 'Talebi iptal et',
    })
    if (!ok) return
    try {
      await request(`/api/v1/loans/${loan.id}/cancel`, { method: 'POST' })
      setNotice('Talebin iptal edildi.')
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'İptal edilemedi.')
    }
  }

  const shown = filter === 'all' ? loans : loans.filter((l) => l.status === filter)
  const pending = loans.filter((l) => l.status === 'pending').length
  const myPending = loans.filter((l) => l.status === 'pending' && l.user_id === me?.id).length
  const query = itemQuery.trim().toLocaleLowerCase('tr-TR')
  const available = items
    .filter((i) => i.quantity > 0 && i.status === 'available')
    .filter((i) => !query || String(i.name).toLocaleLowerCase('tr-TR').includes(query))


  return (
    <div className="loans-page">
      <Reveal motion={motion}>
        <section className="club-hero">
          <div>
            <h1>Ödünç talepleri</h1>
            <p className="muted">
              {staff
                ? 'Üyelerin taleplerini onayla veya reddet; onaylanan talep otomatik zimmet olur.'
                : 'İhtiyacın olan ürünü iste; yetkili arkadaşın onaylayınca sana zimmetlenir.'}
            </p>
          </div>
          <div className="club-counts">
            <span><b>{pending}</b> bekleyen</span>
            <span><b>{myPending}</b> senin</span>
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
                  {l.decision_note && <small className="muted">{l.decision_note}</small>}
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
                  {l.status === 'pending' && (staff || l.user_id === me?.id) && (
                    <button onClick={() => void cancelLoan(l)}>İptal</button>
                  )}
                </div>
              </article>
            ))}
            {shown.length === 0 && (
              <p className="empty">
                <span className="empty-illustration" aria-hidden="true"><Icon name="transfer" size={18} /></span>
                {loans.length === 0
                  ? 'Henüz ödünç talebi yok. Aşağıdan stoktaki ürünlerden isteyebilirsin.'
                  : 'Bu durumda talep yok.'}
              </p>
            )}
          </div>
        </div>
      </Reveal>

      {/* Stoktan talep oluşturma: üye de staff da burada talep açabilir. */}
      <Reveal motion={motion}>
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>Stoktaki ürünler</h2>
              <p className="muted">
                Talep oluşturmak için ürünün yanındaki <b>“Ödünç iste”</b> düğmesine bas.
              </p>
            </div>
            <div className="toolbar">
              <input
                placeholder="Ürün ara…"
                value={itemQuery}
                onChange={(e) => setItemQuery(e.target.value)}
                aria-label="Stokta ürün ara"
              />
              <span className="result-count"><b>{available.length}</b> ürün talep edilebilir</span>
            </div>
          </div>
          <div className="request-grid">
            {available.map((i) => (
              <article key={i.id} className="request-card">
                <div>
                  <strong>{i.name}</strong>
                  <small>{i.serial_number || 'seri no yok'} · {i.quantity} adet hazır</small>
                </div>
                <button
                  className="primary-button small"
                  disabled={busyId === i.id}
                  onClick={() => void requestLoan(i)}
                >
                  {busyId === i.id ? 'Gönderiliyor…' : 'Ödünç iste'}
                </button>
              </article>
            ))}
            {available.length === 0 && (
              <p className="empty">
                <span className="empty-illustration" aria-hidden="true"><Icon name="package" size={18} /></span>
                {items.length === 0
                  ? 'Stokta henüz ürün yok. Yetkili bir arkadaşın envantere ürün eklemesi gerekiyor.'
                  : (query ? 'Aramana uyan ürün yok.' : 'Şu an talep edilebilir stokta ürün yok.')}
              </p>
            )}
            {available.length === 0 && items.length === 0 && (
              <p className="hint">
                Ürün ekleme <b>Envanter</b> ekranındaki <b>“Ürün ekle”</b> panelinde yapılır
                (senior ve admin yetkisi). Buradan yalnızca talep oluşturulur.
              </p>
            )}
            {available.length === 0 && items.length > 0 && !query && staff && (
              <p className="hint">
                Stoktaki tüm ürünler şu an başka üyelerde görünüyor — yeni ürün eklemek için
                <b> Envanter</b> ekranındaki <b>“Ürün ekle”</b> panelini aç.
              </p>
            )}
          </div>
          <p className="hint">
            Onaylanan talep otomatik zimmete döner; stok düşer ve kayıt denetim günlüğüne işlenir.
          </p>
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
  repair: 'Onarım', preventive: 'Periyodik', inspection: 'Kontrol', cleaning: 'Temizlik',
}

export function MaintenancePanel({ request, items, staff, motion, askForm, setNotice, setError }: {
  request: Request; items: any[]; staff: boolean; motion: boolean
  askForm: AskFormFn
  setNotice: (m: string) => void; setError: (m: string) => void
}) {
  const [logs, setLogs] = useState<Maintenance[]>([])
  const [onlyOpen, setOnlyOpen] = useState(false)

  async function load() {
    try {
      setLogs(await request(`/api/v1/maintenance${onlyOpen ? '?only_open=true' : ''}`))
    } catch { setLogs([]) }
  }
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- sadece filtre değişince yeniden çek
  useEffect(() => { void load() }, [onlyOpen])

  async function openLog() {
    const values = await askForm({
      title: 'Arıza / bakım kaydı aç',
      body: 'Kayıt açıldığında ürün “bakımda” durumuna alınır ve ödünç verilemez.',
      confirmText: 'Kaydı aç',
      fields: [
        {
          name: 'item_id', label: 'Hangi ürün?', type: 'select', required: true,
          options: items.map((i) => ({
            value: String(i.id),
            label: i.serial_number ? `${i.name} · ${i.serial_number}` : i.name,
          })),
          hint: items.length === 0 ? 'Envanterde ürün yok.' : undefined,
        },
        {
          name: 'kind', label: 'Kayıt tipi', type: 'select', defaultValue: 'repair',
          options: Object.entries(kindLabels).map(([value, label]) => ({ value, label })),
        },
        {
          name: 'description', label: 'Arıza / iş açıklaması', type: 'textarea', required: true,
          placeholder: 'örn. Ekran kartı görüntü vermiyor, yedek kartla değiştirildi',
        },
        { name: 'cost', label: 'Maliyet (₺)', type: 'number', min: 0, placeholder: '0', hint: 'Opsiyonel.' },
        {
          name: 'due_date', label: 'Sonraki bakım tarihi', type: 'date',
          hint: 'Opsiyonel; yaklaşınca panelde uyarı çıkar.',
        },
      ],
    })
    if (values === null) return
    const description = values.description.trim()
    if (description.length < 3) { setError('Açıklama en az 3 karakter olmalı.'); return }
    const cost = values.cost.trim()
    try {
      await request('/api/v1/maintenance', {
        method: 'POST',
        body: JSON.stringify({
          item_id: Number(values.item_id),
          kind: values.kind || 'repair',
          description,
          cost: cost ? Number(cost) : null,
          resolved: false,
          due_date: values.due_date || null,
        }),
      })
      setNotice('Arıza kaydı açıldı; ürün “bakımda” durumuna alındı.')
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
                      Sonraki bakım: {new Date(l.next_service_at).toLocaleDateString('tr-TR')}
                    </small>
                  )}
                </div>
                <div className="row-actions">
                  <span className={`status ${l.resolved ? 'available' : 'maintenance'}`}>
                    {l.resolved ? 'Çözüldü' : 'Açık'}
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
                <span className="empty-illustration" aria-hidden="true"><Icon name="wrench" size={18} /></span>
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
// 6) Pano istatistikleri (harici kütüphanesiz CSS grafikler)
// ═══════════════════════════════════════════════════════════════
export type Stats = {
  totals: Record<string, number>
  by_category: { name: string; quantity: number; items: number }[]
  most_assigned: { name: string; count: number }[]
  monthly_movements: { month: string; count: number }[]
}

function Bars({ rows, unit, label }: { rows: { label: string; value: number }[]; unit: string; label: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  if (rows.length === 0) return <p className="empty chart-empty">Henüz kayıt yok.</p>
  // Değer çubuğun DIŞINDA, sağda: dar çubukta metin kesiliyordu.
  return (
    <ul className="bars" aria-label={label}>
      {rows.map((r) => (
        <li key={r.label} className="bar-row">
          <span className="bar-label" title={r.label}>{r.label}</span>
          <span className="bar-track" aria-hidden="true">
            <span className="bar-fill" style={{ width: `${Math.max(2, Math.round((r.value / max) * 100))}%` }} />
          </span>
          <span className="bar-value">{r.value} <small>{unit}</small></span>
        </li>
      ))}
    </ul>
  )
}

export type StatsState = { stats: Stats | null; status: 'loading' | 'ready' | 'error' }

/**
 * Özet istatistikleri TEK sefer çeker. Panel özeti sayıları ve grafikleri
 * ayrı yerlerde gösterdiği için veri yukarıda tutulur (iki istek atılmaz).
 */
export function useOverviewStats(request: Request, enabled: boolean, version = 0): StatsState {
  const [state, setState] = useState<StatsState>({ stats: null, status: 'loading' })
  useEffect(() => {
    if (!enabled) return
    let alive = true
    void request('/api/v1/stats/overview')
      .then((s: Stats) => { if (alive) setState({ stats: s, status: 'ready' }) })
      .catch(() => { if (alive) setState((prev) => ({ stats: prev.stats, status: prev.stats ? 'ready' : 'error' })) })
    return () => { alive = false }
  }, [request, enabled, version])
  return state
}

export function StatsBoard({ data, part = 'all' }: { data: StatsState; part?: 'totals' | 'charts' | 'all' }) {
  const { stats, status } = data
  // Eskiden veri gelene kadar "İstatistikler yüklenemedi." yazıyordu:
  // yükleniyor durumu ile hata durumu ayırt edilmiyordu.
  if (!stats) {
    if (status === 'loading') {
      return part === 'charts' ? null : (
        <section className="stats-grid" aria-busy="true" aria-label="Özet yükleniyor">
          {Array.from({ length: 6 }, (_, i) => <article key={i} className="stat-card skeleton-stat" />)}
        </section>
      )
    }
    return part === 'charts' ? null : (
      <p className="empty" role="status"><span className="empty-illustration" aria-hidden="true">!</span>İstatistikler yüklenemedi. Sağ üstteki “Yenile” ile tekrar dene.</p>
    )
  }
  const t = stats.totals
  const monthNames = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']
  const monthLabel = (m: string) => {
    const [y, mo] = m.split('-')
    return `${monthNames[Number(mo) - 1] ?? mo} ${String(y).slice(2)}`
  }

  return (
    <div className="stats-board">
      {part !== 'charts' && (
        <section className="stats-grid" aria-label="Özet">
          <article className="stat-card"><span>Toplam varlık</span><strong>{t.items}</strong><small>{t.quantity} adet</small></article>
          <article className="stat-card"><span>Aktif zimmet</span><strong>{t.active_loans}</strong><small>üyede</small></article>
          <article className="stat-card"><span>Üye</span><strong>{t.members}</strong><small>aktif</small></article>
          <article className={`stat-card${t.low_stock ? ' warning' : ''}`}><span>Düşük stok</span><strong>{t.low_stock}</strong><small>minimum altı</small></article>
          <article className={`stat-card${t.pending_loans ? ' accent' : ''}`}><span>Bekleyen talep</span><strong>{t.pending_loans}</strong><small>onay bekliyor</small></article>
          <article className={`stat-card${t.open_maintenance ? ' danger' : ''}`}><span>Açık arıza</span><strong>{t.open_maintenance}</strong><small>bakımda</small></article>
        </section>
      )}
      {part !== 'totals' && (
        <div className="chart-grid">
          <div className="panel">
            <div className="panel-head"><div><h2>Kategori dağılımı</h2><p className="muted">Kategori başına toplam adet</p></div></div>
            <Bars label="Kategori dağılımı" unit="adet" rows={stats.by_category.map((c) => ({ label: c.name, value: c.quantity }))} />
          </div>
          <div className="panel">
            <div className="panel-head"><div><h2>En çok zimmetlenenler</h2><p className="muted">Zimmet sayısına göre</p></div></div>
            <Bars label="En çok zimmetlenenler" unit="kez" rows={stats.most_assigned.map((a) => ({ label: a.name, value: a.count }))} />
          </div>
          <div className="panel">
            <div className="panel-head"><div><h2>Aylık stok hareketi</h2><p className="muted">Giriş + çıkış sayısı</p></div></div>
            <Bars label="Aylık stok hareketi" unit="işlem" rows={stats.monthly_movements.map((m) => ({ label: monthLabel(m.month), value: m.count }))} />
          </div>
        </div>
      )}
    </div>
  )
}

