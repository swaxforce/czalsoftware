import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import './App.css'

type ItemStatus = 'available' | 'in_use' | 'maintenance' | 'retired'
type Item = { id: number; name: string; serial_number: string | null; status: ItemStatus; quantity: number; min_quantity: number }
type Category = { id: number; name: string; description: string | null }
type Assignment = { id: number; item_id: number; user_id: number; quantity: number; returned_quantity: number; returned_at: string | null }
type Publication = { id: number; title: string; summary: string; content: string | null; date: string; status?: 'draft' | 'published' | 'archived' }
type CodeEntry = { id: number; title: string; description: string; repository_url: string; language: string; version: string | null; published: boolean }

type AdminTab = 'announcements' | 'achievements' | 'code' | 'members' | 'users' | 'categories'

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
  const [view, setView] = useState<'overview' | 'inventory' | 'admin'>('overview')
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [regUsername, setRegUsername] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [regFullName, setRegFullName] = useState('')
  const [regPhone, setRegPhone] = useState('')
  const [regGrade, setRegGrade] = useState('')
  const [regTeamRole, setRegTeamRole] = useState('')
  const [regProject, setRegProject] = useState('')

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
      const [i, c, a] = await Promise.all([
        request('/api/v1/items'),
        request('/api/v1/categories'),
        request('/api/v1/assignments'),
      ])
      setItems(i)
      setCategories(c)
      setAssignments(a)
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
    setError('')
    setNotice('')
  }

  async function register(event: FormEvent) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      const data = await request('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          username: regUsername,
          email: regEmail,
          password: regPassword,
          grade: regGrade || `${regFullName} | ${regPhone}`.slice(0, 50) || null,
          team_role: regTeamRole || null,
          project_association: regProject || null,
        }),
      })
      localStorage.setItem('access_token', data.access_token)
      setToken(data.access_token)
      setShowLogin(false)
      setNotice(`Hoş geldin ${data.username}! Kaydın oluşturuldu.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Kayıt oluşturulamadı.')
    }
  }

  async function login(event: FormEvent) {
    event.preventDefault()
    setError('')
    try {
      const response = await fetch(`${API}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ username, password }),
      })
      if (!response.ok) throw new Error('Kullanıcı adı veya şifre hatalı.')
      const data = await response.json()
      localStorage.setItem('access_token', data.access_token)
      setToken(data.access_token)
      setShowLogin(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Giriş yapılamadı.')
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
                <label>Sınıf / Bölüm<input value={regGrade} onChange={(e) => setRegGrade(e.target.value)} required placeholder="örn. 11-A / Bilgisayar" /></label>
                <label>Kulüpteki görevi<input value={regTeamRole} onChange={(e) => setRegTeamRole(e.target.value)} placeholder="örn. Yazılım ekibi" /></label>
                <label>İlgilendiği proje<input value={regProject} onChange={(e) => setRegProject(e.target.value)} placeholder="örn. Robot kol" /></label>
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
        <button className={view === 'admin' ? 'active nav-item' : 'nav-item'} onClick={() => setView('admin')}>⚙ Yönetim</button>
        <button className="nav-item" onClick={logout}>↪ Çıkış yap</button>
      </nav>

      <section className="content">
        <header className="topbar">
          <div>
            <p className="eyebrow">ORDEXA STUDIOS OPERASYONLARI</p>
            <h2>{view === 'admin' ? 'Yönetim' : view === 'inventory' ? 'Envanter' : 'Genel görünüm'}</h2>
          </div>
        </header>

        {notice && <div className="notice">{notice}</div>}
        {error && <p className="error">{error}</p>}

        {view === 'admin' ? (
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

type AdminProps = { request: (path: string, options?: RequestInit) => Promise<any>; categories: Category[]; onExport: (kind: 'members' | 'categories') => void }
function AdminPanel({ request, categories, onExport }: AdminProps) {
  const [tab, setTab] = useState<AdminTab>('announcements')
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
    const path = tab === 'categories' ? '/api/v1/categories' : cfg[tab].path
    void request(path).then(setRows).catch(() => setRows([]))
  }, [tab])

  const fields =
    tab === 'categories' ? ['name', 'description'] :
    (tab === 'announcements' || tab === 'achievements') ? ['title', 'summary', 'content', 'date', 'status'] :
    tab === 'code' ? ['title', 'description', 'repository_url', 'language', 'version', 'published'] :
    tab === 'members' ? ['name', 'role', 'grade', 'category', 'team_role', 'project_association', 'active'] :
    ['username', 'email', 'role', 'category', 'grade', 'team_role', 'project_association', 'active']

  async function save(event: FormEvent) {
    event.preventDefault()
    if (tab === 'users' && !editing) {
      await request('/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ ...form, password: form.password || 'Degistir123!' }) })
    } else {
      const base = tab === 'categories' ? '/api/v1/categories' : (tab === 'users' ? '/api/v1/auth/users' : cfg[tab].path)
      const path = editing ? `${base}/${editing.id}` : base
      await request(path, { method: editing ? 'PUT' : 'POST', body: JSON.stringify(form) })
    }
    setEditing(null)
    setForm(defaults())
    const path = tab === 'categories' ? '/api/v1/categories' : cfg[tab].path
    setRows(await request(path))
  }

  async function remove(id: number) {
    const base = tab === 'categories' ? '/api/v1/categories' : (tab === 'users' ? '/api/v1/auth/users' : cfg[tab].path)
    await request(`${base}/${id}`, { method: 'DELETE' })
    const path = tab === 'categories' ? '/api/v1/categories' : cfg[tab].path
    setRows(await request(path))
  }

  return (
    <section className="admin-page">
      <h1>Yönetim paneli</h1>
      <div className="admin-tabs">
        {Object.entries({ announcements: 'Duyurular', achievements: 'Başarılar', code: 'Kod arşivi', members: 'Üyeler', users: 'Kullanıcılar', categories: 'Kategoriler' })
          .map(([key, label]) => <button className={tab === key ? 'selected' : ''} key={key} onClick={() => { setTab(key as AdminTab); setEditing(null) }}>{label}</button>)}
      </div>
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
    </section>
  )
}
