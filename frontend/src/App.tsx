import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import './App.css'

type ItemStatus = 'available' | 'in_use' | 'maintenance' | 'retired'
type Item = { id: number; name: string; serial_number: string | null; status: ItemStatus; quantity: number; min_quantity: number }
type Category = { id: number; name: string; description: string | null }
type Assignment = { id: number; item_id: number; user_id: number; quantity: number; returned_quantity: number; returned_at: string | null }
type Publication = { id: number; title: string; summary: string; content: string | null; date: string; status?: 'draft' | 'published' | 'archived' }
type CodeEntry = { id: number; title: string; description: string; repository_url: string; language: string; version: string | null; published: boolean }

type AdminTab = 'approvals' | 'announcements' | 'achievements' | 'code' | 'members' | 'users' | 'categories'

const API = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000'
const statusLabels: Record<ItemStatus, string> = {
  available: 'Kullanıma hazır',
  in_use: 'Zimmetli',
  maintenance: 'Bakımda',
  retired: 'Kullanım dışı',
}

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('access_token'))
  const [showLogin, setShowLogin] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [view, setView] = useState<'overview' | 'inventory' | 'admin' | 'settings'>('overview')
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (localStorage.getItem('theme') as 'light' | 'dark') || 'light')
  const [me, setMe] = useState<any | null>(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('theme', theme)
  }, [theme])
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [regUsername, setRegUsername] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [regFullName, setRegFullName] = useState('')
  const [regPhone, setRegPhone] = useState('')
  const [regCategory, setRegCategory] = useState<'student' | 'alumni' | 'teacher' | 'other'>('student')
  const [regGrade, setRegGrade] = useState('')
  const [regTeamRole, setRegTeamRole] = useState('')

  const [items, setItems] = useState<Item[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [search, setSearch] = useState('')

  const [selectedItem, setSelectedItem] = useState<Item | null>(null)
  const [assignUserId, setAssignUserId] = useState('')
  const [assignQty, setAssignQty] = useState('1')
  const [showAssignModal, setShowAssignModal] = useState(false)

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
      throw new Error('Sunucuya ulaşılamadı. Backend uykuda olabilir (30-60 sn bekleyip tekrar deneyin) ya da internet bağlantınızı kontrol edin.')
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
    setMe(null)
    setView('overview')
    setError('')
    setNotice('')
  }

  async function register(event: FormEvent) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      const user = await request('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          username: regUsername,
          email: regEmail,
          password: regPassword,
          category: regCategory,
          grade: regGrade || null,
          team_role: regTeamRole || null,
          project_association: null,
          full_name: regFullName,
          phone: regPhone,
        }),
      })
      setAuthMode('login')
      setUsername(regUsername)
      setPassword('')
      setNotice(`Başvurun alındı ${user.username}! Admin onayından sonra giriş yapabilirsin.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Kayıt oluşturulamadı.')
    }
  }

  async function login(event: FormEvent) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      const response = await fetch(`${API}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ username, password }),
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
    } catch (e) {
      if (e instanceof TypeError) {
        setError('Sunucuya ulaşılamadı. Backend uykuda olabilir (30-60 sn bekleyip tekrar deneyin).')
      } else {
        setError(e instanceof Error ? e.message : 'Giriş yapılamadı.')
      }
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

  if (!token && !showLogin) return <PublicHome onLogin={() => setShowLogin(true)} />

  if (!token) {
    return (
      <main className="login-shell">
        <section className="login-panel">
          <span className="brand-badge"><span className="brand-mark">OX</span><span className="brand-text">ORDEXA <em>Studios</em></span></span>
          <button className="back-link" onClick={() => setShowLogin(false)}>← Ana sayfaya dön</button>
          <h1>Envanterin<br /><em>tek görünümü.</em></h1>
          <form onSubmit={authMode === 'login' ? login : register}>
            {authMode === 'register' && (
              <>
                <label>Ad Soyad<input value={regFullName} onChange={(e) => setRegFullName(e.target.value)} required placeholder="örn. Kerem Berk" /></label>
                <label>E-posta<input type="email" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} required /></label>
                <label>Telefon<input type="tel" value={regPhone} onChange={(e) => setRegPhone(e.target.value)} required placeholder="05__ ___ __ __" /></label>
                <label>Üyelik tipi
                  <select value={regCategory} onChange={(e) => setRegCategory(e.target.value as typeof regCategory)}>
                    <option value="student">Öğrenci</option>
                    <option value="alumni">Mezun</option>
                    <option value="teacher">Öğretmen</option>
                    <option value="other">Diğer</option>
                  </select>
                </label>
                {regCategory === 'student' && (
                  <label>Sınıf / Bölüm<input value={regGrade} onChange={(e) => setRegGrade(e.target.value)} required placeholder="örn. 11-A / Bilgisayar" /></label>
                )}
                <label>Kulüpteki görevi<input value={regTeamRole} onChange={(e) => setRegTeamRole(e.target.value)} placeholder="örn. Yazılım ekibi (opsiyonel)" /></label>
              </>
            )}
            <label>Kullanıcı adı<input value={authMode === 'login' ? username : regUsername} onChange={(e) => authMode === 'login' ? setUsername(e.target.value) : setRegUsername(e.target.value)} required /></label>
            <label>Şifre{authMode === 'register' ? ' (en az 8 karakter)' : ''}<input type="password" value={authMode === 'login' ? password : regPassword} onChange={(e) => authMode === 'login' ? setPassword(e.target.value) : setRegPassword(e.target.value)} required minLength={authMode === 'register' ? 8 : undefined} /></label>
            {error && <p className="error">{error}</p>}
            <button className="primary-button">{authMode === 'login' ? 'Panele gir →' : 'Kayıt ol →'}</button>
          </form>
          <p className="muted">
            {authMode === 'login' ? (
              <>Hesabın yok mu? <button type="button" className="back-link" onClick={() => { setAuthMode('register'); setError('') }}>Kayıt ol</button></>
            ) : (
              <>Zaten hesabın var mı? <button type="button" className="back-link" onClick={() => { setAuthMode('login'); setError('') }}>Giriş yap</button></>
            )}
          </p>
        </section>
        <aside className="login-aside"><strong>Fikirden ürüne,<br />birlikte üretiriz.</strong></aside>
      </main>
    )
  }

  return (
    <main className="app-shell">
      <nav className="sidebar">
        <span className="brand-badge small"><span className="brand-mark">OX</span></span>
        <button className={view === 'overview' ? 'active nav-item' : 'nav-item'} onClick={() => setView('overview')}>◈ Genel görünüm</button>
        <button className={view === 'inventory' ? 'active nav-item' : 'nav-item'} onClick={() => setView('inventory')}>□ Envanter</button>
        {(me?.role === 'admin' || me?.role === 'yetkili') && (
          <button className={view === 'admin' ? 'active nav-item' : 'nav-item'} onClick={() => setView('admin')}>⚙ Yönetim</button>
        )}
        <button className={view === 'settings' ? 'active nav-item' : 'nav-item'} onClick={() => setView('settings')}>👤 Ayarlar</button>
        <button className="nav-item theme-toggle" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? '🌙 Koyu' : '☀️ Açık'}</button>
        <button className="nav-item" onClick={logout}>↪ Çıkış yap</button>
        {me && <p className="user-chip">{me.full_name || me.username}<small>{me.role}</small></p>}
      </nav>

      <section className="content">
        <header className="topbar">
          <div>
            <p className="eyebrow">ORDEXA STUDIOS OPERASYONLARI</p>
            <h2>{view === 'admin' ? 'Yönetim' : view === 'inventory' ? 'Envanter' : view === 'settings' ? 'Ayarlar' : 'Genel görünüm'}</h2>
          </div>
          <button className="theme-toggle top" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? '🌙' : '☀️'}</button>
        </header>

        {notice && <div className="notice">{notice}<button onClick={() => setNotice('')}>×</button></div>}
        {error && <p className="error">{error}</p>}

        {view === 'settings' ? (
          <SettingsPanel me={me} request={request} setNotice={setNotice} setError={setError} theme={theme} setTheme={setTheme} onUpdated={setMe} />
        ) : view === 'admin' ? (
          <AdminPanel request={request} categories={categories} onExport={downloadCsv} />
        ) : (
          <>
            <div className="welcome-row">
              <div>
                <h1>{view === 'inventory' ? 'Tüm envanter.' : 'Günaydın, ekip.'}</h1>
                <p>Ekipmanları, stokları ve zimmetleri güvenle yönetin.</p>
              </div>
              <div className="export-buttons">
                <button onClick={() => downloadCsv('inventory')}>CSV Envanter</button>
                <button onClick={() => downloadCsv('movements')}>CSV Hareketler</button>
              </div>
            </div>

            <section className="stats-grid">
              <article className="stat-card accent"><span>TOPLAM VARLIK</span><strong>{items.length}</strong></article>
              <article className="stat-card"><span>ZİMMETLİ</span><strong>{activeAssignments.length}</strong></article>
              <article className="stat-card warning"><span>DÜŞÜK STOK</span><strong>{items.filter((i) => i.quantity <= i.min_quantity).length}</strong></article>
            </section>

            <div className="toolbar"><input placeholder="Ürün ara..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>ÜRÜN</th><th>DURUM</th><th>STOK</th><th>İŞLEMLER</th></tr></thead>
                <tbody>
                  {visibleItems.map((i) => (
                    <tr key={i.id}>
                      <td><strong>{i.name}</strong><small>{i.serial_number ?? 'Seri numarası yok'}</small></td>
                      <td><span className={`status ${i.status}`}>{statusLabels[i.status]}</span></td>
                      <td>{i.quantity} / min. {i.min_quantity}</td>
                      <td className="actions"><button onClick={() => { setSelectedItem(i); setShowAssignModal(true) }}>Zimmetle</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h2 className="section-title">Aktif zimmetler</h2>
            <div className="admin-list">
              {activeAssignments.map((a) => (
                <article key={a.id}>
                  <span>Ürün #{a.item_id} · Üye #{a.user_id} · {a.quantity} adet</span>
                  <button onClick={() => void returnAssignment(a)}>İade al</button>
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      {showAssignModal && selectedItem && (
        <div className="modal-backdrop">
          <div className="modal">
            <button className="modal-close" onClick={() => setShowAssignModal(false)}>×</button>
            <h2>Zimmet oluştur</h2>
            <form onSubmit={createAssignment}>
              <label>Üye ID<input type="number" min="1" value={assignUserId} onChange={(e) => setAssignUserId(e.target.value)} required /></label>
              <label>Miktar<input type="number" min="1" max={selectedItem.quantity} value={assignQty} onChange={(e) => setAssignQty(e.target.value)} required /></label>
              <button className="primary-button">Kaydet</button>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}

function PublicHome({ onLogin }: { onLogin: () => void }) {
  const [announcements, setAnnouncements] = useState<Publication[]>([])
  const [achievements, setAchievements] = useState<Publication[]>([])
  const [code, setCode] = useState<CodeEntry[]>([])

  useEffect(() => {
    const get = async (path: string) => {
      const response = await fetch(`${API}${path}`)
      return response.ok ? response.json() : []
    }
    void Promise.all([get('/api/v1/announcements'), get('/api/v1/achievements'), get('/api/v1/code-archive')])
      .then(([a, b, c]) => { setAnnouncements(a); setAchievements(b); setCode(c) })
  }, [])

  return (
    <main className="public-home">
      <nav className="public-nav">
        <span className="brand-badge"><span className="brand-mark">OX</span><span className="brand-text">ORDEXA <em>Studios</em></span></span>
        <button className="outline-button" onClick={onLogin}>Panele giriş</button>
      </nav>
      <section className="hero-section">
        <div className="hero-copy">
          <p className="eyebrow">ORDEXA STUDIOS</p>
          <h1>Kulübün<br /><em>üretim alanı.</em></h1>
          <p>Ekipman, stok ve ekip yönetimini sade bir çalışma alanında birleştirin.</p>
          <button className="primary-button" onClick={onLogin}>Sisteme giriş yap →</button>
        </div>
        <div className="hero-art"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><span className="hero-mark">OX</span></div>
      </section>
      <section className="content-preview">
        <h2>Duyurular <em>& başarılar</em></h2>
        <div className="public-card-grid">
          {announcements.map((x) => <article className="public-card" key={x.id}><small>{x.date}</small><h3>{x.title}</h3><p>{x.summary}</p></article>)}
          {achievements.map((x) => <article className="public-card" key={`a${x.id}`}><small>Başarı · {x.date}</small><h3>{x.title}</h3><p>{x.summary}</p></article>)}
        </div>
        <div className="public-announcements">
          <h2>Kod arşivi</h2>
          {code.map((x) => <article key={x.id}><h3>{x.title}</h3><p>{x.description}</p><a href={x.repository_url} target="_blank" rel="noreferrer">Depoyu görüntüle →</a></article>)}
        </div>
      </section>
      <footer className="contact-section">
        <p className="eyebrow">İLETİŞİM</p>
        <h2>Ordexa Studios <em>ile iletişime geç</em></h2>
        <p>Kulüp üyeliği, ekipman talepleri ve iş birliği için bize yazın. En kısa sürede dönüş yapıyoruz.</p>
        <a className="primary-button contact-button" href="mailto:info@ordexastudios.com">info@ordexastudios.com</a>
        <p className="muted" style={{ marginTop: 18 }}>Ordexa Studios © 2026 — Kulüp envanter ve ekip yönetim platformu</p>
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
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', grade: '', team_role: '' })
  const [pw, setPw] = useState('')
  useEffect(() => {
    if (me) setForm({
      full_name: me.full_name ?? '', email: me.email ?? '', phone: me.phone ?? '',
      grade: me.grade ?? '', team_role: me.team_role ?? '',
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
      <h1>Ayarlar</h1>
      <div className="settings-grid">
        <form className="settings-card" onSubmit={saveProfile}>
          <h2>👤 Profil bilgileri</h2>
          <p className="muted">Kullanıcı adın ve rolün değişmez. Diğer alanları güncelleyebilirsin.</p>
          <label>Kullanıcı adı<input value={me?.username ?? ''} disabled /></label>
          <label>Rol<input value={me?.role ?? ''} disabled /></label>
          <label>Ad Soyad<input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></label>
          <label>E-posta<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label>Telefon<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
          <label>Sınıf / Bölüm<input value={form.grade} onChange={(e) => setForm({ ...form, grade: e.target.value })} /></label>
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

  const cfg = {
    announcements: { path: '/api/v1/announcements/manage', title: 'Duyurular' },
    achievements: { path: '/api/v1/achievements/manage', title: 'Başarılar' },
    code: { path: '/api/v1/code-archive/manage', title: 'Kod arşivi' },
    members: { path: '/api/v1/members', title: 'Üyeler' },
    users: { path: '/api/v1/auth/users', title: 'Kullanıcılar' },
  } as const

  const defaults = () =>
    tab === 'categories' ? { name: '', description: '' } :
    (tab === 'announcements' || tab === 'achievements') ? { title: '', summary: '', content: '', date: new Date().toISOString().slice(0, 10), status: 'draft' } :
    tab === 'code' ? { title: '', description: '', repository_url: 'https://github.com/', language: '', version: '', published: false } :
    tab === 'members' ? { name: '', role: '', grade: '', category: 'student', team_role: '', project_association: '', active: true } :
    { username: '', email: '', role: 'çömez', category: 'student', grade: '', team_role: '', project_association: '', active: true, password: '' }

  useEffect(() => { setForm(defaults()) }, [tab])
  useEffect(() => {
    if (tab === 'approvals') { void request('/api/v1/auth/users/pending').then(setRows).catch(() => setRows([])); return }
    const path = tab === 'categories' ? '/api/v1/categories' : cfg[tab].path
    void request(path).then(setRows).catch(() => setRows([]))
  }, [tab])

  async function approve(id: number, role?: string) {
    if (role) await request(`/api/v1/auth/users/${id}`, { method: 'PUT', body: JSON.stringify({ role }) })
    await request(`/api/v1/auth/users/${id}/approve`, { method: 'POST' })
    setRows(await request('/api/v1/auth/users/pending'))
  }

  async function reject(id: number) {
    await request(`/api/v1/auth/users/${id}/reject`, { method: 'POST' })
    setRows(await request('/api/v1/auth/users/pending'))
  }

  const fields =
    tab === 'categories' ? ['name', 'description'] :
    (tab === 'announcements' || tab === 'achievements') ? ['title', 'summary', 'content', 'date', 'status'] :
    tab === 'code' ? ['title', 'description', 'repository_url', 'language', 'version', 'published'] :
    tab === 'members' ? ['name', 'role', 'grade', 'category', 'team_role', 'project_association', 'active'] :
    ['username', 'email', 'role', 'category', 'grade', 'team_role', 'project_association', 'active']

  const tabPath = (t: AdminTab) => t === 'categories' ? '/api/v1/categories' : t === 'approvals' ? '/api/v1/auth/users/pending' : cfg[t].path

  async function save(event: FormEvent) {
    event.preventDefault()
    if (tab === 'approvals') return
    if (tab === 'users' && !editing) {
      await request('/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ ...form, password: form.password || 'Degistir123!' }) })
    } else {
      const base = tab === 'categories' ? '/api/v1/categories' : (tab === 'users' ? '/api/v1/auth/users' : cfg[tab].path)
      const path = editing ? `${base}/${editing.id}` : base
      await request(path, { method: editing ? 'PUT' : 'POST', body: JSON.stringify(form) })
    }
    setEditing(null)
    setForm(defaults())
    setRows(await request(tabPath(tab)))
  }

  async function remove(id: number) {
    if (tab === 'approvals') return
    const base = tab === 'categories' ? '/api/v1/categories' : (tab === 'users' ? '/api/v1/auth/users' : cfg[tab].path)
    await request(`${base}/${id}`, { method: 'DELETE' })
    setRows(await request(tabPath(tab)))
  }

  return (
    <section className="admin-page">
      <h1>Yönetim paneli</h1>
      <div className="admin-tabs">
        {Object.entries({ approvals: '✅ Onaylar', announcements: 'Duyurular', achievements: 'Başarılar', code: 'Kod arşivi', members: 'Üyeler', users: 'Kullanıcılar', categories: 'Kategoriler' })
          .map(([key, label]) => <button className={tab === key ? 'selected' : ''} key={key} onClick={() => { setTab(key as AdminTab); setEditing(null) }}>{label}</button>)}
      </div>
      {tab === 'approvals' ? (
        <div className="admin-list">
          {rows.length === 0 && <p className="empty">Onay bekleyen başvuru yok. 🎉</p>}
          {rows.map((row: any) => (
            <article key={row.id} className="approval-card">
              <div>
                <strong>{row.full_name || row.username}</strong>
                <small>@{row.username} · {row.email} · {row.phone || 'tel yok'} · {row.category} · {row.grade || ''} · {row.team_role || ''}</small>
              </div>
              <div className="approval-actions">
                <select id={`role-${row.id}`} defaultValue="çömez">
                  <option value="çömez">çömez</option>
                  <option value="yetkili">yetkili</option>
                  <option value="admin">admin</option>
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
        {fields.map((f) => (
          <label key={f}>{f}
            <input
              type={f === 'date' ? 'date' : (f === 'active' || f === 'published' ? 'checkbox' : 'text')}
              checked={f === 'active' || f === 'published' ? Boolean(form[f]) : undefined}
              value={f === 'active' || f === 'published' ? '' : (form[f] ?? '')}
              onChange={(e) => setForm({ ...form, [f]: f === 'active' || f === 'published' ? e.currentTarget.checked : e.currentTarget.value })}
            />
          </label>
        ))}
        {tab === 'users' && !editing && (
          <label>password<input type="password" value={form.password ?? ''} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
        )}
        <button className="primary-button">{editing ? 'Güncelle' : 'Ekle'}</button>
      </form>
      <div className="admin-list">
        {(tab === 'categories' ? categories : rows).map((row: any) => (
          <article key={row.id}>
            <div>
              <strong>{row.title || row.name || row.username}</strong>
              <small>{row.summary || row.email || row.description || row.role || ''}</small>
            </div>
            <div>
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
