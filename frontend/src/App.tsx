import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import './App.css'

type ItemStatus = 'available' | 'in_use' | 'maintenance' | 'retired'
type Item = { id: number; name: string; serial_number: string | null; status: ItemStatus; quantity: number; min_quantity: number }
type Category = { id: number; name: string; description: string | null }
type Assignment = { id: number; item_id: number; user_id: number; quantity: number; returned_quantity: number; returned_at: string | null }
type Publication = { id: number; title: string; summary: string; content: string | null; date: string; status?: 'draft' | 'published' | 'archived' }

type AdminTab = 'approvals' | 'announcements' | 'achievements' | 'code' | 'members' | 'users' | 'categories'

type Role = 'admin' | 'senior' | 'junior'

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'
const statusLabels: Record<ItemStatus, string> = {
  available: 'Kullanıma hazır',
  in_use: 'Zimmetli',
  maintenance: 'Bakımda',
  retired: 'Kullanım dışı',
}
const roleLabels: Record<Role, string> = {
  admin: 'Admin',
  senior: 'Senior',
  junior: 'Junior',
}
const roleHints: Record<Role, string> = {
  admin: 'Tam yetki',
  senior: 'Ekleme / düzenleme',
  junior: 'Görüntüleme',
}
const roleName = (role?: string | null) => roleLabels[(role ?? 'junior') as Role] ?? role ?? 'Junior'
const isStaff = (role?: string | null) => role === 'admin' || role === 'senior'

const fieldLabels: Record<string, string> = {
  username: 'Kullanıcı adı', email: 'E-posta', role: 'Rol', category: 'Üyelik tipi',
  team_role: 'Kulüpteki görevi', project_association: 'Proje / ekip', active: 'Aktif',
  name: 'Ad', description: 'Açıklama', grade: 'Sınıf / Bölüm', title: 'Başlık',
  summary: 'Özet', content: 'İçerik', date: 'Tarih', status: 'Durum',
  repository_url: 'Depo adresi', language: 'Dil', version: 'Sürüm', published: 'Yayında',
}

const selectOptions: Record<string, Record<string, string>> = {
  category: { student: 'Öğrenci', alumni: 'Mezun', teacher: 'Öğretmen', other: 'Diğer' },
  status: { draft: 'Taslak', published: 'Yayında', archived: 'Arşiv' },
}

function initials(value?: string | null) {
  const parts = (value ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'OX'
  return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('')
}

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('access_token'))
  const [showLogin, setShowLogin] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [capsLockOn, setCapsLockOn] = useState(false)
  const [authBusy, setAuthBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [view, setView] = useState<'overview' | 'inventory' | 'club' | 'team' | 'admin' | 'settings'>('overview')
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (localStorage.getItem('theme') as 'light' | 'dark') || 'light')
  const [me, setMe] = useState<any | null>(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('theme', theme)
  }, [theme])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 5000)
    return () => window.clearTimeout(timer)
  }, [notice])
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [regUsername, setRegUsername] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [showRegPassword, setShowRegPassword] = useState(false)
  const [regCapsLockOn, setRegCapsLockOn] = useState(false)
  const [pwStrength, setPwStrength] = useState<{ score: number; label: string; feedback: string[] } | null>(null)
  const [regFullName, setRegFullName] = useState('')
  const [regPhone, setRegPhone] = useState('')
  const [regCategory, setRegCategory] = useState<'student' | 'alumni' | 'teacher' | 'other'>('student')
  const [regTeamRole, setRegTeamRole] = useState('')

  const [items, setItems] = useState<Item[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [feed, setFeed] = useState<Publication[]>([])
  const [members, setMembers] = useState<any[]>([])
  const [users, setUsers] = useState<any[]>([])
  const [search, setSearch] = useState('')

  const [selectedItem, setSelectedItem] = useState<Item | null>(null)
  const [assignUserId, setAssignUserId] = useState('')
  const [assignQty, setAssignQty] = useState('1')
  const [showAssignModal, setShowAssignModal] = useState(false)
  const [editItem, setEditItem] = useState<Item | null>(null)
  const [editForm, setEditForm] = useState({ name: '', quantity: 0, min_quantity: 0, status: 'available' })

  const headers = (json = false) => ({
    Authorization: `Bearer ${token ?? ''}`,
    ...(json ? { 'Content-Type': 'application/json' } : {}),
  })

  async function request(path: string, options: RequestInit = {}) {
    let response: Response
    try {
      response = await fetch(`${API}${path}`, {
        ...options,
        headers: { ...headers(Boolean(options.body)), ...(options.headers ?? {}) },
      })
    } catch {
      throw new Error('Sunucuya ulaşılamadı. Backend yeni uyanıyor olabilir (30-60 sn bekleyip tekrar deneyin); internet bağlantınızı ve API adresini kontrol edin.')
    }
    if (response.status === 401) {
      logout()
      throw new Error('Oturum süresi doldu.')
    }
    if (!response.ok) {
      const body = await response.json().catch(() => null)
      const detail = body?.detail
      const msg = Array.isArray(detail)
        ? detail.map((d: any) => typeof d === 'string' ? d : (d?.msg ?? JSON.stringify(d))).join(' | ')
        : (typeof detail === 'string' ? detail : null)
      throw new Error(msg ?? 'İşlem tamamlanamadı.')
    }
    return response.status === 204 ? null : response.json()
  }

  async function loadPrivateData() {
    if (!token) return
    try {
      const [i, c, a, m] = await Promise.all([
        request('/api/v1/items'),
        request('/api/v1/categories'),
        request('/api/v1/assignments'),
        request('/api/v1/auth/me'),
      ])
      setItems(i)
      setCategories(c)
      setAssignments(a)
      setMe(m)
      // Kulup icerigi her rol icin acik: junior da besleme gorebilsin.
      const canListUsers = m?.role === 'admin' || m?.role === 'senior'
      const [ann, ach, mem, usr] = await Promise.all([
        request('/api/v1/announcements').catch(() => []),
        request('/api/v1/achievements').catch(() => []),
        request('/api/v1/members').catch(() => []),
        canListUsers ? request('/api/v1/auth/users').catch(() => []) : Promise.resolve([]),
      ])
      const merged = [...(ann as Publication[]), ...(ach as Publication[])]
        .sort((x, y) => String(y.date).localeCompare(String(x.date)))
      setFeed(merged)
      setMembers(mem as any[])
      setUsers(usr as any[])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Veriler yüklenemedi.')
    }
  }

  useEffect(() => { void loadPrivateData() }, [token])

  function logout() {
    localStorage.removeItem('access_token')
    setToken(null)
    setItems([])
    setCategories([])
    setAssignments([])
    setFeed([])
    setMembers([])
    setUsers([])
    setMe(null)
    setView('overview')
    setSearch('')
    setError('')
    setNotice('')
  }

  /**
   * Giriş/kayıt ekranındaki alanlari sifirlar. Sayfa degistirildiginde
   * (ana sayfa / mod gecisi) eski yazilan degerler kalmamali.
   */
  function clearAuthForms() {
    setUsername('')
    setPassword('')
    setRegUsername('')
    setRegEmail('')
    setRegPassword('')
    setRegFullName('')
    setRegPhone('')
    setRegTeamRole('')
    setRegCategory('student')
    setPwStrength(null)
    setShowPassword(false)
    setShowRegPassword(false)
    setCapsLockOn(false)
    setRegCapsLockOn(false)
    setError('')
  }

  async function register(event: FormEvent) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (regPassword.length < 8) {
      setError('Şifren en az 8 karakter olmalı. Daha güçlü bir şifre seç.')
      return
    }
    setAuthBusy(true)
    try {
      const user = await request('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          username: regUsername,
          email: regEmail,
          password: regPassword,
          category: regCategory,
          team_role: regTeamRole || null,
          project_association: null,
          full_name: regFullName,
          phone: regPhone,
        }),
      })
      setAuthMode('login')
      setUsername(regUsername)
      // Kayit formundaki degerler (telefon vb.) ekranda kalmasin.
      setRegUsername('')
      setRegFullName('')
      setRegEmail('')
      setRegPassword('')
      setRegPhone('')
      setRegTeamRole('')
      setPassword('')
      setPwStrength(null)
      setNotice(`Başvurun alındı ${user.username}! Admin onayından sonra giriş yapabilirsin.`)
    } catch (e) {
      setError(friendlyAuthError(e, 'Kayıt oluşturulamadı.'))
    } finally {
      setAuthBusy(false)
    }
  }

  async function login(event: FormEvent) {
    event.preventDefault()
    setError('')
    setNotice('')
    setAuthBusy(true)
    try {
      const response = await fetch(`${API}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ username: username.trim(), password }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        const detail = (body as any)?.detail
        const msg = Array.isArray(detail)
          ? detail.map((d: any) => d?.msg ?? JSON.stringify(d)).join(' | ')
          : (typeof detail === 'string' ? detail : 'Kullanıcı adı veya şifre hatalı.')
        // Onay bekleyen hesaba ozel yonlendirme mesaji
        throw new Error(response.status === 403 ? msg : msg)
      }
      localStorage.setItem('access_token', body.access_token)
      setToken(body.access_token)
      setShowLogin(false)
      clearAuthForms()
    } catch (e) {
      if (e instanceof TypeError) {
        setError('Sunucuya ulaşılamadı. Backend yeni uyanıyor olabilir (30-60 sn bekleyip tekrar deneyin).')
      } else {
        setError(friendlyAuthError(e, 'Giriş yapılamadı.'))
      }
    } finally {
      setAuthBusy(false)
    }
  }

/** Backend'den gelen teknik hata metinlerini kullanicinin anlayacagi dile cevirir. */
function friendlyAuthError(e: unknown, fallback: string) {
  const raw = e instanceof Error ? e.message : fallback
  if (/503|hazır değil|migration/i.test(raw)) {
    return '⏳ Sunucu şu anda hazırlanıyor (veritabanı açılıyor). 1-2 dakika bekleyip tekrar deneyin.'
  }
  if (/Failed to fetch|ulaşılamadı|NetworkError/i.test(raw)) {
    return '📡 Sunucuya ulaşılamadı. İnternetinizi kontrol edip 30-60 sn sonra tekrar deneyin.'
  }
  if (/401|hatalı|Geçersiz/i.test(raw)) {
    return '🔑 Kullanıcı adı veya şifre hatalı. Caps Lock açık olabilir mi?'
  }
  if (/403|onay/i.test(raw)) {
    return '⏸️ Hesabın admin onayı bekliyor. Onaylanınca giriş yapabilirsin.'
  }
  if (/zayıf/i.test(raw)) {
    return `🛡️ ${raw}`
  }
  return raw || fallback
}

/** Sifre gucunu frontend'de anlik hesaplar (backend ile ayni kriterler). */
function localPasswordStrength(pw: string) {
  const feedback: string[] = []
  const common = new Set(['password', '12345678', 'qwerty123', 'admin123', 'letmein1', 'sifre123', 'parola12'])
  if (common.has(pw.toLowerCase())) {
    return { score: 0, label: 'Çok zayıf', feedback: ['Çok yaygın bir şifre, tahmin edilmesi kolay.'] }
  }
  let score = 0
  if (pw.length >= 8) score += 1
  else feedback.push('En az 8 karakter olmalı.')
  if (pw.length >= 12) score += 1
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1
  else feedback.push('Büyük ve küçük harfi birlikte kullanın.')
  if (/\d/.test(pw)) score += 1
  else feedback.push('En az bir rakam ekleyin.')
  if (/[^A-Za-z0-9]/.test(pw)) score += 1
  else feedback.push('En az bir sembol ekleyin (!, ?, *, ...).')
  if (pw.length < 8) score = Math.max(0, score - 1)
  score = Math.max(0, Math.min(4, score))
  const labels = ['Çok zayıf', 'Zayıf', 'Orta', 'Güçlü', 'Çok güçlü']
  return { score, label: labels[score], feedback }
}

function capsLockCheck(e: React.KeyboardEvent<HTMLInputElement>, set: (v: boolean) => void) {
  try {
    const caps = typeof e.getModifierState === 'function' ? e.getModifierState('CapsLock') : false
    set(Boolean(caps))
  } catch {
    set(false)
  }
}

  async function createAssignment(event: FormEvent) {
    event.preventDefault()
    if (!selectedItem) return
    try {
      await request(`/api/v1/assignments/items/${selectedItem.id}`, {
        method: 'POST',
        body: JSON.stringify({ user_id: Number(assignUserId), quantity: Number(assignQty) }),
      })
      setNotice('Zimmet kaydı oluşturuldu.')
      setShowAssignModal(false)
      setAssignUserId('')
      setAssignQty('1')
      await loadPrivateData()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Zimmet işlemi başarısız.')
    }
  }

  async function returnAssignment(a: Assignment) {
    try {
      await request(`/api/v1/assignments/${a.id}/return`, { method: 'POST', body: JSON.stringify({}) })
      setNotice('Ekipman iade alındı.')
      await loadPrivateData()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'İade işlemi başarısız.')
    }
  }

  /** Envanter düzenleme modalini açar. */
  function openEdit(item: Item) {
    setEditItem(item)
    setEditForm({ name: item.name, quantity: item.quantity, min_quantity: item.min_quantity, status: item.status })
  }

  async function saveItem(event: FormEvent) {
    event.preventDefault()
    if (!editItem) return
    try {
      await request(`/api/v1/items/${editItem.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editForm.name,
          quantity: Number(editForm.quantity),
          min_quantity: Number(editForm.min_quantity),
          status: editForm.status,
        }),
      })
      setNotice('Ürün güncellendi.')
      setEditItem(null)
      await loadPrivateData()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ürün güncellenemedi.')
    }
  }

  /** Geçmişi olan ürün silinemez → 409 mesajını kullanıcıya gösterir. */
  async function deleteItem(item: Item) {
    if (!window.confirm(`“${item.name}” silinsin mi?`)) return
    try {
      await request(`/api/v1/items/${item.id}`, { method: 'DELETE' })
      setNotice('Ürün silindi.')
      await loadPrivateData()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ürün silinemedi.')
    }
  }

  /** Hızlı stok girişi: sayıyı artırır ve hareket kaydı düşürür. */
  async function restock(item: Item) {
    const raw = window.prompt(`“${item.name}” için kaç adet giriş yapılsın?`, '1')
    if (!raw) return
    const qty = Number(raw)
    if (!Number.isInteger(qty) || qty <= 0) { setError('Pozitif bir tam sayı gir.'); return }
    try {
      await request('/api/v1/stock-movements', {
        method: 'POST',
        body: JSON.stringify({ item_id: item.id, movement_type: 'stock_in', quantity: qty, reason: 'Manuel stok girişi' }),
      })
      setNotice(`${item.name}: +${qty} adet giriş yapıldı.`)
      await loadPrivateData()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Stok girişi yapılamadı.')
    }
  }

  function downloadCsv(kind: 'inventory' | 'movements' | 'members' | 'categories') {
    const link = document.createElement('a')
    link.href = `${API}/api/v1/exports/${kind}.csv`
    link.download = `${kind}.csv`
    link.click()
  }

  const visibleItems = useMemo(
    () => items.filter((i) => i.name.toLocaleLowerCase('tr-TR').includes(search.toLocaleLowerCase('tr-TR'))),
    [items, search],
  )
  const activeAssignments = assignments.filter((a) => !a.returned_at)
  const lowStockItems = items.filter((i) => i.quantity <= i.min_quantity)
  const staff = isStaff(me?.role)
  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const myActive = activeAssignments.filter((a) => a.user_id === me?.id)
  const userName = (id: number) => {
    if (id === me?.id) return me?.full_name || me?.username || 'Sen'
    return users.find((u) => u.id === id)?.full_name || users.find((u) => u.id === id)?.username || `Üye #${id}`
  }
  const activeMembers = members.filter((m) => m.active !== false)
  const today = new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' })

  if (!token && !showLogin) return <PublicHome onLogin={() => setShowLogin(true)} />

  if (!token) {
    return (
      <main className="login-shell">
        <section className="login-panel">
          <div className="login-header">
            <span className="brand-badge"><span className="brand-mark">OX</span><span className="brand-text">ORDEXA <em>Studios</em></span></span>
            <button className="back-link" onClick={() => { setShowLogin(false); clearAuthForms() }}>← Ana sayfa</button>
          </div>
          <div className="login-copy">
            <p className="eyebrow">CZAL SOFTWARE · KULÜP İŞLETİM SİSTEMİ</p>
            <h1>Envanterin<br /><em>tek görünümü.</em></h1>
            <p>Ekipman, stok, zimmet ve kulüp içeriğini tek panelden yönet.</p>
          </div>
          <div className="auth-switch">
            <button type="button" className={authMode === 'login' ? 'selected' : ''} onClick={() => { setAuthMode('login'); clearAuthForms() }}>Giriş yap</button>
            <button type="button" className={authMode === 'register' ? 'selected' : ''} onClick={() => { setAuthMode('register'); clearAuthForms() }}>Kayıt ol</button>
          </div>
          <form onSubmit={authMode === 'login' ? login : register}>
            {authMode === 'register' && (
              <>
                <label>Ad Soyad<input value={regFullName} onChange={(e) => setRegFullName(e.target.value)} required placeholder="örn. Kerem Berk" /></label>
                <label>E-posta<input type="email" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} required placeholder="ad@ornek.com" /></label>
                <label>Telefon<input type="tel" value={regPhone} onChange={(e) => setRegPhone(e.target.value)} required placeholder="05__ ___ __ __" /></label>
                <label>Üyelik tipi
                  <select value={regCategory} onChange={(e) => setRegCategory(e.target.value as typeof regCategory)}>
                    <option value="student">Öğrenci</option>
                    <option value="alumni">Mezun</option>
                    <option value="teacher">Öğretmen</option>
                    <option value="other">Diğer</option>
                  </select>
                </label>
                <label>Kulüpteki görevi<input value={regTeamRole} onChange={(e) => setRegTeamRole(e.target.value)} placeholder="örn. Yazılım ekibi (opsiyonel)" /></label>
              </>
            )}
            <label>Kullanıcı adı<input value={authMode === 'login' ? username : regUsername} onChange={(e) => authMode === 'login' ? setUsername(e.target.value) : setRegUsername(e.target.value)} required placeholder={authMode === 'login' ? 'kullanıcı adı' : 'benzersiz bir ad seç'} /></label>
            {authMode === 'login' ? (
              <>
                <label>Şifre
                  <span className="password-wrap">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyUp={(e) => capsLockCheck(e, setCapsLockOn)}
                      required
                      placeholder="••••••••"
                      autoComplete="current-password"
                    />
                    <button type="button" className="password-toggle" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}>
                      {showPassword ? '🙈' : '👁️'}
                    </button>
                  </span>
                </label>
                {capsLockOn && <p className="hint warning">⚠️ Caps Lock açık görünüyor — şifreni kontrol et.</p>}
              </>
            ) : (
              <>
                <label>Şifre (en az 8 karakter)
                  <span className="password-wrap">
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      value={regPassword}
                      onChange={(e) => {
                        const v = e.target.value
                        setRegPassword(v)
                        setPwStrength(v ? localPasswordStrength(v) : null)
                      }}
                      onKeyUp={(e) => capsLockCheck(e, setRegCapsLockOn)}
                      required
                      minLength={8}
                      placeholder="Güçlü bir şifre seç"
                      autoComplete="new-password"
                    />
                    <button type="button" className="password-toggle" onClick={() => setShowRegPassword((v) => !v)} aria-label={showRegPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}>
                      {showRegPassword ? '🙈' : '👁️'}
                    </button>
                  </span>
                </label>
                {regPassword && pwStrength && (
                  <div className={`pw-meter level-${pwStrength.score}`} role="status" aria-live="polite">
                    <div className="pw-bars" aria-hidden="true">
                      {[0, 1, 2, 3].map((i) => (
                        <span key={i} className={i < pwStrength.score ? 'on' : ''} />
                      ))}
                    </div>
                    <p className="pw-label">
                      Şifre gücü: <strong>{pwStrength.label}</strong>
                      {pwStrength.score >= 3 ? ' 🎉' : ''}
                    </p>
                    {pwStrength.feedback.length > 0 && pwStrength.score < 3 && (
                      <ul className="pw-tips">
                        {pwStrength.feedback.slice(0, 2).map((tip) => <li key={tip}>{tip}</li>)}
                      </ul>
                    )}
                  </div>
                )}
                {regCapsLockOn && <p className="hint warning">⚠️ Caps Lock açık görünüyor — şifreni kontrol et.</p>}
              </>
            )}
            {error && <p className="error">{error}</p>}
            {notice && <p className="success-note">{notice}</p>}
            <button className="primary-button" disabled={authBusy}>
              {authBusy ? (
                <><span className="spinner" aria-hidden="true" /> Lütfen bekleyin…</>
              ) : authMode === 'login' ? 'Panele gir →' : 'Başvuru gönder →'}
            </button>
          </form>
          <p className="muted">
            {authMode === 'login' ? (
              <>Hesabın yok mu? <button type="button" className="back-link" onClick={() => { setAuthMode('register'); clearAuthForms() }}>Kayıt ol</button></>
            ) : (
              <>Zaten hesabın var mı? <button type="button" className="back-link" onClick={() => { setAuthMode('login'); clearAuthForms() }}>Giriş yap</button></>
            )}
          </p>
        </section>
        <aside className="login-aside">
          <span className="aside-glow" />
          <strong>Fikirden ürüne,<br />birlikte üretiriz.</strong>
          <ul className="aside-list">
            <li><b>Onaylı üyelik</b> Başvurun admin onayından sonra aktifleşir.</li>
            <li><b>Rol tabanlı yetki</b> junior, senior ve admin seviyeleri.</li>
            <li><b>Canlı stok</b> zimmet ve stok hareketleri anında kayıtta.</li>
          </ul>
        </aside>
      </main>
    )
  }

  return (
    <main className="app-shell">
      <nav className="sidebar">
        <span className="brand-badge small"><span className="brand-mark">OX</span></span>
        <p className="nav-label">CZAL SOFTWARE</p>
        <div className="nav-group">
          <p className="nav-label">Çalışma alanı</p>
          <button className={view === 'overview' ? 'active nav-item' : 'nav-item'} onClick={() => setView('overview')}>◈ Genel görünüm</button>
          <button className={view === 'inventory' ? 'active nav-item' : 'nav-item'} onClick={() => setView('inventory')}>□ Envanter</button>
        </div>
        <div className="nav-group">
          <p className="nav-label">Kulüp</p>
          <button className={view === 'club' ? 'active nav-item' : 'nav-item'} onClick={() => setView('club')}>📣 Kulüp akışı</button>
          <button className={view === 'team' ? 'active nav-item' : 'nav-item'} onClick={() => setView('team')}>👥 Ekip rehberi</button>
        </div>
        {isStaff(me?.role) && (
          <div className="nav-group">
            <p className="nav-label">Yönetim</p>
            <button className={view === 'admin' ? 'active nav-item' : 'nav-item'} onClick={() => setView('admin')}>⚙ Yönetim paneli</button>
          </div>
        )}
        <div className="nav-group bottom">
          <p className="nav-label">Hesap</p>
          <button className={view === 'settings' ? 'active nav-item' : 'nav-item'} onClick={() => setView('settings')}>👤 Ayarlar</button>
          <button className="nav-item theme-toggle" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? '🌙 Koyu tema' : '☀️ Açık tema'}</button>
          <button className="nav-item" onClick={logout}>↪ Çıkış yap</button>
        </div>
        {me && (
          <div className="user-chip">
            <span className="avatar">{initials(me.full_name || me.username)}</span>
            <span className="user-chip-text">
              <strong>{me.full_name || me.username}</strong>
              <small className={`role-badge ${me.role}`}>{roleName(me.role)}</small>
            </span>
          </div>
        )}
      </nav>

      <section className="content">
        <header className="topbar">
          <div>
            <p className="eyebrow">CZAL SOFTWARE · ORDEXA STUDIOS</p>
            <h2>{view === 'admin' ? 'Yönetim paneli' : view === 'inventory' ? 'Envanter' : view === 'settings' ? 'Ayarlar' : view === 'club' ? 'Kulüp akışı' : view === 'team' ? 'Ekip rehberi' : 'Genel görünüm'}</h2>
          </div>
          <div className="topbar-actions">
            <span className={`role-badge ${me?.role ?? 'junior'}`}>{roleName(me?.role)}</span>
            <button className="theme-toggle top" aria-label="Tema değiştir" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? '🌙' : '☀️'}</button>
          </div>
        </header>

        {(notice || error) && (
          <div className="toast-stack">
            {notice && <div className="toast success">{notice}<button onClick={() => setNotice('')}>×</button></div>}
            {error && <div className="toast danger">{error}<button onClick={() => setError('')}>×</button></div>}
          </div>
        )}

        {view === 'settings' ? (
          <SettingsPanel me={me} request={request} setNotice={setNotice} setError={setError} theme={theme} setTheme={setTheme} onUpdated={setMe} />
        ) : view === 'admin' ? (
          <AdminPanel request={request} categories={categories} onExport={downloadCsv} />
        ) : view === 'club' ? (
          <ClubFeed feed={feed} staff={staff} request={request} />
        ) : view === 'team' ? (
          <TeamDirectory members={activeMembers} me={me} />
        ) : view === 'inventory' ? (
          <>
            <div className="welcome-row">
              <div>
                <h1>Tüm envanter.</h1>
                <p>{staff ? 'Ürün ara, stok gir, zimmetle veya kaydı düzenle.' : 'Kulüpteki tüm ekipmanları buradan izleyebilirsin.'}</p>
              </div>
              {staff && (
                <div className="export-buttons">
                  <button onClick={() => downloadCsv('inventory')}>⤓ Envanter CSV</button>
                  <button onClick={() => downloadCsv('movements')}>⤓ Hareketler CSV</button>
                </div>
              )}
            </div>

            <section className="stats-grid">
              <article className="stat-card accent"><span>TOPLAM VARLIK</span><strong>{items.length}</strong><small>{categories.length} kategori</small></article>
              <article className="stat-card"><span>AKTİF ZİMMET</span><strong>{activeAssignments.length}</strong><small>iade bekleyen kayıt</small></article>
              <article className="stat-card warning"><span>DÜŞÜK STOK</span><strong>{lowStockItems.length}</strong><small>minimumun altında</small></article>
            </section>

            <div className="panel">
              <div className="panel-head">
                <div>
                  <h2>Envanter</h2>
                  <p className="muted">{staff ? 'Ara, stok gir, düzenle veya zimmetle.' : 'Ara ve durumunu gör.'}</p>
                </div>
                <div className="toolbar"><input placeholder="Ürün ara…" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>ÜRÜN</th><th>DURUM</th><th>STOK</th>{staff && <th>İŞLEMLER</th>}</tr></thead>
                  <tbody>
                    {visibleItems.map((i) => (
                      <tr key={i.id}>
                        <td><strong>{i.name}</strong><small>{i.serial_number ?? 'Seri numarası yok'}</small></td>
                        <td><span className={`status ${i.status}`}>{statusLabels[i.status]}</span></td>
                        <td className={i.quantity <= i.min_quantity ? 'stock-cell low' : 'stock-cell'}>{i.quantity} <small>/ min. {i.min_quantity}</small></td>
                        {staff && (
                          <td className="actions">
                            <button onClick={() => { setSelectedItem(i); setShowAssignModal(true) }}>Zimmetle</button>
                            <button onClick={() => void restock(i)}>Stok gir</button>
                            <button onClick={() => openEdit(i)}>Düzenle</button>
                            <button className="danger-button" onClick={() => void deleteItem(i)}>Sil</button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {visibleItems.length === 0 && <p className="empty"><span className="empty-illustration" aria-hidden="true">🔍</span>{search ? `"${search}" için sonuç bulunamadı. Arama terimini değiştir ya da yönetim panelinden ürün ekle.` : 'Henüz ürün eklenmemiş. Yönetim panelinden ilk ürünü ekle. 🧰'}</p>}
              </div>
            </div>

            <h2 className="section-title">Aktif zimmetler</h2>
            <div className="admin-list">
              {activeAssignments.map((a) => (
                <article key={a.id}>
                  <span><strong>{itemById.get(a.item_id)?.name ?? `Ürün #${a.item_id}`}</strong> · {userName(a.user_id)} · {a.quantity} adet</span>
                  {staff && <button onClick={() => void returnAssignment(a)}>İade al</button>}
                </article>
              ))}
              {activeAssignments.length === 0 && <p className="empty"><span className="empty-illustration" aria-hidden="true">🎒</span>Şu anda aktif zimmet yok — tüm ekipmanlar rafta. 👍</p>}
            </div>
          </>
        ) : (
          <div className="overview-page">
            <section className="hello-strip">
              <div>
                <p className="eyebrow">{today} · CZAL SOFTWARE</p>
                <h1>Merhaba {(me?.full_name || me?.username || 'ekip').split(' ')[0]} 👋</h1>
                <p className="muted">{staff ? 'Kulübün bugünkü nabzı: stok, zimmet ve son duyurular tek ekranda.' : 'Sendeki ekipmanlar ve kulüpteki son gelişmeler burada.'}</p>
              </div>
              <span className="hello-emblem" aria-hidden="true">OX</span>
            </section>

            <section className="pulse-grid">
              <article className="pulse"><b>{items.length}</b><span>kayıtlı varlık</span></article>
              <article className="pulse"><b>{activeAssignments.length}</b><span>aktif zimmet</span></article>
              <article className={`pulse ${lowStockItems.length ? 'warn' : ''}`}><b>{lowStockItems.length}</b><span>düşük stok</span></article>
              <article className="pulse"><b>{activeMembers.length}</b><span>etkin üye</span></article>
            </section>

            <div className="split">
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Benim zimmetlerim</h2>
                    <p className="muted">Sende duran ekipmanlar.</p>
                  </div>
                </div>
                <div className="mini-list">
                  {myActive.map((a) => (
                    <article key={a.id}>
                      <div>
                        <strong>{itemById.get(a.item_id)?.name ?? `Ürün #${a.item_id}`}</strong>
                        <small>{a.quantity} adet · {a.returned_quantity} iade edildi</small>
                      </div>
                      <span className="status in_use">Sende</span>
                    </article>
                  ))}
                  {myActive.length === 0 && <p className="empty"><span className="empty-illustration" aria-hidden="true">🎒</span>Üzerinde zimmetli ekipman yok.</p>}
                </div>
              </section>

              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Kulüp akışı</h2>
                    <p className="muted">Son duyuru ve başarılar.</p>
                  </div>
                  <button className="link-button" onClick={() => setView('club')}>Tümü →</button>
                </div>
                <div className="mini-list">
                  {feed.slice(0, 4).map((p) => (
                    <article key={`f-${p.id}-${p.title}`}>
                      <div>
                        <strong>{p.title}</strong>
                        <small>{p.summary}</small>
                      </div>
                      <small className="muted">{p.date}</small>
                    </article>
                  ))}
                  {feed.length === 0 && <p className="empty"><span className="empty-illustration" aria-hidden="true">📭</span>Henüz yayınlanmış duyuru yok.</p>}
                </div>
              </section>
            </div>

            {staff && (
              <section className="panel attention-panel">
                <div className="panel-head">
                  <div>
                    <h2>Dikkat gerekiyor</h2>
                    <p className="muted">Minimumun altındaki stoklar.</p>
                  </div>
                  <button className="link-button" onClick={() => setView('inventory')}>Envantere git →</button>
                </div>
                <div className="mini-list">
                  {lowStockItems.slice(0, 5).map((i) => (
                    <article key={i.id}>
                      <div>
                        <strong>{i.name}</strong>
                        <small>stok {i.quantity} · min. {i.min_quantity}</small>
                      </div>
                      <button onClick={() => void restock(i)}>Stok gir</button>
                    </article>
                  ))}
                  {lowStockItems.length === 0 && <p className="empty"><span className="empty-illustration" aria-hidden="true">✅</span>Tüm stoklar güvenli seviyede.</p>}
                </div>
              </section>
            )}

            <div className="quick-row">
              <button onClick={() => setView('inventory')}>□ Envanter</button>
              <button onClick={() => setView('club')}>📣 Kulüp akışı</button>
              <button onClick={() => setView('team')}>👥 Ekip rehberi</button>
              {staff && <button onClick={() => setView('admin')}>⚙ Yönetim paneli</button>}
            </div>
          </div>
        )}
      </section>

      {showAssignModal && selectedItem && (
        <div className="modal-backdrop">
          <div className="modal">
            <button className="modal-close" onClick={() => setShowAssignModal(false)}>×</button>
            <h2>Zimmet oluştur</h2>
            <form onSubmit={createAssignment}>
              <label>Üye
                <select value={assignUserId} onChange={(e) => setAssignUserId(e.target.value)} required>
                  <option value="">Seçiniz…</option>
                  {users.filter((u) => u.active !== false && u.id !== me?.id).map((u) => (
                    <option key={u.id} value={u.id}>{u.full_name || u.username} ({roleName(u.role)})</option>
                  ))}
                </select>
              </label>
              {users.length === 0 && <p className="hint">Üye listesi boş görünüyor — önce yönetim panelinden kullanıcı ekleyin.</p>}
              <label>Miktar<input type="number" min="1" max={selectedItem.quantity} value={assignQty} onChange={(e) => setAssignQty(e.target.value)} required /></label>
              <button className="primary-button">Kaydet</button>
            </form>
          </div>
        </div>
      )}

      {editItem && (
        <div className="modal-backdrop">
          <div className="modal">
            <button className="modal-close" onClick={() => setEditItem(null)}>×</button>
            <h2>Ürünü düzenle</h2>
            <form onSubmit={saveItem}>
              <label>Ürün adı<input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} required /></label>
              <label>Stok miktarı<input type="number" min="0" value={editForm.quantity} onChange={(e) => setEditForm({ ...editForm, quantity: Number(e.target.value) })} required /></label>
              <label>Minimum stok<input type="number" min="0" value={editForm.min_quantity} onChange={(e) => setEditForm({ ...editForm, min_quantity: Number(e.target.value) })} required /></label>
              <label>Durum
                <select value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
                  {Object.entries(statusLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                </select>
              </label>
              <p className="hint">Not: Buradan stok sayısını değiştirmek hareket kaydı oluşturmaz; kayıtlı artış için “Stok gir” butonunu kullan.</p>
              <button className="primary-button">Kaydet</button>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}

type ClubProps = {
  feed: Publication[]
  staff: boolean
  request: (path: string, options?: RequestInit) => Promise<any>
}
/**
 * Kulup akisi: duyurular, basarilar ve kod arsivi.
 * Bu alan her rol acik — junior da kulup icerigini gorebilsin.
 */
function ClubFeed({ feed, staff, request }: ClubProps) {
  const [codes, setCodes] = useState<any[]>([])
  const [open, setOpen] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  // request her render'da yeni bir fonksiyon; effect'i sonsuz döngüye sokmamasi icin ref.
  const requestRef = useRef(request)
  requestRef.current = request

  useEffect(() => {
    let alive = true
    void requestRef.current('/api/v1/code-archive')
      .then((c) => { if (alive) setCodes(Array.isArray(c) ? c : []) })
      .catch(() => { if (alive) setCodes([]) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [])

  const published = feed.filter((p) => !p.status || p.status === 'published')
  const drafts = feed.filter((p) => p.status === 'draft' || p.status === 'archived')

  return (
    <div className="club-page">
      <section className="club-hero">
        <div>
          <p className="eyebrow">CZAL SOFTWARE TOPLULUĞU</p>
          <h1>Kulüp akışı</h1>
          <p className="muted">Duyurular, başarılar ve üyelere açık kod arşivi — hepsi tek akışta.</p>
        </div>
        <div className="club-counts">
          <span><b>{published.length}</b> yayın</span>
          <span><b>{codes.length}</b> kod kaydı</span>
        </div>
      </section>

      {staff && drafts.length > 0 && (
        <p className="draft-note">📝 {drafts.length} taslak/arşiv kaydı burada görünmez — yönetim panelinden yayınlayabilirsin.</p>
      )}

      <section className="timeline">
        {(published.length ? published : drafts).map((p) => (
          <article className={`timeline-card ${open === p.id ? 'open' : ''}`} key={`c-${p.id}-${p.title}`}>
            <span className="timeline-dot" aria-hidden="true" />
            <header>
              <small>{p.date}</small>
              <h3>{p.title}</h3>
            </header>
            <p>{p.summary}</p>
            {p.content && (
              <>
                <button className="link-button" onClick={() => setOpen(open === p.id ? null : p.id)}>
                  {open === p.id ? 'Daha az göster ↑' : 'Devamını oku ↓'}
                </button>
                {open === p.id && <div className="timeline-body">{p.content}</div>}
              </>
            )}
          </article>
        ))}
        {feed.length === 0 && (
          <p className="empty"><span className="empty-illustration" aria-hidden="true">📣</span>Henüz yayınlanmış duyuru veya başarı yok. İlk duyuru yayınlandığında burada olacak.</p>
        )}
      </section>

      <section className="panel code-panel">
        <div className="panel-head">
          <div>
            <h2>Kod arşivi</h2>
            <p className="muted">Kulüp projeleri ve depolar — yalnızca oturum açmış üyelere açık.</p>
          </div>
        </div>
        <div className="code-grid">
          {codes.map((c) => (
            <article className="code-card" key={c.id}>
              <header>
                <strong>{c.title}</strong>
                {c.language && <span className="lang-chip">{c.language}</span>}
              </header>
              <p>{c.description || 'Açıklama eklenmemiş.'}</p>
              <footer>
                {c.version && <small>v{c.version}</small>}
                {c.repository_url && <a href={c.repository_url} target="_blank" rel="noreferrer">Depoya git →</a>}
              </footer>
            </article>
          ))}
          {!loading && codes.length === 0 && (
            <p className="empty"><span className="empty-illustration" aria-hidden="true">🗂️</span>Kod arşivi henüz boş.{staff ? ' Yönetim panelinden depo ekleyebilirsin.' : ''}</p>
          )}
          {loading && <p className="muted">Kod arşivi yükleniyor…</p>}
        </div>
      </section>
    </div>
  )
}

/** Ekip rehberi: kulup uyelileri herkese acik kisa liste. */
function TeamDirectory({ members, me }: { members: any[]; me: any | null }) {
  const [query, setQuery] = useState('')
  const filtered = members.filter((m) =>
    `${m.name ?? ''} ${m.team_role ?? ''} ${m.role ?? ''}`.toLocaleLowerCase('tr-TR').includes(query.toLocaleLowerCase('tr-TR')))

  return (
    <div className="team-page">
      <section className="club-hero">
        <div>
          <p className="eyebrow">CZAL SOFTWARE EKİBİ</p>
          <h1>Ekip rehberi</h1>
          <p className="muted">Kulüpteki arkadaşlarını ve rollerini buradan görebilirsin.</p>
        </div>
        <div className="club-counts"><span><b>{members.length}</b> üye</span></div>
      </section>

      <div className="toolbar team-search">
        <input placeholder="İsim veya görev ara…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      <div className="team-grid">
        {filtered.map((m) => (
          <article className="team-card" key={m.id}>
            <span className="avatar large">{initials(m.name || m.full_name)}</span>
            <strong>{m.name || m.full_name || 'İsimsiz'}</strong>
            <small>{m.team_role || m.role || 'Üye'}</small>
            <span className="team-meta">{m.grade ? `${m.grade}` : m.category === 'student' ? 'Öğrenci' : (m.category ?? '')}</span>
          </article>
        ))}
        {filtered.length === 0 && (
          <p className="empty">
            <span className="empty-illustration" aria-hidden="true">👥</span>
            {query ? `"${query}" için eşleşen üye yok.` : (me ? 'Üye kayıtları henüz oluşturulmadı — admin üyeleri eklediğinde burada görünecek.' : 'Üye listesi mevcut değil.')}
          </p>
        )}
      </div>
    </div>
  )
}

function PublicHome({ onLogin }: { onLogin: () => void }) {
  const [announcements, setAnnouncements] = useState<Publication[]>([])
  const [achievements, setAchievements] = useState<Publication[]>([])
  const [statsReady, setStatsReady] = useState(false)

  useEffect(() => {
    let alive = true
    // Sayfa degisip geri gelinince eski sayilar ekranda kalmasin.
    setAnnouncements([])
    setAchievements([])
    setStatsReady(false)
    const get = async (path: string) => {
      const response = await fetch(`${API}${path}`)
      return response.ok ? response.json() : []
    }
    void Promise.all([get('/api/v1/announcements'), get('/api/v1/achievements')])
      .then(([a, b]) => {
        if (!alive) return
        setAnnouncements(Array.isArray(a) ? a : [])
        setAchievements(Array.isArray(b) ? b : [])
        setStatsReady(true)
      })
      .catch(() => { if (alive) setStatsReady(true) })
    return () => { alive = false }
  }, [])

  return (
    <main className="public-home">
      <nav className="public-nav">
        <span className="brand-badge"><span className="brand-mark">OX</span><span className="brand-text">ORDEXA <em>Studios</em></span></span>
        <div className="public-links">
          <a href="#duyurular">Duyurular</a>
          <a href="#projeler">Projeler</a>
          <a href="#iletisim">İletişim</a>
        </div>
        <button className="primary-button small" onClick={onLogin}>Panele giriş</button>
      </nav>

      <section className="hero-section">
        <div className="hero-copy">
          <span className="pill">● CZAL Software için geliştirildi</span>
          <h1>Kulübün<br /><em>üretim alanı.</em></h1>
          <p>Ekipman, stok, zimmet ve kulüp içeriğini sade bir çalışma alanında bir araya getir.</p>
          <div className="hero-actions">
            <button className="primary-button" onClick={onLogin}>Sisteme giriş yap →</button>
            <a className="ghost-button" href="#projeler">Projeleri gör</a>
          </div>
          <dl className="hero-stats">
            <div><dt>{statsReady ? announcements.length : '…'}</dt><dd>duyuru</dd></div>
            <div><dt>{statsReady ? achievements.length : '…'}</dt><dd>başarı</dd></div>
            <div><dt>🔒</dt><dd>özel kod arşivi</dd></div>
          </dl>
        </div>
        <div className="hero-art">
          <span className="glow glow-one" />
          <span className="glow glow-two" />
          <span className="orbit orbit-one" />
          <span className="orbit orbit-two" />
          <span className="hero-mark">OX</span>
        </div>
      </section>

      <section className="feature-grid">
        <article className="feature-card"><span className="feature-icon">◈</span><h3>Envanter & stok</h3><p>Ürün, konum ve minimum stok takibini tek ekrandan yönet.</p></article>
        <article className="feature-card"><span className="feature-icon">⇄</span><h3>Zimmet akışı</h3><p>Kime ne verildi, ne zaman iade edildi; hepsi kayıt altında.</p></article>
        <article className="feature-card"><span className="feature-icon">✓</span><h3>Onaylı üyelik</h3><p>Başvurular admin onayıyla aktifleşir, roller tek yerden atanır.</p></article>
        <article className="feature-card"><span className="feature-icon">⌘</span><h3>Kulüp vitrini</h3><p>Duyurular, başarılar ve üyelere özel kod arşivi.</p></article>
      </section>

      <section className="content-preview" id="duyurular">
        <h2>Duyurular <em>& başarılar</em></h2>
        <div className="public-card-grid">
          {announcements.map((x) => <article className="public-card" key={x.id}><small>{x.date}</small><h3>{x.title}</h3><p>{x.summary}</p></article>)}
          {achievements.map((x) => <article className="public-card" key={`a${x.id}`}><small>Başarı · {x.date}</small><h3>{x.title}</h3><p>{x.summary}</p></article>)}
          {announcements.length === 0 && achievements.length === 0 && (
            <article className="public-card"><small>YAKINDA</small><h3>İlk duyuru yolda</h3><p>Duyurular yayınlandığında burada görünecek.</p></article>
          )}
        </div>
      </section>

      <section className="content-preview" id="projeler">
        <div className="public-announcements">
          <h2>Kod arşivi</h2>
          <article>
            <h3>🔒 Üyelere Özel Kod Arşivi</h3>
            <p>Kulüp projeleri ve kod depoları yalnızca oturum açmış kulüp üyelerine ve yetkililere açıktır.</p>
            <button className="primary-button small" style={{ marginTop: '12px' }} onClick={onLogin}>Giriş yap ve projeleri gör →</button>
          </article>
        </div>
      </section>

      <footer className="contact-section" id="iletisim">
        <p className="eyebrow">İLETİŞİM</p>
        <h2>Ordexa Studios <em>ile iletişime geç</em></h2>
        <p>Kulüp üyeliği, ekipman talepleri ve iş birliği için bize yazın. En kısa sürede dönüş yapıyoruz.</p>
        <a className="primary-button contact-button" href="mailto:ordexastudios@gmail.com">ordexastudios@gmail.com</a>
        <p className="muted" style={{ marginTop: 18 }}>CZAL Software için Ordexa Studios tarafından geliştirildi · © 2026</p>
      </footer>
    </main>
  )
}

type SettingsProps = {
  me: any | null
  request: (path: string, options?: RequestInit) => Promise<any>
  setNotice: (s: string) => void
  setError: (s: string) => void
  theme: 'light' | 'dark'
  setTheme: (t: 'light' | 'dark') => void
  onUpdated: (me: any) => void
}
function SettingsPanel({ me, request, setNotice, setError, theme, setTheme, onUpdated }: SettingsProps) {
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', team_role: '' })
  const [pw, setPw] = useState('')
  useEffect(() => {
    if (me) setForm({
      full_name: me.full_name ?? '', email: me.email ?? '', phone: me.phone ?? '',
      team_role: me.team_role ?? '',
    })
  }, [me])
  async function saveProfile(e: FormEvent) {
    e.preventDefault()
    try {
      const updated = await request('/api/v1/auth/me', { method: 'PUT', body: JSON.stringify(form) })
      onUpdated(updated)
      setNotice('Profilin güncellendi.')
    } catch (err) { setError(err instanceof Error ? err.message : 'Güncellenemedi.') }
  }
  async function changePassword(e: FormEvent) {
    e.preventDefault()
    try {
      const updated = await request('/api/v1/auth/me', { method: 'PUT', body: JSON.stringify({ password: pw }) })
      onUpdated(updated)
      setPw('')
      setNotice('Şifren değiştirildi.')
    } catch (err) { setError(err instanceof Error ? err.message : 'Şifre değiştirilemedi.') }
  }
  return (
    <section className="settings-page">
      <div className="identity-card">
        <span className="avatar large">{initials(me?.full_name || me?.username)}</span>
        <div>
          <h1>{me?.full_name || me?.username || 'Profil'}</h1>
          <p className="muted">@{me?.username} · {roleHints[me?.role as Role] ?? 'Üye'}</p>
        </div>
        <span className={`role-badge ${me?.role ?? 'junior'}`}>{roleName(me?.role)}</span>
      </div>
      <div className="settings-grid">
        <form className="settings-card" onSubmit={saveProfile}>
          <h2>👤 Profil bilgileri</h2>
          <p className="muted">Kullanıcı adın ve rolün değişmez. Diğer alanları güncelleyebilirsin.</p>
          <label>Kullanıcı adı<input value={me?.username ?? ''} disabled /></label>
          <label>Rol<input value={roleName(me?.role)} disabled /></label>
          <label>Ad Soyad<input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></label>
          <label>E-posta<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label>Telefon<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
          <label>Kulüpteki görevi<input value={form.team_role} onChange={(e) => setForm({ ...form, team_role: e.target.value })} /></label>
          <button className="primary-button">Kaydet</button>
        </form>
        <form className="settings-card" onSubmit={changePassword}>
          <h2>🔑 Şifre değiştir</h2>
          <label>Yeni şifre (en az 8 karakter)<input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={8} /></label>
          <button className="primary-button">Şifreyi güncelle</button>
        </form>
        <div className="settings-card">
          <h2>🎨 Görünüm</h2>
          <p className="muted">Arayüz temasını seç. Tercihin tarayıcıda saklanır.</p>
          <div className="theme-row">
            <button className={theme === 'light' ? 'selected' : ''} onClick={() => setTheme('light')}>☀️ Açık</button>
            <button className={theme === 'dark' ? 'selected' : ''} onClick={() => setTheme('dark')}>🌙 Koyu</button>
          </div>
        </div>
      </div>
    </section>
  )
}

type AdminProps = { request: (path: string, options?: RequestInit) => Promise<any>; categories: Category[]; onExport: (kind: 'members' | 'categories') => void }
function AdminPanel({ request, categories, onExport }: AdminProps) {
  const [tab, setTab] = useState<AdminTab>('approvals')
  const [rows, setRows] = useState<any[]>([])
  const [editing, setEditing] = useState<any | null>(null)
  const [form, setForm] = useState<Record<string, any>>({})
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState('')

  // list: rolleri/gizli taslaklari getiren yol, write: POST/PUT/DELETE'in gittigi yol.
  // (Backend'de POST /announcements/manage diye bir route yok; /manage sadece GET icin var.)
  const cfg = {
    announcements: { list: '/api/v1/announcements/manage', write: '/api/v1/announcements', title: 'Duyurular' },
    achievements: { list: '/api/v1/achievements/manage', write: '/api/v1/achievements', title: 'Başarılar' },
    code: { list: '/api/v1/code-archive/manage', write: '/api/v1/code-archive', title: 'Kod arşivi' },
    members: { list: '/api/v1/members', write: '/api/v1/members', title: 'Üyeler' },
    users: { list: '/api/v1/auth/users', write: '/api/v1/auth/users', title: 'Kullanıcılar' },
  } as const

  const defaults = () =>
    tab === 'categories' ? { name: '', description: '' } :
    (tab === 'announcements' || tab === 'achievements') ? { title: '', summary: '', content: '', date: new Date().toISOString().slice(0, 10), status: 'draft' } :
    tab === 'code' ? { title: '', description: '', repository_url: 'https://github.com/', language: '', version: '', published: false } :
    tab === 'members' ? { name: '', role: '', grade: '', category: 'student', team_role: '', project_association: '', active: true } :
    { username: '', email: '', role: 'junior', category: 'student', team_role: '', project_association: '', active: true, password: '' }

  useEffect(() => { setForm(defaults()) }, [tab])
  useEffect(() => {
    if (tab === 'approvals') { void request('/api/v1/auth/users/pending').then(setRows).catch(() => setRows([])); return }
    const path = tab === 'categories' ? '/api/v1/categories' : cfg[tab].list
    void request(path).then(setRows).catch(() => setRows([]))
  }, [tab])

  async function approve(id: number, role?: string) {
    setFeedback('')
    try {
      if (role) await request(`/api/v1/auth/users/${id}`, { method: 'PUT', body: JSON.stringify({ role }) })
      await request(`/api/v1/auth/users/${id}/approve`, { method: 'POST' })
      setFeedback('Başvuru onaylandı ✅')
      setRows(await request('/api/v1/auth/users/pending'))
    } catch (err) {
      setFeedback(`⚠️ ${err instanceof Error ? err.message : 'Başvuru onaylanamadı.'}`)
    }
  }

  async function reject(id: number) {
    if (!window.confirm('Bu başvuruyu reddetmek istediğine emin misin?')) return
    setFeedback('')
    try {
      await request(`/api/v1/auth/users/${id}/reject`, { method: 'POST' })
      setFeedback('Başvuru reddedildi.')
      setRows(await request('/api/v1/auth/users/pending'))
    } catch (err) {
      setFeedback(`⚠️ ${err instanceof Error ? err.message : 'Başvuru reddedilemedi.'}`)
    }
  }

  const fields =
    tab === 'categories' ? ['name', 'description'] :
    (tab === 'announcements' || tab === 'achievements') ? ['title', 'summary', 'content', 'date', 'status'] :
    tab === 'code' ? ['title', 'description', 'repository_url', 'language', 'version', 'published'] :
    tab === 'members' ? ['name', 'role', 'grade', 'category', 'team_role', 'project_association', 'active'] :
    ['username', 'email', 'role', 'category', 'team_role', 'project_association', 'active']

  const tabPath = (t: AdminTab) => t === 'categories' ? '/api/v1/categories' : t === 'approvals' ? '/api/v1/auth/users/pending' : cfg[t].list
  const writePath = (t: Exclude<AdminTab, 'approvals'>) => t === 'categories' ? '/api/v1/categories' : cfg[t].write

  async function save(event: FormEvent) {
    event.preventDefault()
    if (tab === 'approvals') return
    setSaving(true)
    setFeedback('')
    try {
      if (tab === 'users' && !editing) {
        // Panelden kullanici olusturma: rol secilebilir, hesap aninda aktif olur.
        await request('/api/v1/auth/users', {
          method: 'POST',
          body: JSON.stringify({ ...form, password: form.password || 'Degistir123!' }),
        })
      } else {
        const base = writePath(tab)
        const path = editing ? `${base}/${editing.id}` : base
        await request(path, { method: editing ? 'PUT' : 'POST', body: JSON.stringify(form) })
      }
      setFeedback(editing ? 'Kayıt güncellendi ✅' : 'Kayıt eklendi ✅')
      setEditing(null)
      setForm(defaults())
      setRows(await request(tabPath(tab)))
    } catch (err) {
      // Hata sessizce yutulurdu; artik ekranda gorunuyor.
      setFeedback(`⚠️ ${err instanceof Error ? err.message : 'Kayıt kaydedilemedi.'}`)
    } finally {
      setSaving(false)
    }
  }

  async function remove(id: number) {
    if (tab === 'approvals') return
    if (!window.confirm('Bu kaydı silmek istediğine emin misin?')) return
    setSaving(true)
    setFeedback('')
    try {
      await request(`${writePath(tab)}/${id}`, { method: 'DELETE' })
      setFeedback('Kayıt silindi 🗑️')
      setRows(await request(tabPath(tab)))
    } catch (err) {
      setFeedback(`⚠️ ${err instanceof Error ? err.message : 'Kayıt silinemedi.'}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="admin-page">
      <div className="panel-head">
        <div>
          <h1>Yönetim paneli</h1>
          <p className="muted">Başvuruları onayla, kulüp içeriğini ve kullanıcı rollerini yönet.</p>
        </div>
        <div className="role-legend">
          {(Object.keys(roleLabels) as Role[]).map((role) => (
            <span key={role} className={`role-badge ${role}`}>{roleLabels[role]}<em>{roleHints[role]}</em></span>
          ))}
        </div>
      </div>
      <div className="admin-tabs">
        {Object.entries({ approvals: '✅ Onaylar', announcements: 'Duyurular', achievements: 'Başarılar', code: 'Kod arşivi', members: 'Üyeler', users: 'Kullanıcılar', categories: 'Kategoriler' })
          .map(([key, label]) => <button className={tab === key ? 'selected' : ''} key={key} onClick={() => { setTab(key as AdminTab); setEditing(null) }}>{label}</button>)}
      </div>
      {feedback && (
        <p className={`admin-feedback ${feedback.startsWith('⚠️') ? 'danger' : 'success'}`} role="status" aria-live="polite">
          {feedback}
          <button onClick={() => setFeedback('')}>×</button>
        </p>
      )}
      {tab === 'approvals' ? (
        <div className="admin-list">
          {rows.length === 0 && <p className="empty">Onay bekleyen başvuru yok. 🎉</p>}
          {rows.map((row: any) => (
            <article key={row.id} className="approval-card">
              <span className="avatar">{initials(row.full_name || row.username)}</span>
              <div className="approval-info">
                <strong>{row.full_name || row.username}</strong>
                <small>@{row.username} · {row.email} · {row.phone || 'tel yok'}</small>
                <small>{row.category}{row.team_role ? ` · ${row.team_role}` : ''}</small>
              </div>
              <div className="approval-actions">
                <select id={`role-${row.id}`} defaultValue="junior">
                  {(Object.keys(roleLabels) as Role[]).map((role) => (
                    <option key={role} value={role}>{roleLabels[role]} — {roleHints[role]}</option>
                  ))}
                </select>
                <button onClick={() => {
                  const el = document.getElementById(`role-${row.id}`) as HTMLSelectElement | null
                  void approve(row.id, el?.value)
                }}>Onayla</button>
                <button className="danger-button" onClick={() => void reject(row.id)}>Reddet</button>
              </div>
            </article>
          ))}
        </div>
      ) : (
      <>
      <div className="export-buttons">
        <button onClick={() => onExport('members')}>Üyeleri CSV indir</button>
        <button onClick={() => onExport('categories')}>Kategorileri CSV indir</button>
      </div>
      <form className="admin-editor" onSubmit={save}>
        <h2>{editing ? 'Kaydı düzenle' : 'Yeni kayıt'}</h2>
        {fields.map((f) => {
          const options = f === 'role' ? (tab === 'users' ? roleLabels : undefined) : selectOptions[f]
          const label = fieldLabels[f] ?? f
          if (options) {
            return (
              <label key={f}>{label}
                <select value={form[f] ?? ''} onChange={(e) => setForm({ ...form, [f]: e.target.value })}>
                  <option value="">Seçiniz…</option>
                  {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                </select>
              </label>
            )
          }
          return (
            <label key={f}>{label}
              <input
                type={f === 'date' ? 'date' : (f === 'active' || f === 'published' ? 'checkbox' : 'text')}
                checked={f === 'active' || f === 'published' ? Boolean(form[f]) : undefined}
                value={f === 'active' || f === 'published' ? '' : (form[f] ?? '')}
                onChange={(e) => setForm({ ...form, [f]: f === 'active' || f === 'published' ? e.currentTarget.checked : e.currentTarget.value })}
              />
            </label>
          )
        })}
        {tab === 'users' && !editing && (
          <label>Şifre<input type="password" value={form.password ?? ''} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Boş bırakılırsa: Degistir123!" /></label>
        )}
        <button className="primary-button" disabled={saving}>
          {saving ? <><span className="spinner" aria-hidden="true" /> Kaydediliyor…</> : (editing ? 'Güncelle' : 'Ekle')}
        </button>
      </form>
      <div className="admin-list">
        {(tab === 'categories' ? categories : rows).map((row: any) => (
          <article key={row.id}>
            <div>
              <strong>{row.title || row.name || row.username}</strong>
              <small>{row.summary || row.email || row.description || row.role || ''}</small>
            </div>
            <div className="row-actions">
              {tab === 'users' && <span className={`role-badge ${row.role}`}>{roleName(row.role)}</span>}
              <button onClick={() => { setEditing(row); setForm({ ...defaults(), ...row }) }}>Düzenle</button>
              <button className="danger-button" onClick={() => void remove(row.id)}>Sil</button>
            </div>
          </article>
        ))}
      </div>
      </>
      )}
    </section>
  )
}
