import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { ChatWidget, LoansPanel, MaintenancePanel, Reveal, StatsBoard, useOverviewStats } from './Modules'
import { ClubSpaces } from './ClubSpaces'
import { AddItemPanel } from './AddItem'
import { NotesPanel } from './NotesPanel'
import { ShelfBoard } from './ShelfBoard'
import { LastUpdated, NotificationCenter } from './Notifications'
import { ContentSkeleton, ShortcutHelp, ToastStack, useAsk, useForm } from './Dialogs'
import { useHotkeys, useLastView } from './hooks'
import { NAV_GROUPS, Sidebar, type View } from './Sidebar'
import { Icon } from './ui/Icon'
import { ModalShell } from './ui/ModalShell'
import MobileTabs, { type MobileTabItem } from './MobileTabs'
import ProfileCard from './ui/ProfileCard'
import AwayScreen from './ui/AwayScreen'
import SwipeRow from './ui/SwipeRow'
import { driveThumbnailUrl } from './imageUrl'
import type { Request } from './Modules'
import { DEPARTMENT_ORDER, departmentLabel, departmentSelectOptions, normalizeDepartment } from './departments'
import { awayUntilFromMinutes, readAwayUntil, writeAwayUntil } from './away'
import { EmailVerifyBox, GMAIL_BRIDGE_SCRIPT, extractRetryAfterSeconds, formatMailProvider, type AuthConfig } from './EmailVerifyBox'
import { CommandPalette } from './CommandPalette'
// three.js + drei ~600KB'dır; KULLANICI SAYFASI AÇILANA KADAR İNDİRİLMEZ.
// Bu yüzden vitrin görünümü `React.lazy` ile ayrı parçaya (chunk) konur.
const ModelViewer = lazy(() => import('./ModelViewer'))

import './App.css'
// Tasarım sistemi App.css'ten SONRA: eski görsel kuralları tek yerden nötrler.
import './design-system.css'
type ItemStatus = 'available' | 'in_use' | 'maintenance' | 'retired'
type Item = { id: number; name: string; serial_number: string | null; image_url?: string | null; status: ItemStatus; quantity: number; min_quantity: number; category_id?: number | null; location_id?: number | null; specs?: string | null }
type Category = { id: number; name: string; description: string | null }
type Assignment = { id: number; item_id: number; user_id: number; quantity: number; returned_quantity: number; returned_at: string | null; due_date?: string | null }
/** Herkese acik, hassas veri icermeyen uye dizini girdisi. */
type DirectoryEntry = { id: number; full_name: string; team_role: string | null; category: string | null; role: Role; avatar_url?: string | null }
type Publication = { id: number; title: string; summary: string; content: string | null; image_url?: string | null; date: string; status?: 'draft' | 'published' | 'archived' }
// Kulüp cesitlilik modülleri
type Plan = { id: number; title: string; summary: string; content: string | null; image_url: string | null; start_date: string | null; end_date: string | null; status: 'planned' | 'active' | 'done' }
type Team = { id: number; name: string; description: string | null }
type TeamTask = { id: number; team_id: number; title: string; description: string | null; assignee_id: number | null; created_by: number | null; due_date: string | null; progress: number; status: 'open' | 'in_progress' | 'done' }
type TeamMessage = { id: number; team_id: number; user_id: number | null; content: string; kind: 'message' | 'announcement'; created_at: string }
type AdminTab = 'approvals' | 'announcements' | 'achievements' | 'users' | 'categories' | 'plans' | 'code' | 'audit' | 'locations' | 'teams' | 'tasks'
/**
 * Yönetim paneli sekmelerinin açıklamaları.
 *
 * Neden? Sekmeler eskiden yalnızca ikon + ad idi ("Planlar", "Duyurular") ve
 * hangi sekmenin ne yaptığı, hangi alanın ne işe yaradığı yazmıyordu. Artık her
 * sekmenin bir başlığı ve tek satırlık "nasıl kullanılır" notu var; sekmeler de
 * anlamlı gruplara ayrıldı (Üyeler / İçerik / Kulüp / Kurulum).
 */
const adminTabInfo: Record<AdminTab, {
  icon: string; label: string; title: string; hint: string; group: string
}> = {
  approvals: {
    icon: '✅', label: 'Başvurular', group: 'Üyeler',
    title: 'Üyelik başvuruları',
    hint: 'Başvuruyu incele, rol seç ve onayla. Onaylanan üye hemen giriş yapabilir; reddedilen başvuru listeden düşer.',
  },
  users: {
    icon: '👥', label: 'Kullanıcılar', group: 'Üyeler',
    title: 'Kullanıcılar ve roller',
    hint: 'Panel hesaplarını ve rollerini yönet. Tüm adminler eşit yetkilidir; yalnız kurucu hesabın rolü düşürülemez.',
  },
  announcements: {
    icon: '📢', label: 'Duyurular', group: 'İçerik',
    title: 'Duyurular',
    hint: '“Yayında” olan duyuru ana sayfada ve kulüp akışında görünür. Taslaklar yalnızca burada kalır.',
  },
  achievements: {
    icon: '🏆', label: 'Başarılar', group: 'İçerik',
    title: 'Başarılar',
    hint: 'Görsel bağlantısı eklersen ana sayfadaki slaytta döner; boş bırakırsan metin olarak listelenir.',
  },
  plans: {
    icon: '📅', label: 'Planlar', group: 'İçerik',
    title: 'Planlar & etkinlikler',
    hint: 'Tarih aralığı ve durum ver: “planlandı / devam ediyor / tamamlandı”. Takvim ve durum etiketi buradan beslenir.',
  },
  code: {
    icon: '🗂️', label: 'Kod arşivi', group: 'İçerik',
    title: 'Kod arşivi kayıtları',
    hint: 'Kulüp depoları ve projeler. Görsel bağlantısı Google Drive paylaşım bağlantısı olabilir; depo alanı boş bırakılabilir.',
  },
  categories: {
    icon: '🏷️', label: 'Kategoriler', group: 'Kurulum',
    title: 'Kategoriler',
    hint: 'Kategoriler yalnızca envanteri gruplar (örn. Elektronik, Mekanik Eşya). Üyelik tipi (öğrenci/mezun) ile ilişkisi yoktur.',
  },
  audit: {
    icon: '🧾', label: 'Denetim kaydı', group: 'Kurulum',
    title: 'Denetim kaydı',
    hint: 'Kim, neyi, ne zaman değiştirdi? Onay, rol değişimi, silme ve stok işlemleri burada listelenir. Yalnız admin tek tek veya topluca silebilir.',
  },
  locations: {
    icon: '🗄️', label: 'Raflar & odalar', group: 'Kulüp',
    title: 'Raflar ve odalar',
    // Kullanıcı geri bildirimi: form çok belirsizdi. Artık "buraya ne
    // yazıyorum?" sorusu ilk cümlede cevaplanıyor.
    hint: 'Ürünlerin durduğu yerleri tanımla. Örn. bir raf için "A3" yaz (A = saha, 3 = raf no). Ürün eklerken bu adı yazman yeterli; içinde ürün varsa silinemez.',
  },
  teams: {
    icon: '🧑‍🤝‍🧑', label: 'Ekipler', group: 'Kulüp',
    title: 'Ekipler',
    hint: 'Ekip adı ve açıklaması. Ekip panosundaki görevler ve sohbet bu ekiplere bağlıdır.',
  },
  tasks: {
    icon: '🗒️', label: 'Görevler', group: 'Kulüp',
    title: 'Görevler',
    hint: 'Ekip panosundaki tüm görevler. Durum, atanan kişi ve tarih güncellenebilir; silebilirsiniz.',
  },
}
/** Sekme grupları: sekmeler ekranda bu sırayla, başlıklarıyla görünür.
 *  Her grupta en fazla 3 sekme — tek başlık altında 4-5 şey birikmesin,
 *  kullanıcı hangi grubun ne olduğunu tek bakışta anlasın.
 *  "Kod arşivi" sekmesi "Yayın" grubuna geri eklendi: kayıt girebilmek için
 *  yönetim panelinde CRUD olmalı; görsel alanı ancak oradan doldurulur.
 *  "Raflar / Ekipler / Görevler" eklendi: kullanıcı "yönetimden her şey
 *  silinebilsin" dedi — bu üçü yalnızca kendi sayfalarından yönetilebiliyordu,
 *  dolayısıyla panelden hiç erişilemiyordu. */
const ADMIN_TAB_GROUPS: Array<{ title: string; tabs: AdminTab[] }> = [
  { title: 'Üyeler', tabs: ['approvals', 'users'] },
  { title: 'Yayın', tabs: ['announcements', 'achievements', 'code'] },
  { title: 'Kulüp', tabs: ['locations', 'teams', 'tasks'] },
  { title: 'Kurulum', tabs: ['plans', 'categories', 'audit'] },
]
/** Yayın durumu etiketleri (duyuru/başarı listelerinde). */
const publicationStatus: Record<string, string> = {
  draft: 'Taslak', published: 'Yayında', archived: 'Arşiv',
}
/** Raf/oda türü etiketleri (yönetim paneli liste satırında). */
const locationKindLabels: Record<string, string> = {
  room: 'Oda', cabinet: 'Dolap', shelf: 'Raf', storage: 'Depo',
}
/** Görev durumu etiketleri (yönetim paneli liste satırında). */
const taskStatusLabels: Record<string, string> = {
  todo: 'Başlanmadı', in_progress: 'Sürüyor', done: 'Tamamlandı', blocked: 'Takıldı',
}
/** Alan ipuçları: formda etiketin altında görünür (yanlış doldurmayı önler). */
const fieldHints: Record<string, string> = {
  username: 'Panele girişte kullanılacak kısa ad (boşluksuz).',
  email: 'Aynı e-posta ikinci kez kaydedilemez.',
  role: 'Junior: görüntüleme · Senior: ekleme/düzenleme · Admin: tam yetki.',
  active: 'İşaretli değilse hesap panele giremez.',
  team_role: 'Yazılım / Mekanik / Karışık / Diğer seçilir; acil bir durumda admin istediği metni de yazabilir.',
  password: 'En az 8 karakter; büyük-küçük harf, rakam ve sembol karışık olsun.',
  status: 'Taslak → yalnız yönetim görür. Yayında → vitrinde ve akışta çıkar.',
  image_url: 'İnternetten görsel bağlantısı (dosya yüklenmez, boş bırakılabilir). Google Drive paylaşım bağlantısı da olur.',
  repository_url: 'Depo (GitHub/GitLab) ya da Google Drive indirme bağlantısı. Boş bırakılabilir.',
  published: 'İşaretliyse yayınlanır ve vitrinde görünür.',
  start_date: 'Etkinlik takviminde görünen başlangıç tarihi.',
  end_date: 'Bitiş tarihi (tek günlük etkinlikte boş bırakılabilir).',
  name: 'Kısa ve anlaşılır bir ad seç (örn. Mekanik Eşya).',
  description: 'Bir cümlelik açıklama (isteğe bağlı).',
  summary: 'Kartlarda görünen tek cümlelik özet.',
  content: 'İsteğe bağlı uzun metin; kart açıldığında görünür.',
  language: 'Örn. Python, TypeScript.',
  version: 'Örn. 1.0.0 (isteğe bağlı).',
  category: 'Üyelik tipi: öğrenci, mezun, öğretmen veya diğer.',
  // ── Raf/oda formu ──────────────────────────────────────────────────────
  // Kullanıcı geri bildirimi: "raf eklemeyi düzenlemeyi daha basit yap, ben
  // bile zorlanıyorum". "kind" ve "slots" teknik terimlerdi; artık ne
  // yazılacağı ve boş bırakılıp bırakılmayacağı açıkça yazıyor.
  kind: 'Ürünlerin durduğu yerin çeşidi. Depo için çoğunlukla "Raf" seçilir.',
  slots: 'Bu yerde kaç ayrı göz var? (örn. dolapta 4 göz). Boş bırakabilirsin.',
}
type Role = 'admin' | 'senior' | 'junior'
const API = (() => {
    const env = import.meta.env.VITE_API_URL
    if (env && env.startsWith('http')) return env.replace(/\/$/, '')
    // Production'da Render'dan gelen VITE_API_URL yoksa, mevcut origin üzerinden
    // API'i tahmin et (klup-envanter-api.onrender.com gibi).
    const host = typeof window !== 'undefined' ? window.location.hostname : ''
    if (host.includes('onrender.com')) return `https://klup-envanter-api.onrender.com`
    if (host.includes('workers.dev') || host.includes('pages.dev')) return `https://klup-envanter-api.onrender.com`
    return 'http://127.0.0.1:8000'
})()
/* Vitrin model dosyalari da ayni API'den gelir: kullanici aginda
   GitHub'a erisim yok (ERR_CONNECTION_RESET) ve model bos kaliyor.
   `/api/v1` oneki zaten API sabitinin icinde mi diye bak. */
const API_BASE = API.endsWith('/api/v1') ? API : `${API}/api/v1`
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
/** Sekme başlığı + tarayıcı sekmesi adı: tek kaynaktan (uzun ternary zinciri yerine). */
export const viewTitles: Record<string, string> = {
  // Başlıklar sol menüdeki adlarla AYNI: eskiden menüde "Görevler" yazıp
  // sayfada "Ekip panosu" görünüyordu; kullanıcı doğru yerde mi emin olamıyordu.
  overview: 'Panel özeti',
  resume: 'Devam et',
  inventory: 'Stok listesi',
  plans: 'CZAL Defter · Takvim',
  notes: 'CZAL Defter',
  board: 'Görevler',
  loans: 'Ödünç (zimmet)',
  map: 'Yerleşim',
  club: 'Duyurular',
  team: 'Ekip rehberi',
  members: 'Üyeler',
  maintenance: 'Bakım',
  code: 'Kod arşivi',
  admin: 'Yönetim',
  settings: 'Hesabım',
  showroom: 'Vitrin (3B)',
}
/**
 * Alan etiketleri — SADİ DİL.
 * Kullanıcı geri bildirimi: "kategori ne demek, az anlaşılır, ben bile
 * zorlanıyorum". Teknik terimler (Kategori, Konum, Durum…) günlük kullanıcıyı
 * durduruyordu. Etiketler artık SORUYU cevaplıyor: "ne yazıyorum?"
 */
const fieldLabels: Record<string, string> = {
  username: 'Kullanıcı adı', email: 'E-posta', role: 'Yetki', category: 'Üyelik tipi',
  team_role: 'Bölüm (yazılım / mekanik)', project_association: 'Proje / ekip', active: 'Hesap açık',
  name: 'Adı', description: 'Kısa açıklama', grade: 'Sınıf / Bölüm', title: 'Başlığı',
  summary: 'Özet', content: 'İçerik', date: 'Tarih', status: 'Durumu',
  repository_url: 'Depo adresi', language: 'Programlama dili', version: 'Sürüm', published: 'Yayında',
  image_url: 'Fotoğraf adresi', avatar_url: 'Profil fotoğrafı (URL)', start_date: 'Başlangıç tarihi', end_date: 'Bitiş tarihi',
  // Raf/oda formu: teknik "kind" ve "slots" terimleri açıklanıyor.
  kind: 'Burası ne?', slots: 'Kaç göz var?',
}
const selectOptions: Record<string, Record<string, string>> = {
  category: { student: 'Öğrenci', alumni: 'Mezun', teacher: 'Öğretmen', other: 'Diğer' },
  status: { draft: 'Taslak', published: 'Yayında', archived: 'Arşiv' },
}
/** Her alanın altında görünecek ipucu metinleri `fieldHints` sözlüğünde
 *  tanımlıdır (form render'ı oradan okur); ayrı sözlük gerekmez. */
const planStatusLabels: Record<string, string> = {
  planned: 'Planlandı', active: '▶️ Devam ediyor', done: 'Tamamlandı',
}
/** Raf türü seçenekleri (yönetim paneli "Raflar & odalar" formu). */
const locationKindOptions: Record<string, string> = {
  shelf: 'Raf (A3, B2…)', cabinet: 'Dolap', room: 'Oda', storage: 'Depo',
}
/** Görev durumu seçenekleri (yönetim paneli "Görevler" formu). */
const taskStatusOptions: Record<string, string> = {
  todo: 'Başlanmadı', in_progress: 'Sürüyor', done: 'Tamamlandı', blocked: 'Takıldı',
}
/**
 * specs JSON'undan ekipman türü etiketi.
 * Ürün ekleme paneli türü (Bilgisayar / Elektronik / Mekanik eşya) JSON içine
 * `tur` olarak yazılır; şemaya alan eklemeden ayrımın görünmesini sağlar.
 */
function itemTypeLabel(specs?: string | null) {
  if (!specs) return ''
  try {
    const parsed = JSON.parse(specs) as Record<string, unknown>
    return typeof parsed.tur === 'string' ? parsed.tur : ''
  } catch {
    return ''
  }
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
  const [view, setView] = useState<View>('overview')
  // Tema varsayılanı KOYU: `index.html` önyükleyicisiyle aynı kural.
  // Eskiden burası hep 'light' açılıyordu; koyu tema kullanan biri ilk karede
  // açık zemin görüp "amber flaş" sanıyordu (React `useEffect` sonradan düzeltiyordu).
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('theme')
      if (saved === 'light' || saved === 'dark') return saved
      if (window.matchMedia?.('(prefers-color-scheme: light)').matches) return 'light'
    } catch { /* gizli mod: localStorage yasaklı */ }
    return 'dark'
  })
  // "Masadan kalktım" (uzaklaşma) ekranı: süre tarayıcıda saklanır (bkz. src/away.ts).
  const [awayUntil, setAwayUntil] = useState<number | null>(() => readAwayUntil())
  const [awayOpen, setAwayOpen] = useState(false)
  const [me, setMe] = useState<any | null>(null)
  // Cikis yapmadan siteye donmek icin: token varken PublicHome gosterilir.
  const [showPublic, setShowPublic] = useState(false)
  // Ayarlar tercihleri (localStorage'da saklanir).
  const [motion, setMotion] = useState<'on' | 'off'>(() => (localStorage.getItem('motion') as 'on' | 'off') || 'on')
  const [autoplay, setAutoplay] = useState<'on' | 'off'>(() => (localStorage.getItem('autoplay') as 'on' | 'off') || 'on')
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('theme', theme)
  }, [theme])
  useEffect(() => {
    document.documentElement.dataset.motion = motion
    localStorage.setItem('motion', motion)
  }, [motion])
  useEffect(() => {
    localStorage.setItem('autoplay', autoplay)
  }, [autoplay])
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
  /** Kulüp alanları (oda/raf/kutu): ürün eklerken konum seçilebilsin. */
  const [locations, setLocations] = useState<any[]>([])
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [feed, setFeed] = useState<Publication[]>([])
  const [users, setUsers] = useState<any[]>([])
  const [plans, setPlans] = useState<Plan[]>([])
  const [search, setSearch] = useState('')
  /** Her rol icin acik uye dizini (e-posta/telefon icermez). */
  const [directory, setDirectory] = useState<DirectoryEntry[]>([])
  /** /items/low-stock ucundan gelen minimumun altindaki urunler. */
  const [lowStock, setLowStock] = useState<Item[]>([])
  const [qrItem, setQrItem] = useState<Item | null>(null)
  const [assignDueDate, setAssignDueDate] = useState('')
  // Mobilde kayan menü (hamburger) açık mı?
  const [navOpen, setNavOpen] = useState(false)
  // Menüdeki "Sohbet" girdisinin açma sinyali ve okunmamış rozeti.
  // Sohbet bir `view` DEĞİLDİR (yüzen çekmece), bu yüzden sayaç ile
  // haberleşir: menü artırır, ChatWidget izleyip açılır.
  const [chatSignal, setChatSignal] = useState(0)
  const [chatUnread, setChatUnread] = useState(0)
  // Envanter ekranındaki "Ürün ekle" paneli açık mı? (Üst barda sürekli
  // duran "Ürün ekle" düğmesi kaldırıldı: panel istenince açılır.)
  const [addOpen, setAddOpen] = useState(false)
  /** Sayfa değiştirir ve mobil menüyü kapatır. */
  function go(next: View) {
    setView(next)
    setNavOpen(false)
  }
  // Mobil menü açıkken arka plan kaymasın; Esc ile kapansın.
  useEffect(() => {
    if (!navOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setNavOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [navOpen])
  // Geniş ekrana dönünce menüyü kilitli bırakma.
  useEffect(() => {
    const onResize = () => { if (window.innerWidth > 900) setNavOpen(false) }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  // Son veri çekiliş zamanı (üst bar damgası) + elle yenileme durumu.
  const [lastSync, setLastSync] = useState<number | null>(null)
  const [syncing, setSyncing] = useState(false)
  /** refreshNow'un çift tıklama/kısayolla üst üste tetiklenmesini engeller. */
  const syncingRef = useRef(false)
  const searchRef = useRef<HTMLInputElement | null>(null)
  /** İlk veri geldi mi? Gelene kadar iskelet gösterilir (boş ekran yerine). */
  const [booted, setBooted] = useState(false)
  /** İlk yükleme uzun sürdüyse "sunucu uyanıyor" açıklaması göster. */
  const [slowBoot, setSlowBoot] = useState(false)
  /** API'ye ulaşılamıyorsa açık hata mesajı göster. */
  const [apiDown, setApiDown] = useState<string | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [cmdOpen, setCmdOpen] = useState(false)
  const [authConfig, setAuthConfig] = useState<AuthConfig | null>(null)
  const [loginLockSeconds, setLoginLockSeconds] = useState(0)
  const [loginUnverifiedId, setLoginUnverifiedId] = useState('')
  const [emailVerifyOpen, setEmailVerifyOpen] = useState(false)
  const [emailVerifyIdentifier, setEmailVerifyIdentifier] = useState('')
  const [emailVerifyHint, setEmailVerifyHint] = useState('')
  const [emailVerifyNotice, setEmailVerifyNotice] = useState('')
  const [emailVerifyCooldown, setEmailVerifyCooldown] = useState(0)
  const loadAuthConfig = useCallback(async () => {
    try {
      const res = await fetch(`${API}/api/v1/auth/config`)
      if (!res.ok) return
      const data = await res.json().catch(() => null)
      if (data && typeof data === 'object') {
        setAuthConfig({
          mail_enabled: Boolean(data.mail_enabled),
          mail_provider: typeof data.mail_provider === 'string' ? data.mail_provider : 'none',
          email_verification_required: Boolean(data.email_verification_required),
          bruteforce_protection: Boolean(data.bruteforce_protection),
        })
      }
    } catch { /* eski backend veya uyku modu */ }
  }, [])
  useEffect(() => {
    void loadAuthConfig()
  }, [loadAuthConfig])
  useEffect(() => {
    if (loginLockSeconds <= 0) return
    const id = window.setInterval(() => {
      setLoginLockSeconds((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(id)
  }, [loginLockSeconds])
  const { askText, askConfirm, dialog } = useAsk()
  // Ürün ekleme / talep / arıza kaydı gibi çok alanlı akışlar için tek pencere.
  const { askForm, formDialog } = useForm()
  // Klavye kısayolları: "/" aramaya, "Ctrl/Cmd+K" komut paleti, "R" yenile, "?" yardım, "Esc" kapat.
  useHotkeys({
    focusSearch: () => { go('inventory'); window.setTimeout(() => searchRef.current?.focus(), 60) },
    toggleMenu: () => setCmdOpen((v) => !v),
    refresh: () => refreshNow(),
    help: () => setHelpOpen(true),
    close: () => {
      setCmdOpen(false)
      setNavOpen(false)
      setHelpOpen(false)
      setSelectedItem(null)
      setEditItem(null)
      setQrItem(null)
    },
  })
  function refreshNow() {
    if (syncingRef.current) return
    syncingRef.current = true
    setSyncing(true)
    void loadPrivateData().finally(() => {
      syncingRef.current = false
      setSyncing(false)
    })
  }
  /** Çıkış artık doğrudan değil: yanlışlıkla oturum kapatmayı önleyen onay. */
  async function confirmLogout() {
    const ok = await askConfirm({
      title: 'Çıkış yapılsın mı?',
      body: 'Tekrar giriş yapman gerekecek. Stok ve zimmet kayıtları etkilenmez.',
      confirmText: 'Çıkış yap',
    })
    if (ok) logout()
  }
  // Görünür sekmeye dönüldüğünde veri eskimişse sessizce tazele
  // (telefonda uygulama arka planda kalınca stok/zimmet bayat kalıyordu).
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      if (!lastSync || Date.now() - lastSync > 60000) refreshNow()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
    // lastSync değişince dinleyici tazelenir; refreshNow ref ile korunur.
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- refreshNow ref ile sabitlendi; sadece son senkron değişince yeniden bağlan
  }, [lastSync, token])
  // Tarayıcı sekme adı hangi sayfada olduğunu söylesin.
  useEffect(() => {
    if (!token || showPublic) {
      document.title = !token && showLogin
        ? `${authMode === 'register' ? 'Kayıt ol' : 'Giriş yap'} · CZAL Software`
        : 'CZAL Software · Kulüp Portalı'
      return
    }
    document.title = `${viewTitles[view] ?? 'Panel'} · CZAL Kulüp`
  }, [token, showPublic, showLogin, authMode, view])
  // İlk yükleme uzarsa açıklama göster (kullanıcı "site bozuk" sanmasın).
  useEffect(() => {
    if (booted) { setSlowBoot(false); return }
    const id = window.setTimeout(() => setSlowBoot(true), 4000)
    return () => window.clearTimeout(id)
  }, [booted])
  const [selectedItem, setSelectedItem] = useState<Item | null>(null)
  const [assignUserId, setAssignUserId] = useState('')
  const [assignQty, setAssignQty] = useState('1')
  const [showAssignModal, setShowAssignModal] = useState(false)
  const [editItem, setEditItem] = useState<Item | null>(null)
  const [editForm, setEditForm] = useState({ name: '', min_quantity: 0, status: 'available', image_url: '', specs: '' })
  const headers = (json = false) => ({
    Authorization: `Bearer ${token ?? ''}`,
    ...(json ? { 'Content-Type': 'application/json' } : {}),
  })
  /**
   * Access token suresi dolduysa refresh token ile sessizce yeniler.
   * Backend refresh ucu pasif hesabi reddettigi icin yeni token gelmezse
   * false doner ve kullanici cikis yapar.
   */
  async function refreshSession(): Promise<boolean> {
    const stored = localStorage.getItem('refresh_token')
    if (!stored) return false
    try {
      const response = await fetch(`${API}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: stored }),
      })
      if (!response.ok) return false
      const data = await response.json().catch(() => null)
      if (!data?.access_token) return false
      localStorage.setItem('access_token', data.access_token)
      if (data.refresh_token) localStorage.setItem('refresh_token', data.refresh_token)
      setToken(data.access_token)
      return true
    } catch {
      return false
    }
  }
  async function request(path: string, options: RequestInit = {}, allowRefresh = true) {
    let response: Response
    try {
      response = await fetch(`${API}${path}`, {
        ...options,
        headers: { ...headers(Boolean(options.body)), ...(options.headers ?? {}) },
      })
    } catch {
      // Render ÜCRETSİZ plan konteyneri ~15 dk hareketsizlik sonrası UYUTUR.
      // İlk istek bağlantı reddiyle (fetch reject) karşılaşır ve kullanıcı
      // "Sunucuya ulaşılamadı" hatasıyla kalır — oysa sunucu 30-60 sn
      // içinde kendiliğinden uyanır. Çözüm: uyanana kadar otomatik bekle ve
      // TEKRAR DENE. Kullanıcı "hata" görmek yerine kısa bir bekleme yaşar.
      const uyandi = await waitForServer()
      if (uyandi) return request(path, options, allowRefresh)
      throw new Error('Sunucuya ulaşılamadı. Backend uyanıyor olabilir; biraz sonra tekrar deneyin. İnternet bağlantınızı ve API adresini kontrol edin.')
    }
    if (response.status === 401) {
      // 401 = access token gecersiz/suresi dolmus olabilir; bir kez yenile.
      if (allowRefresh && (await refreshSession())) {
        return request(path, options, false)
      }
      localStorage.removeItem('refresh_token')
      logout()
      throw new Error('Oturum süresi doldu. Lütfen tekrar giriş yap.')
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
  // ── Render ücretsiz plan "uyanma" yardımcıları ────────────────────────
  // Render Free'da konteyner ~15 dk hareketsizlikten sonra UYUR. Bu bir
  // platform kısıtıdır, kodla TAMAMEN kaldırılamaz; iki şey yapılabilir:
  //   1) Kullanıcıyı bekletmemek: uyurken gelen istekler hata vermek yerine
  //      sunucu uyanana kadar beklenir ve sessizce tekrar denenir.
  //   2) Sık uyumasını önlemek: kullanıcı sayfayı açık bıraktığı sürece
  //      periyodik `/health` isteği atılır (aşağıdaki keep-alive).
  async function waitForServer(maxWaitMs = 15_000) {
    const baslangic = Date.now()
    // İlk ping 750ms sonra: Render konteyneri 1-2 sn içinde ayağa kalkabiliyor;
    // 1.5s'te başlamak gereksiz bir yarım saniye kaybıydı.
    let bekleme = 750
    while (Date.now() - baslangic < maxWaitMs) {
      await new Promise((r) => setTimeout(r, bekleme))
      try {
        const r = await fetch(`${API}/api/health`, { method: 'GET' })
        if (r.ok) return true
      } catch { /* hâlâ uyuyor, tekrar dene */ }
      // Kademeli artış: 0.75s → 1.1s → 1.7s… (en fazla 5s).
      bekleme = Math.min(bekleme * 1.5, 5000)
    }
    return false
  }

  // Başlangıçta API'ye ulaşılamıyorsa kullanıcıya açık bir hata göster (site "bozuk" sanılmasın).
  useEffect(() => {
    let kontrolEtti = false
    async function kontrolEt() {
      if (kontrolEtti) return
      kontrolEtti = true
      try {
        const r = await fetch(`${API}/api/health`, { method: 'GET' })
        if (!r.ok) setApiDown('API sunucusu yanıt vermiyor (HTTP ' + r.status + ')')
      } catch {
        setApiDown(`API'ye ulaşılamadı: ${API}\n\nLütfen şunları kontrol edin:\n1. Backend servisi çalışıyor mu? (https://klup-envanter-api.onrender.com/health)\n2. VITE_API_URL ortam değişkeni Render'da tanımlandı mı?\n3. CORS_ORIGINS bu frontend adresini kapsıyor mu?`)
      }
    }
    void kontrolEt()
  }, [])

  // Sıcak tutma: sekme açıkken 5 dakikada bir ucuz `/health` isteği.
  // Render'ın uyutma süresi ~15 dk olduğu için bu, kulüpte açık bırakılan
  // bir sekmede uyku başlamasını engeller. Sekme arka plandayken (gizli)
  // tarayıcı zamanlayıcıları kısıtlar; o yüzden görünürlüğe dönüşte de
  // bir kez uyandırma isteği atılır.
  //
  // EK: oturum OLMADAN da (giriş ekranında) bir kez ping atılır — kullanıcı
  // kullanıcı adı-yazarken sunucu uyanmaya başlar; "Giriş" düğmesine basınca
  // cold-start bekleme büyük ölçüde bitmiş olur.
  useEffect(() => {
    void fetch(`${API}/api/health`, { method: 'GET' }).catch(() => {})
    if (!token) return
    const ping = () => { void fetch(`${API}/api/health`, { method: 'GET' }).catch(() => {}) }
    const id = window.setInterval(ping, 5 * 60_000)
    const onGorunur = () => { if (document.visibilityState === 'visible') ping() }
    document.addEventListener('visibilitychange', onGorunur)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onGorunur)
    }
  }, [token])

  // `useCallback`: `veriDegisti` bu fonksiyona bağlı; her render'da yeni
  // bir kimlik alırsa sayaç state'i gereksiz yere tetiklenirdi.
  const loadPrivateData = useCallback(async () => {
    if (!token) return
    try {
      // TEK DALGA: rollerden bağımsız 9 istek paralel gider; yalnızca
      // `/auth/users` ROL KOŞULLU olduğu için `me` yanıtını bekler. Eski düzen
      // (4 istek → bitmesini bekle → 7 istek) cold-start'te iki uzun seri
      // tur demekti; ilk açılış hissi burada belirgin şekilde kısalır.
      const [i, c, a, m, ann, ach, pln, dir, low, loc] = await Promise.all([
        request('/api/v1/items'),
        request('/api/v1/categories'),
        request('/api/v1/assignments'),
        request('/api/v1/auth/me'),
        request('/api/v1/announcements').catch(() => []),
        request('/api/v1/achievements').catch(() => []),
        request('/api/v1/plans').catch(() => []),
        // Uye dizini herkese acik (hassas veri icermeyen minimal liste).
        request('/api/v1/auth/directory').catch(() => []),
        request('/api/v1/items/low-stock').catch(() => []),
        // Konumlar (ürün ekleme formundaki "Nerede duruyor?" seçicisi için).
        request('/api/v1/locations').catch(() => []),
      ])
      setItems(i)
      setCategories(c)
      setAssignments(a)
      setMe(m)
      // Kulup icerigi her rol icin acik: junior da besleme gorebilsin.
      const canListUsers = m?.role === 'admin' || m?.role === 'senior'
      const usr = canListUsers
        ? await request('/api/v1/auth/users').catch(() => [])
        : []
      const merged = [...(ann as Publication[]), ...(ach as Publication[])]
        .sort((x, y) => String(y.date).localeCompare(String(x.date)))
      setFeed(merged)
      setUsers(usr as any[])
      setPlans(pln as Plan[])
      setDirectory(dir as DirectoryEntry[])
      setLowStock(low as Item[])
      setLocations(loc as any[])
      setLastSync(Date.now())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Veriler yüklenemedi.')
    }
  }, [token])
  /**
   * VERİ DEĞİŞTİ SİNYALİ — her yazma işleminden sonra tazelemeyi garanti eder.
   *
   * KULLANICI GERİ BİLDİRİMİ: "HERHANGİ BİR DEĞİŞİKLİKTEN SONRA SİTE
   * KENDİNİ OTO YENİLESİN, ESKİ ŞEYLERİ GÖSTERİYOR".
   *
   * Sorun iki katmanlıydı:
   *   1) Yazma yapan BİRÇOK bileşen `loadPrivateData()` çağırmıyordu
   *      (ör. yönetim paneli kendi satırlarını çekiyor, ekip panosu kendi
   *      durumunu tutuyor). Değişiklik yapılıyor ama ekran eski veriyi
   *      gösteriyordu.
   *   2) `loadPrivateData` 15 uç çekiyordu; her seferinde hepsini tazelemek
   *      hem yavaştı hem gereksiz 15 istek demekti.
   *
   * Çözüm: her yazma işlemi `veriDegisti()` çağırır. Bu fonksiyon hem
   * ENVANTER verisini tazazeler hem de `veriSurumu` sayacını artırır.
   * Sayaç, veriye bağlı tüm listeleri (envanter, ekip panosu, yönetim
   * listeleri) yeniden çekmeye zorlar — böylece HİÇBİR bileşen kendi
   * başına `loadPrivateData` çağırmak zorunda kalmaz ve hiçbiri unutmaz.
   */
  const [veriSurumu, setVeriSurumu] = useState(0)
  const veriDegisti = useCallback(async () => {
    setVeriSurumu((v) => v + 1)
    await loadPrivateData()
  }, [loadPrivateData])

  useEffect(() => {
    if (!token) { setBooted(true); return }
    // Yeni oturumda iskelet yeniden gösterilir.
    setBooted(false)
    void loadPrivateData().finally(() => setBooted(true))
    // loadPrivateData token'a bağlı çalışır; kimlik değişince yeniden çekilir.
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- yalnızca token (kimlik) değiştiğinde çek
  }, [token])
  function logout() {
    localStorage.removeItem('access_token')
    localStorage.removeItem('refresh_token')
    setToken(null)
    setItems([])
    setCategories([])
    setAssignments([])
    setFeed([])
    setUsers([])
    setPlans([])
    setDirectory([])
    setLowStock([])
    setLocations([])
    setQrItem(null)
    setMe(null)
    setView('overview')
    setShowPublic(false)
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
    setLoginUnverifiedId('')
    setEmailVerifyOpen(false)
    setEmailVerifyNotice('')
    setEmailVerifyCooldown(0)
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
    const submittedUser = regUsername.trim()
    const submittedEmail = regEmail.trim()
    try {
      const user = await request('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          username: submittedUser,
          email: submittedEmail,
          password: regPassword,
          category: regCategory,
          team_role: regTeamRole || null,
          project_association: null,
          full_name: regFullName,
          phone: regPhone,
        }),
      })
      const needsVerify = Boolean(
        authConfig?.email_verification_required || user?.email_verified === false,
      )
      // Kayit formundaki degerler (telefon vb.) ekranda kalmasin.
      setRegUsername('')
      setRegFullName('')
      setRegEmail('')
      setRegPassword('')
      setRegPhone('')
      setRegTeamRole('')
      setPassword('')
      setPwStrength(null)
      setUsername(submittedUser)
      if (needsVerify) {
        setEmailVerifyIdentifier(submittedEmail || submittedUser)
        setEmailVerifyHint(submittedEmail)
        setEmailVerifyNotice('Kayıt oluşturuldu! E-posta adresine gönderilen 6 haneli kodu gir.')
        setEmailVerifyCooldown(60)
        setEmailVerifyOpen(true)
      } else {
        setAuthMode('login')
        setNotice(`Başvurun alındı ${user.username}! Admin onayından sonra giriş yapabilirsin.`)
      }
    } catch (e) {
      setError(friendlyAuthError(e, 'Kayıt oluşturulamadı.'))
    } finally {
      setAuthBusy(false)
    }
  }
  async function login(event: FormEvent) {
    event.preventDefault()
    if (loginLockSeconds > 0) return
    setError('')
    setNotice('')
    setLoginUnverifiedId('')
    setAuthBusy(true)
    const cleanUsername = username.trim()
    try {
      const response = await fetch(`${API}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ username: cleanUsername, password }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        const detail = (body as any)?.detail
        const msg = Array.isArray(detail)
          ? detail.map((d: any) => d?.msg ?? JSON.stringify(d)).join(' | ')
          : (typeof detail === 'string' ? detail : 'Kullanıcı adı veya şifre hatalı.')
        if (response.status === 429) {
          const secs = extractRetryAfterSeconds(response.headers, msg, 60)
          setLoginLockSeconds(secs)
          return
        }
        const reasonHeader = response.headers.get('X-Auth-Reason')
        if (
          response.status === 403 &&
          (reasonHeader === 'email_unverified' || /doğrulanmamış/i.test(msg))
        ) {
          setLoginUnverifiedId(cleanUsername)
          setError(msg)
          return
        }
        throw new Error(msg)
      }
      localStorage.setItem('access_token', body.access_token)
      // Refresh token saklanir: access token dolunca oturum duser.
      if (body.refresh_token) localStorage.setItem('refresh_token', body.refresh_token)
      setToken(body.access_token)
      setLoginLockSeconds(0)
      setLoginUnverifiedId('')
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
  if (/doğrulanmamış|email_unverified/i.test(raw)) {
    return raw
  }
  if (/503|hazır değil|migration/i.test(raw)) {
    return 'Sunucu şu anda hazırlanıyor (veritabanı açılıyor). 1-2 dakika bekleyip tekrar deneyin.'
  }
  if (/Failed to fetch|ulaşılamadı|NetworkError/i.test(raw)) {
    return 'Sunucuya ulaşılamadı. İnternetinizi kontrol edip 30-60 sn sonra tekrar deneyin.'
  }
  if (/401|hatalı|Geçersiz/i.test(raw)) {
    return 'Kullanıcı adı veya şifre hatalı. Caps Lock açık olabilir mi?'
  }
  if (/403|onay/i.test(raw)) {
    return 'Hesabın admin onayı bekliyor. Onaylanınca giriş yapabilirsin.'
  }
  if (/zayıf/i.test(raw)) {
    return `${raw}`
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
        body: JSON.stringify({
          user_id: Number(assignUserId),
          quantity: Number(assignQty),
          // Bos birakiliyorsa gonderilmez (opsiyonel iade tarihi).
          ...(assignDueDate ? { due_date: assignDueDate } : {}),
        }),
      })
      setNotice('Zimmet kaydı oluşturuldu.')
      setShowAssignModal(false)
      setAssignUserId('')
      setAssignQty('1')
      setAssignDueDate('')
      await veriDegisti()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Zimmet işlemi başarısız.')
    }
  }
  /** Kismi veya tam iade: kalan adet kadar dondurulur, kayit kapanir. */
  async function returnAssignment(a: Assignment) {
    const outstanding = Math.max(1, a.quantity - (a.returned_quantity ?? 0))
    const raw = await askText({
      title: `“${itemById.get(a.item_id)?.name ?? 'Ürün'}” iadesi`,
      body: `Zimmet: ${a.quantity} adet · Kalan: ${outstanding} adet`,
      label: 'İade edilecek adet',
      defaultValue: String(outstanding),
      inputMode: 'numeric',
      hint: 'Tamamı için dokunmadan onayla.',
      confirmText: 'İadeyi al',
    })
    if (raw === null) return
    const qty = raw.trim() === '' ? outstanding : Number(raw)
    if (!Number.isInteger(qty) || qty <= 0 || qty > outstanding) {
      setError(`1 ile ${outstanding} arasında bir tam sayı gir.`)
      return
    }
    try {
      await request(`/api/v1/assignments/${a.id}/return`, {
        method: 'POST',
        body: JSON.stringify(qty === outstanding ? {} : { quantity: qty }),
      })
      setNotice(qty === outstanding
        ? 'Ekipman tam olarak iade alındı'
        : `Kısmi iade alındı: ${qty} adet (${outstanding - qty} adet hâlâ üyede).`)
      await veriDegisti()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'İade işlemi başarısız.')
    }
  }
  // ═══════════════════════════════════════════════════════════════
  //  KATEGORİ EKLEME kısayolu (envanter başlığındaki düğme)
  //  Ürün ekleme formu artık AddItemPanel içinde: orada kategori
  //  seçilir ya da "＋ Yeni kategori…" ile aynı adımda oluşturulur.
  // ═══════════════════════════════════════════════════════════════
  /** Envanter/ödünç ekranından tek adımda kategori ekleme kısayolu. */
  async function addCategory() {
    const name = await askText({
      title: 'Yeni kategori ekle',
      body: 'Kategori, envanterdeki ürünleri gruplar (örn. Elektronik, Mekanik Eşya). Ürün eklerken de aynı anda yeni kategori oluşturabilirsin.',
      label: 'Kategori adı',
      placeholder: 'örn. Elektronik',
      confirmText: 'Kategoriyi ekle',
    })
    if (name === null) return
    const clean = name.trim()
    if (!clean) { setError('Kategori adı boş olamaz.'); return }
    try {
      await request('/api/v1/categories', { method: 'POST', body: JSON.stringify({ name: clean }) })
      setNotice(`“${clean}” kategorisi eklendi`)
      await veriDegisti()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Kategori eklenemedi.')
    }
  }
  // ═══════════════════════════════════════════════════════════════
  //  ÜRÜN EKLEME artık AddItemPanel bileşeninde (aç/kapa panel).
  //  Üst barda sürekli duran "Ürün ekle" düğmesi kaldırıldı: kullanıcı
  //  ürün eklemek istediğinde Envanter ekranındaki paneli kendi açar.
  // ═══════════════════════════════════════════════════════════════
  /** Envanter ekranındaki "Ürün ekle" panelini açar (başka ekrandan çağrılabilir). */
  function openAddItem() {
    setAddOpen(true)
    if (view !== 'inventory') go('inventory')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  /** Envanter düzenleme modalini açar. */
  function openEdit(item: Item) {
    setEditItem(item)
    setEditForm({
      name: item.name, min_quantity: item.min_quantity,
      status: item.status, image_url: item.image_url ?? '', specs: item.specs ?? '',
    })
  }
  async function saveItem(event: FormEvent) {
    event.preventDefault()
    if (!editItem) return
    try {
      await request(`/api/v1/items/${editItem.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editForm.name,
          // Miktar burada GONDERILMEZ: stok yalnizca hareket kaydiyla oynar.
          min_quantity: Number(editForm.min_quantity),
          status: editForm.status,
          // Bos birakilan gorsel linki kaldirilir; dosya yukleme yok, sadece URL.
          image_url: editForm.image_url.trim() || null,
          // Specs JSON olmali; gecersizse null (bos) gonderilir.
          specs: (() => {
            const raw = editForm.specs.trim()
            if (!raw) return null
            try { JSON.parse(raw); return raw } catch { return null }
          })(),
        }),
      })
      setNotice('Ürün güncellendi.')
      setEditItem(null)
      await veriDegisti()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ürün güncellenemedi.')
    }
  }
  /** Silme kritik ve admin onaylidir: iki adimli yazili onay alinir. */
  async function deleteItem(item: Item) {
    if (me?.role !== 'admin') {
      setError('Ürün silme yalnızca admin yetkisiyle yapılabilir.')
      return
    }
    // Tek kutuda yazılı onay: iki ayrı native pencere yerine (SİL yazılmadan onay kapalı).
    const typed = await askText({
      title: `“${item.name}” silinsin mi?`,
      body: 'Bu işlem geri alınamaz ve admin onayı gerektirir.',
      tone: 'danger',
      label: 'Onay metni',
      requireText: 'SİL',
      placeholder: 'SİL',
      confirmText: 'Kalıcı olarak sil',
    })
    if (typed !== 'SİL') {
      setNotice('Silme iptal edildi.')
      return
    }
    try {
      await request(`/api/v1/items/${item.id}`, { method: 'DELETE' })
      setNotice('Ürün silindi (admin onayıyla).')
      await veriDegisti()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ürün silinemedi.')
    }
  }
  /** Hızlı stok girişi: sayıyı artırır ve hareket kaydı düşürür. */
  async function restock(item: Item) {
    const raw = await askText({
      title: `“${item.name}” stok girişi`,
      body: `Şu anki stok: ${item.quantity} adet · Minimum: ${item.min_quantity}`,
      label: 'Eklenecek adet',
      defaultValue: '1',
      inputMode: 'numeric',
      confirmText: 'Stok gir',
    })
    if (raw === null || raw.trim() === '') return
    const qty = Number(raw)
    if (!Number.isInteger(qty) || qty <= 0) { setError('Pozitif bir tam sayı gir.'); return }
    try {
      await request('/api/v1/stock-movements', {
        method: 'POST',
        body: JSON.stringify({ item_id: item.id, movement_type: 'stock_in', quantity: qty, reason: 'Manuel stok girişi' }),
      })
      setNotice(`${item.name}: +${qty} adet giriş yapıldı.`)
      await veriDegisti()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Stok girişi yapılamadı.')
    }
  }
  /** Stok çıkışı: parça/film/sarf alınabilir — miktar azalır, hareket kaydı düşer. */
  async function consume(item: Item) {
    const raw = await askText({
      title: `“${item.name}” stok çıkışı`,
      body: `Stokta ${item.quantity} adet var. Çıkış sebebi kayda geçer.`,
      label: 'Çıkacak adet',
      defaultValue: '1',
      inputMode: 'numeric',
      confirmText: 'Devam',
    })
    if (raw === null || raw.trim() === '') return
    const qty = Number(raw)
    if (!Number.isInteger(qty) || qty <= 0) { setError('Pozitif bir tam sayı gir.'); return }
    const reason = await askText({
      title: 'Çıkış sebebi',
      label: 'Sebep',
      defaultValue: 'Stok çıkışı',
      placeholder: 'örn. parçalandı, harcandı, transfer edildi',
      confirmText: 'Çıkışı yap',
    })
    if (reason === null) return
    const reasonText = reason.trim() || 'Stok çıkışı'
    try {
      await request('/api/v1/stock-movements', {
        method: 'POST',
        body: JSON.stringify({ item_id: item.id, movement_type: 'stock_out', quantity: qty, reason: reasonText }),
      })
      setNotice(`${item.name}: -${qty} adet çıkış yapıldı (${reasonText}).`)
      await veriDegisti()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Stok çıkışı yapılamadı.')
    }
  }
  async function downloadCsv(kind: 'inventory' | 'movements' | 'members' | 'categories') {
    try {
      const response = await fetch(`${API}/api/v1/exports/${kind}.csv`, {
        headers: headers(false),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        throw new Error(typeof body?.detail === 'string' ? body.detail : 'Dışa aktarma başarısız.')
      }
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${kind}.csv`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Dışa aktarma başarısız.')
    }
  }
  // Envanter arama: ad, seri no ve kategori; sıralama seçenekleri.
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [sortBy, setSortBy] = useState<'name' | 'stock' | 'low' | 'new'>('name')
  const [inventoryTab, setInventoryTab] = useState<'items' | 'shelves' | 'low' | 'loans'>('items')
  const visibleItems = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR')
    const catName = (id?: number | null) =>
      categories.find((c) => c.id === id)?.name.toLocaleLowerCase('tr-TR') ?? ''
    const locName = (id?: number | null) =>
      locations.find((l) => l.id === id)?.name?.toLocaleLowerCase('tr-TR') ?? ''
    const list = items.filter((i) => {
      const matchQuery = !q
        || i.name.toLocaleLowerCase('tr-TR').includes(q)
        || (i.serial_number ?? '').toLocaleLowerCase('tr-TR').includes(q)
        || catName(i.category_id).includes(q)
        || locName(i.location_id).includes(q)
      const matchCat = categoryFilter === 'all'
        || String(i.category_id ?? '') === categoryFilter
      return matchQuery && matchCat
    })
    const sorted = [...list]
    if (sortBy === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name, 'tr'))
    if (sortBy === 'stock') sorted.sort((a, b) => b.quantity - a.quantity)
    if (sortBy === 'low') sorted.sort((a, b) => (a.quantity - a.min_quantity) - (b.quantity - b.min_quantity))
    if (sortBy === 'new') sorted.sort((a, b) => b.id - a.id)
    return sorted
  }, [items, categories, locations, search, categoryFilter, sortBy])
  const activeAssignments = assignments.filter((a) => !a.returned_at)
  // Dusuk stok listesi backend'den gelir (/items/low-stock); bos donerse
  // istemci tarafi filtre yedek olarak kullanilir.
  const lowStockItems = lowStock.length
    ? lowStock
    : items.filter((i) => i.quantity <= i.min_quantity)
  const staff = isStaff(me?.role)
  // Panel özeti istatistikleri: tek istek, veri değişince tazelenir.
  const overviewStats = useOverviewStats(request, Boolean(token) && staff, veriSurumu)
  /**
   * Mobil alt gezinme çubuğu (5 yuva: 4 sık sayfa + Menü çekmecesi).
   *
   * 16 sekmeyi tek şeride sığdırmak yatay taşmaya ve kırpılmaya yol açıyordu.
   * Telefonda en sık kullanılan 4 ekran sabit alt çubukta kalır; diğer tüm
   * sayfalar, Kod Arena bağlantısı ve tema/çıkış "Menü" çekmecesinden açılır.
   */
  const mobileTabs = useMemo<MobileTabItem[]>(() => [
    { id: 'overview', label: 'Panel', iconName: 'dashboard' },
    { id: 'inventory', label: 'Stok', iconName: 'package', badge: lowStockItems.length },
    { id: 'loans', label: 'Zimmet', iconName: 'transfer' },
    { id: 'board', label: 'Görevler', iconName: 'tasks' },
    { id: '__menu__', label: 'Menü', iconName: 'menu' },
  ], [lowStockItems.length])
  const lastView = useLastView(view, [
    'overview', 'inventory', 'plans', 'board', 'club', 'members',
    'loans', 'maintenance', 'map', 'code', 'admin', 'team', 'settings', 'showroom',
  ])
  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const myActive = activeAssignments.filter((a) => a.user_id === me?.id)
  const userName = (id: number) => {
    if (id === me?.id) return me?.full_name || me?.username || 'Sen'
    return users.find((u) => u.id === id)?.full_name || users.find((u) => u.id === id)?.username || `Üye #${id}`
  }
  const activeMembers = users.filter((u) => u.active !== false).map((u) => ({
    id: u.id,
    name: u.full_name || u.username,
    full_name: u.full_name,
    team_role: u.team_role || roleName(u.role),
    role: u.role,
    grade: u.grade,
    category: u.category,
    avatar_url: u.avatar_url,
  }))
  const today = new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' })
  // Siteyi gör: cikis yapmadan herkese acik vitrine donus.
  if (token && showPublic) {
    return <PublicHome loggedIn autoplay={autoplay === 'on'} onEnter={() => setShowPublic(false)} onLogin={() => setShowPublic(false)} theme={theme} onToggleTheme={() => setTheme(theme === 'light' ? 'dark' : 'light')} />
  }
  if (!token && !showLogin) {
    return (
      <PublicHome
        autoplay={autoplay === 'on'}
        onLogin={() => setShowLogin(true)}
        theme={theme}
        onToggleTheme={() => setTheme(theme === 'light' ? 'dark' : 'light')}
      />
    )
  }
  if (!token) {
    return (
      <main className="login-shell">
        <section className="login-panel">
          <div className="login-header">
            <span className="brand-badge"><span className="brand-mark">CZ</span><span className="brand-text">CZAL <em>Software</em></span></span>
            <button className="back-link" onClick={() => { setShowLogin(false); clearAuthForms() }}>← Ana sayfa</button>
            <button
              className="theme-toggle"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              title="Giriş yapmadan tema değiştir"
              aria-label="Tema değiştir"
            ><Icon name={theme === 'light' ? 'moon' : 'sun'} /></button>
          </div>
          <div className="login-copy">
            <p className="eyebrow">CZAL SOFTWARE · KULÜP İŞLETİM SİSTEMİ</p>
            <h1>Envanterin<br /><em>tek görünümü.</em></h1>
            <p>Ekipman, stok, zimmet ve kulüp içeriğini tek panelden yönet.</p>
          </div>
          {emailVerifyOpen ? (
            <EmailVerifyBox
              apiBase={API}
              identifier={emailVerifyIdentifier}
              emailHint={emailVerifyHint}
              initialNotice={emailVerifyNotice}
              initialCooldownSec={emailVerifyCooldown}
              onVerified={(res) => {
                setEmailVerifyOpen(false)
                setAuthMode('login')
                setLoginUnverifiedId('')
                setError('')
                setUsername(emailVerifyIdentifier)
                setNotice(
                  res.active === false
                    ? 'E-posta adresin doğrulandı! Admin onayından sonra giriş yapabilirsin.'
                    : (res.message ?? 'E-posta adresin doğrulandı! Şimdi giriş yapabilirsin.'),
                )
              }}
              onBackToLogin={() => {
                setEmailVerifyOpen(false)
                setAuthMode('login')
                setError('')
              }}
            />
          ) : (
            <>
          <div className="auth-switch">
            <button type="button" className={authMode === 'login' ? 'selected' : ''} onClick={() => { setAuthMode('login'); clearAuthForms() }}>Giriş yap</button>
            <button type="button" className={authMode === 'register' ? 'selected' : ''} onClick={() => { setAuthMode('register'); clearAuthForms() }}>Kayıt ol</button>
          </div>
          
                    <form onSubmit={authMode === 'login' ? login : register}>
            {authMode === 'register' && (
              <>
                <label>Ad Soyad<input value={regFullName} onChange={(e) => setRegFullName(e.target.value)} required placeholder="İsim yazınız" /></label>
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
                <label>Bölümün (ne iş yapıyorsun)
                  <select value={regTeamRole} onChange={(e) => setRegTeamRole(e.target.value)}>
                    <option value="">Seçiniz… (opsiyonel)</option>
                    {departmentSelectOptions(regTeamRole).map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                  <small className="hint">Seçtiğin bölüme göre arka plandaki filigran değişir.</small>
                </label>
              </>
            )}
            <label>Kullanıcı adı<input value={authMode === 'login' ? username : regUsername} onChange={(e) => authMode === 'login' ? setUsername(e.target.value) : setRegUsername(e.target.value)} required placeholder={authMode === 'login' ? 'kullanıcı adı' : 'benzersiz bir ad seç'} /></label>
            {authMode === 'login' ? (
              <>
                <label className="pw-label" htmlFor="login-password">Şifre</label>
                  <span className="password-wrap">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyUp={(e) => capsLockCheck(e, setCapsLockOn)}
                      required
                      placeholder="••••••••"
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-controls="login-password"
                      aria-pressed={showPassword}
                      aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                      title={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                    >
                      <Icon name={showPassword ? 'viewOff' : 'view'} />
                    </button>
                  </span>
                {capsLockOn && <p className="hint warning">Caps Lock açık görünüyor — şifreni kontrol et.</p>}
              </>
            ) : (
              <>
                <label className="pw-label" htmlFor="reg-password">Şifre (en az 8 karakter)</label>
                  <span className="password-wrap">
                    <input
                      id="reg-password"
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
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowRegPassword((v) => !v)}
                      aria-controls="reg-password"
                      aria-pressed={showRegPassword}
                      aria-label={showRegPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                      title={showRegPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                    >
                      <Icon name={showRegPassword ? 'viewOff' : 'view'} />
                    </button>
                  </span>
                {regPassword && pwStrength && (
                  <div className={`pw-meter level-${pwStrength.score}`} role="status" aria-live="polite">
                    <div className="pw-bars" aria-hidden="true">
                      {[0, 1, 2, 3].map((i) => (
                        <span key={i} className={i < pwStrength.score ? 'on' : ''} />
                      ))}
                    </div>
                    <p className="pw-label">
                      Şifre gücü: <strong>{pwStrength.label}</strong>
                      {pwStrength.score >= 3 ? '' : ''}
                    </p>
                    {pwStrength.feedback.length > 0 && pwStrength.score < 3 && (
                      <ul className="pw-tips">
                        {pwStrength.feedback.slice(0, 2).map((tip) => <li key={tip}>{tip}</li>)}
                      </ul>
                    )}
                  </div>
                )}
                {regCapsLockOn && <p className="hint warning">Caps Lock açık görünüyor — şifreni kontrol et.</p>}
              </>
            )}
            {authMode === 'login' && loginLockSeconds > 0 && (
              <p className="error auth-lockout" role="alert">
                Çok fazla hatalı deneme. <strong>{loginLockSeconds} saniye</strong> sonra tekrar deneyebilirsin.
              </p>
            )}
            {error && <p className="error" role="alert">{error}</p>}
            {authMode === 'login' && loginUnverifiedId && (
              <button
                type="button"
                className="outline-button verify-inline-btn"
                onClick={() => {
                  setEmailVerifyIdentifier(loginUnverifiedId)
                  setEmailVerifyHint(loginUnverifiedId.includes('@') ? loginUnverifiedId : '')
                  setEmailVerifyNotice('Gelen kutundaki 6 haneli kodu gir veya yeni kod iste.')
                  setEmailVerifyCooldown(0)
                  setError('')
                  setEmailVerifyOpen(true)
                }}
              >
                E-postayı doğrula
              </button>
            )}
            {notice && <p className="success-note" role="status">{notice}</p>}
            <button className="primary-button" disabled={authBusy || (authMode === 'login' && loginLockSeconds > 0)}>
              {authBusy ? (
                <><span className="spinner" aria-hidden="true" /> Lütfen bekleyin…</>
              ) : authMode === 'login' && loginLockSeconds > 0
                ? `Bekleyin (${loginLockSeconds}s)`
                : authMode === 'login' ? 'Panele gir →' : 'Başvuru gönder →'}
            </button>
          </form>
          <p className="muted">
            {authMode === 'login' ? (
              <>Hesabın yok mu? <button type="button" className="back-link" onClick={() => { setAuthMode('register'); clearAuthForms() }}>Kayıt ol</button></>
            ) : (
              <>Zaten hesabın var mı? <button type="button" className="back-link" onClick={() => { setAuthMode('login'); clearAuthForms() }}>Giriş yap</button></>
            )}
          </p>
            </>
          )}
        </section>
        <aside className="login-aside">
          <span className="aside-glow" />
          <strong>Fikirden ürüne,<br />birlikte üretiriz.</strong>
          <ul className="aside-list">
            <li><b>Onaylı üyelik</b> Başvurun admin onayından sonra aktifleşir.</li>
            <li><b>Rol tabanlı yetki</b> Junior, senior ve admin seviyeleri.</li>
            <li><b>Canlı stok</b> Zimmet ve stok hareketleri anında kayıtta.</li>
          </ul>
        </aside>
      </main>
    )
  }
  return (
    <main className="app-shell">
      {/* Mobil: menü açıkken arkayı karart */}
      {navOpen && <div className="nav-backdrop" onClick={() => setNavOpen(false)} aria-hidden="true" />}
      <Sidebar
        view={view}
        go={go}
        me={me}
        lowStockCount={lowStockItems.length}
        navOpen={navOpen}
        onClose={() => setNavOpen(false)}
        theme={theme}
        onToggleTheme={() => setTheme(theme === 'light' ? 'dark' : 'light')}
        onShowPublic={() => { setShowPublic(true); setNavOpen(false) }}
        onLogout={() => void confirmLogout()}
        /* Menüdeki ekstra "Sohbet" girdisi: yüzen sohbet çekmecesi bir
           GÖRÜNÜM olmadığı için `go()` ile açılamaz; sinyal artırılır ve
           `ChatWidget` kendi çekmecesini açar. */
        onOpenChat={() => setChatSignal((n) => n + 1)}
        chatUnread={chatUnread}
      />
      {/* Sayfa filigranı kaldırıldı: içeriğin ARKASINDA hareket eden motifler
          boş durum metinlerinin ve tabloların okunmasını zorlaştırıyordu. */}
      {/* Masadan kalktım: tam ekran animasyonlu bekleme ekranı. */}
      <AwayScreen
        open={awayOpen || Boolean(awayUntil)}
        until={awayUntil}
        name={me?.full_name || me?.username}
        onStart={(minutes) => {
          const until = awayUntilFromMinutes(minutes)
          setAwayUntil(until)
          writeAwayUntil(until)
          setAwayOpen(true)
        }}
        onReturn={() => { setAwayUntil(null); writeAwayUntil(null); setAwayOpen(false) }}
        onClose={() => setAwayOpen(false)}
      />
      {/* Sayfa gövdesi: `key={view}` sayfa değişince DOM düğümünü yeniden
          kurar; CSS geçiş animasyonu (pageEnter) böyle tetiklenir.
          Üstteki topbar bu sarmalayıcının DIŞINDA kalır — odak yönetimi
          bozulmaz. `motion: off` veya hareket azaltma tercihinde bu
          animasyon CSS tarafında devre dışı kalır. */}
      <section className="content">
        <header className="topbar">
          {/* Mobil hamburger: kayan menüyü açar (geniş ekranda gizli) */}
          <button
            className="menu-toggle"
            onClick={() => setNavOpen(true)}
            aria-label="Menüyü aç"
            aria-expanded={navOpen}
          >
            <Icon name="menu" size={18} />
          </button>
          <div className="topbar-title">
            <nav className="breadcrumb" aria-label="Konum">
              <span>CZAL</span>
              <Icon name="chevronRight" size={12} />
              <span>{NAV_GROUPS.find((g) => g.items.some((i) => i.view === view))?.title ?? 'Panel'}</span>
            </nav>
            <h2>{viewTitles[view] ?? 'Panel özeti'}</h2>
          </div>
          <div className="topbar-actions">
            <button
              type="button"
              className="cmdk-trigger"
              onClick={() => setCmdOpen(true)}
              aria-label="Hızlı arama ve komut paleti (Ctrl+K)"
              title="Hızlı arama ve komut paleti (Ctrl+K / ⌘K)"
            >
              <span className="cmdk-trigger-icon" aria-hidden="true"><Icon name="search" size={14} /></span>
              <span className="cmdk-trigger-label">Ara…</span>
              <kbd className="cmdk-trigger-kbd">⌘K</kbd>
            </button>
            <LastUpdated stamp={lastSync} onRefresh={refreshNow} busy={syncing} />
            <span className="topbar-sep" aria-hidden="true" />
            <button
              className="theme-toggle top help-toggle"
              aria-label="Klavye kısayolları"
              title="Klavye kısayolları (?)"
              onClick={() => setHelpOpen(true)}
            ><Icon name="keyboard" /></button>
            <NotificationCenter
              request={request} items={items} assignments={assignments}
              staff={staff} meId={me?.id} go={go}
            />
            {/* Masadan kalktım: uzaktayken vurgulanır (CSS: .away-toggle.is-away). */}
            <button
              className={`theme-toggle top away-toggle ${awayUntil ? 'is-away' : ''}`}
              aria-label="Masadan kalktım"
              aria-pressed={Boolean(awayUntil)}
              title={awayUntil ? 'Masadan kalktım — ekranı aç' : 'Masadan kalktım (bekleme ekranı)'}
              onClick={() => setAwayOpen(true)}
            ><Icon name="away" /></button>
            <button className="theme-toggle top" aria-label="Tema değiştir" title="Tema değiştir" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}><Icon name={theme === 'light' ? 'moon' : 'sun'} /></button>
            <span className={`role-badge ${me?.role ?? 'junior'}`}>{roleName(me?.role)}</span>
          </div>
        </header>
        {/* Mobil alt gezinme çubuğu: masaüstünde gizli (CSS), telefonda sık
            kullanılan 4 ekran + tüm sayfalar için Menü çekmecesi sunar. */}
        <MobileTabs
          items={mobileTabs}
          active={navOpen || !['overview', 'inventory', 'loans', 'board'].includes(view) ? '__menu__' : view}
          onChange={(id) => (id === '__menu__' ? setNavOpen(true) : go(id as View))}
        />
        <ToastStack
          notice={notice}
          error={error}
          onDismissNotice={() => setNotice('')}
          onDismissError={() => setError('')}
        />
        {/* Alt Dock kaldırıldı: mobilde tek gezinme yolu MobileTabs şeridi. */}
        {/* API'ye ulaşılamıyorsa açık hata göster. */}
        {apiDown ? (
          <div className="api-down" role="alert">
            <span className="api-down__icon"><Icon name="alert" size={20} /></span>
            <div>
              <h3>API sunucusuna ulaşılamadı</h3>
              <pre>{apiDown}</pre>
              <button className="primary-button small" onClick={() => window.location.reload()}>Sayfayı yenile</button>
            </div>
          </div>
        ) : !booted ? (
          <ContentSkeleton slowHint={slowBoot} />
        ) : (
          <>
        {view === 'settings' ? (
          <SettingsPanel
            me={me} request={request} setNotice={setNotice} setError={setError}
            theme={theme} setTheme={setTheme}
            motion={motion} setMotion={setMotion}
            autoplay={autoplay} setAutoplay={setAutoplay}
            authConfig={authConfig}
            onRefreshAuthConfig={() => void loadAuthConfig()}
            onUpdated={setMe}
          />
        ) : view === 'admin' ? (
          <AdminPanel request={request} categories={categories} onExport={downloadCsv} me={me} veriSurumu={veriSurumu} onVeriDegisti={veriDegisti} />
        ) : view === 'club' ? (
          <ClubFeed feed={feed} staff={staff} />
        ) : view === 'code' ? (
          <CodeArchivePage request={request} />
        ) : view === 'showroom' ? (
          <ShowroomPage request={request} me={me} />
        ) : view === 'team' ? (
          <TeamDirectory members={activeMembers} me={me} />
        ) : view === 'resume' ? (
          <ResumePanel
            items={items} assignments={assignments} users={users} me={me}
            lastView={lastView} onJump={go}
          />
        ) : view === 'members' ? (
          <MembersPage directory={directory} me={me} request={request} veriSurumu={veriSurumu} />
        ) : view === 'loans' ? (
          <LoansPanel
            request={request} staff={staff} me={me} motion={motion === 'on'}
            askForm={askForm} askConfirm={askConfirm}
            setNotice={setNotice} setError={setError}
          />
        ) : view === 'maintenance' ? (
          <MaintenancePanel
            request={request} items={items} staff={staff} motion={motion === 'on'}
            askForm={askForm}
            setNotice={setNotice} setError={setError}
          />
        ) : view === 'map' ? (
          <ClubSpaces
            request={request} items={items} staff={staff} motion={motion === 'on'}
            askForm={askForm} onAddItem={openAddItem}
            setNotice={setNotice} setError={setError}
            veriSurumu={veriSurumu}
          />
        ) : view === 'plans' || view === 'notes' ? (
          <NotesPanel
            request={request}
            motion={motion === 'on'}
            setNotice={setNotice}
            setError={setError}
            plans={plans}
            staff={staff}
            initialTab={view === 'plans' ? 'calendar' : 'pages'}
            onDownloadIcs={() => downloadIcs(plans)}
          />
        ) : view === 'board' ? (
          <TeamBoard staff={staff} me={me} users={users} request={request} setNotice={setNotice} setError={setError} veriSurumu={veriSurumu} />
        ) : view === 'inventory' ? (
          <>
            <div className="welcome-row">
              <div>
                <h1>Envanter</h1>
                <p>{staff ? 'Ürün ekle, stok gir, zimmetle veya kaydı düzenle.' : 'Kulüpteki tüm ekipmanları buradan izleyebilirsin.'}</p>
              </div>
              <div className="export-buttons">
                {staff && (
                  <button onClick={() => void addCategory()} title="Envanterdeki ürünleri gruplamak için yeni kategori">
                    <Icon name="tag" size={14} /> Kategori ekle
                  </button>
                )}
                <button onClick={() => go('loans')}><Icon name="transfer" size={14} /> Ödünç talepleri</button>
                {staff && <button onClick={() => downloadCsv('inventory')}><Icon name="download" size={14} /> Envanter CSV</button>}
                {staff && <button onClick={() => downloadCsv('movements')}><Icon name="download" size={14} /> Hareketler CSV</button>}
              </div>
            </div>
            {/* Ürün ekleme: aç/kapa panel. Kapalıyken yer kaplamaz. */}
            {staff && (
              <AddItemPanel
                request={request}
                categories={categories}
                locations={locations}
                open={addOpen}
                onToggle={setAddOpen}
                onCreated={veriDegisti}
                setNotice={setNotice}
                setError={setError}
              />
            )}
            <section className="stats-grid">
              <article
                className="stat-card stat-clickable"
                role="button"
                tabIndex={0}
                onClick={() => setInventoryTab('items')}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setInventoryTab('items') } }}
              >
                <span>Toplam varlık</span><strong>{items.length}</strong><small>{categories.length} kategori</small>
              </article>
              <article
                className="stat-card stat-clickable"
                role="button"
                tabIndex={0}
                onClick={() => setInventoryTab('loans')}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setInventoryTab('loans') } }}
              >
                <span>Aktif zimmet</span><strong>{activeAssignments.length}</strong><small>iade bekleyen kayıt</small>
              </article>
              <article
                className={`stat-card stat-clickable${lowStockItems.length ? ' warning' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => setInventoryTab('low')}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setInventoryTab('low') } }}
              >
                <span>Düşük stok</span><strong>{lowStockItems.length}</strong><small>minimumun altında</small>
              </article>
            </section>
            <div className="inventory-subtabs-wrap">
              <div className="segmented inventory-subtabs" role="tablist" aria-label="Stok alt bölümleri">
                <button
                  type="button"
                  role="tab"
                  aria-selected={inventoryTab === 'items'}
                  className={inventoryTab === 'items' ? 'active' : ''}
                  onClick={() => setInventoryTab('items')}
                >Ürünler ({items.length})</button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inventoryTab === 'shelves'}
                  className={inventoryTab === 'shelves' ? 'active' : ''}
                  onClick={() => setInventoryTab('shelves')}
                >Raf düzeni</button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inventoryTab === 'low'}
                  className={inventoryTab === 'low' ? 'active' : ''}
                  onClick={() => setInventoryTab('low')}
                >Düşük stok ({lowStockItems.length})</button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inventoryTab === 'loans'}
                  className={inventoryTab === 'loans' ? 'active' : ''}
                  onClick={() => setInventoryTab('loans')}
                >Aktif zimmetler ({activeAssignments.length})</button>
              </div>
            </div>
            {inventoryTab === 'items' && (
              <div className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Envanter</h2>
                    <p className="muted">{staff ? 'Ara, stok gir, düzenle veya zimmetle.' : 'Ara ve durumunu gör.'}</p>
                  </div>
                  <div className="toolbar">
                    <span className="result-count">
                      {visibleItems.length === items.length
                        ? <>toplam <b>{items.length}</b> ürün</>
                        : <><b>{visibleItems.length}</b> / {items.length} ürün</>}
                    </span>
                    <input
                      ref={searchRef}
                      type="search"
                      aria-label="Envanterde ara"
                      placeholder="Ürün, seri no, kategori veya raf ara…  (/)"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} aria-label="Kategori filtresi">
                      <option value="all">Tüm kategoriler</option>
                      {categories.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
                    </select>
                    <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} aria-label="Sıralama">
                      <option value="name">A → Z</option>
                      <option value="stock">Stoğa göre (çok → az)</option>
                      <option value="low">Eksik olandan başla</option>
                      <option value="new">En yeni eklenen</option>
                    </select>
                    {(search !== '' || categoryFilter !== 'all' || sortBy !== 'name') && (
                      <button
                        className="clear-filters"
                        onClick={() => { setSearch(''); setCategoryFilter('all'); setSortBy('name') }}
                        title="Arama ve filtreleri sıfırla"
                      >Filtreleri temizle</button>
                    )}
                    <button onClick={() => setQrItem(visibleItems[0] ?? null)} disabled={visibleItems.length === 0} title="Listedeki ilk ürünün QR etiketini aç"><Icon name="qr" size={14} /> QR</button>
                  </div>
                </div>
                {/* Kısayollar yalnızca masaüstünde anlamlı: mobilde gizli. */}
                <p className="shortcut-hint">
                  <span><kbd>/</kbd> ara</span>
                  <span><kbd>R</kbd> yenile</span>
                  <span><kbd>?</kbd> tüm kısayollar</span>
                </p>
                <div className="table-wrap" tabIndex={0} role="region" aria-label="Envanter tablosu">
                  <table>
                    <thead><tr><th>ÜRÜN</th><th>DURUM</th><th>STOK</th>{staff && <th>İŞLEMLER</th>}</tr></thead>
                    <tbody>
                      {visibleItems.map((i) => (
                        <tr key={i.id}>
                          <td data-label="Ürün">
                            <strong>{i.name}</strong>
                            <small>{i.serial_number ?? 'Seri numarası yok'}</small>
                            <small className="cat-tag">
                              {categories.find((c) => c.id === (i as any).category_id)?.name ?? 'Kategorisiz'}
                              {itemTypeLabel((i as any).specs) ? ` · ${itemTypeLabel((i as any).specs)}` : ''}
                            </small>
                          </td>
                          <td data-label="Durum"><span className={`status ${i.status}`}>{statusLabels[i.status]}</span></td>
                          <td data-label="Stok" className={i.quantity <= i.min_quantity ? 'stock-cell low' : 'stock-cell'}>{i.quantity} <small>/ min. {i.min_quantity}</small></td>
                          {staff && (
                            <td data-label="İşlemler" className="actions">
                              <button onClick={() => { setSelectedItem(i); setShowAssignModal(true) }}>Zimmetle</button>
                              <button onClick={() => void restock(i)}>Stok gir</button>
                              <button onClick={() => void consume(i)}>Çıkış</button>
                              <button onClick={() => openEdit(i)}>Düzenle</button>
                              <button className="icon-only" onClick={() => setQrItem(i)} title="QR etiket" aria-label={`${i.name} için QR etiket`}><Icon name="qr" size={14} /></button>
                              {me?.role === 'admin' && (
                                <button className="danger-button" onClick={() => void deleteItem(i)}>Sil</button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {visibleItems.length === 0 && (
                    <div className="empty">
                      <span className="empty-illustration" aria-hidden="true"><Icon name="search" size={18} /></span>
                      {items.length === 0
                        ? (staff
                          ? 'Henüz ürün eklenmemiş. Yukarıdaki “Ürün ekle” panelini açıp ilk ekipmanı oluştur.'
                          : 'Henüz ürün eklenmemiş. Ürün ekleme yetkisi senior ve admin rolünde.')
                        : (search
                          ? `“${search}” için sonuç bulunamadı. Yazımı kontrol et veya filtreleri temizle.`
                          : 'Bu kategoride ürün yok. Filtreyi değiştir ya da temizle.')}
                      {items.length === 0 && staff && (
                        <button className="primary-button small" onClick={() => openAddItem()}>
                          ＋ İlk ürünü ekle
                        </button>
                      )}
                      {items.length > 0 && (
                        <button
                          className="clear-filters"
                          onClick={() => { setSearch(''); setCategoryFilter('all'); setSortBy('name') }}
                        >Filtreleri temizle</button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
            {/* Raf düzeni: ürün eklerken yazılan kodlardan (A3, B2 …) türetilir. */}
            {inventoryTab === 'shelves' && (
              <div className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Raf düzeni</h2>
                    <p className="muted">
                      Raf kodu yazan ürünler satır satır listelenir. Satıra tıkla: hangi gözde ne var gör.
                    </p>
                  </div>
                </div>
                <ShelfBoard items={items} locations={locations} />
              </div>
            )}
            {inventoryTab === 'low' && (
              <div className="panel low-stock-panel">
                <div className="panel-head">
                  <div>
                    <h2>Düşük stok uyarısı</h2>
                    <p className="muted">Minimum stok seviyesinin altında kalan ürünler — yeni alış gerekiyor.</p>
                  </div>
                  {staff && lowStockItems.length > 0 && (
                    <span className="role-badge senior">Toplam {lowStockItems.reduce((s, i) => s + (i.min_quantity - i.quantity), 0)} eksik adet</span>
                  )}
                </div>
                <div className="admin-list">
                  {lowStockItems.map((i) => (
                    <article key={`low-${i.id}`}>
                      <span>
                        <strong>{i.name}</strong> · {i.serial_number || 'seri no yok'} ·
                        <b className="danger-text"> {i.quantity} / min. {i.min_quantity}</b>
                      </span>
                      {staff && <button onClick={() => void restock(i)}>Stok gir</button>}
                    </article>
                  ))}
                  {lowStockItems.length === 0 && (
                    <p className="empty"><span className="empty-illustration" aria-hidden="true"><Icon name="check" size={18} /></span>Tüm stoklar güvenli seviyede.</p>
                  )}
                </div>
              </div>
            )}
            {inventoryTab === 'loans' && (
              <div className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Aktif zimmetler</h2>
                    <p className="muted">Üyelerin üzerinde bulunan ekipmanlar ve iade tarihleri.</p>
                  </div>
                </div>
                <div className="admin-list">
                  {activeAssignments.map((a) => {
                    const remaining = a.quantity - (a.returned_quantity ?? 0)
                    const overdue = Boolean(a.due_date) && new Date(`${a.due_date}T23:59:59`) < new Date()
                    return (
                      <article key={a.id} className={overdue ? 'overdue' : ''}>
                        <span>
                          <strong>{itemById.get(a.item_id)?.name ?? `Ürün #${a.item_id}`}</strong> · {userName(a.user_id)} ·{' '}
                          {a.returned_quantity ? `${remaining} / ${a.quantity} adet` : `${a.quantity} adet`}
                          {a.due_date && (
                            <small className={overdue ? 'danger-text' : 'muted'}>
                              {' '}· {overdue ? 'gecikti: ' : 'iade: '}{a.due_date}
                            </small>
                          )}
                        </span>
                        {staff && <button onClick={() => void returnAssignment(a)}>İade al</button>}
                      </article>
                    )
                  })}
                  {activeAssignments.length === 0 && <p className="empty"><span className="empty-illustration" aria-hidden="true"><Icon name="transfer" size={18} /></span>Şu anda aktif zimmet yok — tüm ekipmanlar rafta.</p>}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="overview-page">
            <section className="hello-strip">
              <div>
                <p className="eyebrow">{today}</p>
                <h1>Merhaba, {(me?.full_name || me?.username || 'ekip').split(' ')[0]}</h1>
                <p className="muted">{staff ? 'Stok, zimmet ve bekleyen işler tek ekranda.' : 'Sendeki ekipmanlar ve kulüpteki son gelişmeler.'}</p>
              </div>
            </section>
            {/* Özet sayıları: yönetici için StatsBoard (sunucudaki /stats/overview)
                aynı sayıları + bekleyen talep/açık arıza ile zaten veriyor.
                Eskiden üstte aynı dört sayı BİR KEZ DAHA kart olarak çiziliyordu. */}
            {!staff && (
              <section className="stats-grid" aria-label="Özet">
                <article className="stat-card accent"><span>Üzerimde</span><strong>{myActive.length}</strong><small>sende duran ekipman</small></article>
                <article className="stat-card"><span>Kulüp ekipmanı</span><strong>{items.length}</strong><small>ödünç alınabilir ürün</small></article>
                <article className="stat-card"><span>Üye</span><strong>{activeMembers.length}</strong><small>aktif kişi</small></article>
              </section>
            )}
            {staff && <StatsBoard data={overviewStats} part="totals" />}
            {/* Hızlı işlemler: junior'da yalnızca kendi işi (ödünç + envanter). */}
            <section className="quick-actions" aria-label="Hızlı işlemler">
              <p className="quick-actions-title">Hızlı işlemler</p>
              <div className="quick-grid">
                {/* Not: "Ürün ekle" kartı kaldırıldı — ekleme yalnızca
                    Envanter ekranındaki aç/kapa panelinden yapılır. */}
                <button className="quick-card accent" onClick={() => go('loans')}>
                  <strong>{staff ? 'Ödünç talepleri' : 'Ödünç iste'}</strong>
                  <small>{staff ? 'Talepleri onayla / reddet' : 'Stoktan talep oluştur'}</small>
                </button>
                {staff && (
                  <button className="quick-card" onClick={() => go('maintenance')}>
                      <strong>Arıza / bakım kaydı</strong>
                    <small>Ekipmanı bakıma al</small>
                  </button>
                )}
                {me?.role === 'admin' && (
                  <button className="quick-card" onClick={() => go('admin')}>
                      <strong>Yönetim paneli</strong>
                    <small>Başvuru, üye ve içerik</small>
                  </button>
                )}
              </div>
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
                  {myActive.length === 0 && <p className="empty"><span className="empty-illustration" aria-hidden="true"><Icon name="transfer" size={18} /></span>Üzerinde zimmetli ekipman yok.</p>}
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
                  {feed.length === 0 && <p className="empty"><span className="empty-illustration" aria-hidden="true"><Icon name="inbox" size={18} /></span>Henüz yayınlanmış duyuru yok.</p>}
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
                  {lowStockItems.length === 0 && <p className="empty"><span className="empty-illustration" aria-hidden="true"><Icon name="check" size={18} /></span>Tüm stoklar güvenli seviyede.</p>}
                </div>
              </section>
            )}
            {staff && <StatsBoard data={overviewStats} part="charts" />}
          </div>
        )}
          </>
        )}
      </section>
      <ShortcutHelp open={helpOpen} onClose={() => setHelpOpen(false)} />
      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        staff={staff}
        theme={theme}
        items={items}
        locations={locations}
        currentView={view}
        onNavigate={(nextView) => go(nextView)}
        onSelectInventoryItem={(term) => {
          setInventoryTab('items')
          setSearch(term)
          setCategoryFilter('all')
          go('inventory')
          window.setTimeout(() => searchRef.current?.focus(), 60)
        }}
        onToggleTheme={() => setTheme(theme === 'light' ? 'dark' : 'light')}
        onOpenChat={() => setChatSignal((n) => n + 1)}
        onOpenHelp={() => setHelpOpen(true)}
        onNewNote={() => {
          go('notes')
          window.setTimeout(() => {
            const el = document.getElementById('defter-new-page-btn')
            el?.focus()
            el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
          }, 80)
        }}
      />
      {dialog}
      {formDialog}
      {showAssignModal && selectedItem && (
        <ModalShell title="Zimmet oluştur" onClose={() => setShowAssignModal(false)}>
            <p className="hint modal-sub"><strong>{selectedItem.name}</strong> · stokta {selectedItem.quantity} adet</p>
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
              <label>Son iade tarihi (opsiyonel)
                <input type="date" value={assignDueDate} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setAssignDueDate(e.target.value)} />
              </label>
              <p className="hint">Son iade tarihi verirsen gecikme olduğunda panelde kırmızı uyarı çıkar.</p>
              <button className="primary-button">Kaydet</button>
            </form>
        </ModalShell>
      )}
      {qrItem && (
        <ModalShell title="QR etiket" className="qr-modal" onClose={() => setQrItem(null)} closeOnBackdrop>
            <p className="hint">Bu kodu telefondan okutarak ürün sayfasına ve hızlı zimmet ekranına ulaş.</p>
            <div className="qr-holder">
              <QRCodeSVG
                value={`KLUP|${qrItem.serial_number || qrItem.id}|${qrItem.name}`}
                size={200}
                level="M"
                includeMargin
                bgColor="#ffffff"
                fgColor="#0f172a"
              />
            </div>
            <p className="qr-value"><code>{qrItem.serial_number || `KLUP-${qrItem.id}`}</code></p>
            <p className="muted"><strong>{qrItem.name}</strong> · {qrItem.quantity} adet · {statusLabels[qrItem.status]}</p>
            <div className="row-actions">
              <button onClick={() => window.print()}><Icon name="printer" size={14} /> Yazdır</button>
              <button onClick={() => { setSelectedItem(qrItem); setShowAssignModal(true); setQrItem(null) }}>Zimmetle</button>
            </div>
        </ModalShell>
      )}
      {editItem && (
        <ModalShell title="Ürünü düzenle" onClose={() => setEditItem(null)}>
            <form onSubmit={saveItem}>
              <label>Ürün adı<input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} required /></label>
              <label>Minimum stok<input type="number" min="0" value={editForm.min_quantity} onChange={(e) => setEditForm({ ...editForm, min_quantity: Number(e.target.value) })} required /></label>
              <label>Durum
                <select value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
                  {Object.entries(statusLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                </select>
              </label>
              <label>Görsel bağlantısı (URL)
                <input
                  value={editForm.image_url}
                  onChange={(e) => setEditForm({ ...editForm, image_url: e.target.value })}
                  placeholder="https://…/urun-gorseli.jpg"
                />
              </label>
              <label>Teknik özellikler (JSON)
                <input
                  value={editForm.specs}
                  onChange={(e) => setEditForm({ ...editForm, specs: e.target.value })}
                  placeholder='{"cpu":"i5-12400","ram":"16GB","gpu":"RTX 3060"}'
                />
              </label>
              {editForm.specs.trim().startsWith('{') && (() => {
                try {
                  const parsed = JSON.parse(editForm.specs) as Record<string, string>
                  return (
                    <p className="hint specs-preview">
                      {Object.entries(parsed).map(([k, v]) => (
                        <span key={k}><b>{k.toUpperCase()}</b> {String(v)}</span>
                      ))}
                    </p>
                  )
                } catch {
                  return <p className="hint warning">JSON geçerli değil; kaydederken boş olur.</p>
                }
              })()}
              <p className="hint">Bilgisayar/kamera gibi ürünler için CPU, RAM, GPU, disk gibi bilgileri JSON olarak yaz.</p>
              <p className="hint">Görsel internetten link olarak eklenir — dosya yüklenmez, depolama alanına yazılmaz. Boş bırakılırsa kaldırılır.</p>
              <p className="hint">Stok sayısı bu formda <b>güncellenmez</b>: miktar yalnızca “Stok gir” / “Çıkış” hareketleriyle değişir ve her değişim kayda geçer. Şu anki miktar: <b>{editItem.quantity}</b> adet.</p>
              <button className="primary-button">Kaydet</button>
            </form>
        </ModalShell>
      )}
      {/* Yüzen sohbet: haftalık (pazartesi temizlenir), kulüp + ekipler */}
      <ChatWidget request={request} me={me} staff={staff} askConfirm={askConfirm}
        openSignal={chatSignal} onUnread={setChatUnread} />
      <PwaInstallHint />
    </main>
  )
}
type ClubProps = {
  feed: Publication[]
  staff: boolean
}
/**
 * Kulup akisi: duyurular ve basarilar.
 * Bu alan her rol acik — junior da kulup icerigini gorebilsin.
 * (Kod arşivi bölümü kaldırıldı: artık panelden yönetilmiyor.)
 */
function ClubFeed({ feed, staff }: ClubProps) {
  const [open, setOpen] = useState<number | null>(null)
  const published = feed.filter((p) => !p.status || p.status === 'published')
  const drafts = feed.filter((p) => p.status === 'draft' || p.status === 'archived')
  return (
    <div className="club-page">
      <section className="club-hero">
        <div>
          <h1>Kulüp akışı</h1>
          <p className="muted">Duyurular ve başarılar — hepsi tek akışta.</p>
        </div>
        <div className="club-counts">
          <span><b>{published.length}</b> yayın</span>
        </div>
      </section>
      {staff && drafts.length > 0 && (
        <p className="draft-note">{drafts.length} taslak/arşiv kaydı burada görünmez — yönetim panelinden yayınlayabilirsin.</p>
      )}
      {/* Duyuru akışı: her kart başlığına tıklanınca açılıp kapanır (akordiyon).
          Önce buton sadece `content` doluyken çıkıyordu; içeriği boş duyurularda
          hiç görünmediği için kart hiç açılmıyordu. */}
      <section className="timeline">
        {(published.length ? published : drafts).map((p) => {
          const isOpen = open === p.id
          const body = [p.content, p.summary].filter(Boolean).join('\n\n')
          return (
            <article className={`timeline-card ${isOpen ? 'open' : ''}`} key={`c-${p.id}-${p.title}`}>
              <span className="timeline-dot" aria-hidden="true" />
              <button
                type="button"
                className="timeline-head"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : p.id)}
              >
                <span className="timeline-head-text">
                  <small>{p.date}</small>
                  <strong>{p.title}</strong>
                  {!isOpen && p.summary && <small className="timeline-teaser">{p.summary}</small>}
                </span>
                <span className="nav-caret" aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
              </button>
              {p.image_url && (
                <img
                  className="timeline-image"
                  src={p.image_url}
                  alt=""
                  loading="lazy"
                  onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }}
                />
              )}
              {isOpen && <div className="timeline-body">{body}</div>}
            </article>
          )
        })}
        {feed.length === 0 && (
          <p className="empty"><span className="empty-illustration" aria-hidden="true"><Icon name="megaphone" size={18} /></span>Henüz yayınlanmış duyuru veya başarı yok. İlk duyuru yayınlandığında burada olacak.</p>
        )}
      </section>
    </div>
  )
}
/**
 * Kod arşivi — üyelere açık depo ve proje listesi.
 *
 * Bu ekran kulüp akışından ayrıldı: sidebar'da "Kod" adıyla kendi
 * kategorisinde duruyor. Yönetim panelinden kaldırıldığı için burada
 * yalnızca GÖRÜNTÜLEME var — kayıt ekleme/düzenleme yetkisi yok.
 *
 * Veri `/api/v1/code-archive` uç noktasından gelir; endpoint yerinde
 * durduğu için arayüzden kaldırmak veriyi bozmadı.
 */
function CodeArchivePage({ request }: { request: (path: string, options?: RequestInit) => Promise<any> }) {
  const [codes, setCodes] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  // request her render'da yeni bir fonksiyon olabilir; effect'i sonsuz
  // döngüye sokmamak için bağımlılığa almıyoruz (ClubFeed'deki desen).
  const requestRef = useRef(request)
  requestRef.current = request
  useEffect(() => {
    let alive = true
    void requestRef.current('/api/v1/code-archive')
      .then((rows) => { if (alive) setCodes(Array.isArray(rows) ? rows : []) })
      .catch(() => { if (alive) setCodes([]) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [])
  const filtered = codes.filter((c) => `${c.title ?? ''} ${c.description ?? ''} ${c.language ?? ''}`
    .toLocaleLowerCase('tr-TR').includes(query.trim().toLocaleLowerCase('tr-TR')))
  return (
    <div className="code-page">
      <section className="club-hero">
        <div>
          <h1>Kod arşivi</h1>
          <p className="muted">
            Kulüp depoları ve projeleri — kopyalayıp kendi çalışman üzerine kur.
          </p>
        </div>
        <div className="club-counts"><span><b>{codes.length}</b> kayıt</span></div>
      </section>
      <div className="toolbar team-search">
        <input
          placeholder="Proje veya dil ara…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Kod arşivinde ara"
        />
      </div>
      <div className="code-grid">
        {filtered.map((c) => {
          // Drive paylaşım bağlantısı doğrudan <img src> olmaz; thumbnail'a çevir.
          const thumb = codeImageUrl(c.image_url)
          const isDrive = /(drive|docs)\.google\.com/i.test(c.repository_url || '')
          return (
            <article className="code-card" key={c.id}>
              {thumb && (
                <div className="code-card-media">
                  <img
                    src={thumb}
                    alt={c.title ? `${c.title} ekran görüntüsü` : 'Proje görseli'}
                    loading="lazy"
                    // Bozuk/izinli olmayan Drive baglantisi karti bosaltmasin:
                    // gorsel gizlenir, metin ve baglantilar kalir.
                    onError={(e) => {
                      const el = e.currentTarget as HTMLImageElement
                      const box = el.parentElement
                      if (box) box.style.display = 'none'
                    }}
                  />
                </div>
              )}
              <header>
                <strong>{c.title}</strong>
                {c.language && <span className="lang-chip">{c.language}</span>}
              </header>
              <p>{c.description || 'Açıklama eklenmemiş.'}</p>
              <footer>
                {c.version && <small>v{c.version}</small>}
                {c.repository_url && (
                  <a
                    href={c.repository_url}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    {/* Drive baglantisi bir depo degil, indirme dosyasi. */}
                    {isDrive ? 'Dosyayı aç →' : 'Depoya git →'}
                  </a>
                )}
              </footer>
            </article>
          )
        })}
        {loading && <p className="muted">Kod arşivi yükleniyor…</p>}
        {!loading && filtered.length === 0 && (
          <p className="empty">
            <span className="empty-illustration" aria-hidden="true"><Icon name="code" size={18} /></span>
            {codes.length === 0
              ? 'Henüz kod kaydı yok. Kulüp projeleri eklendiğinde burada görünecek.'
              : 'Aramana uyan kayıt yok. Farklı bir kelime dene.'}
          </p>
        )}
      </div>
    </div>
  )
}
/**
 * Kulüp Vitrini (3B) — React Bits `ModelViewer` sarmalayıcısı.
 *
 * Neden ayrı bileşen:
 *  - `ModelViewer` three.js/drei içerir (~600KB). Bu dosyada `React.lazy`
 *    ile dinamik import edilir; vitrin açılmadıkça o paket indirilmez.
 *  - three.js yalnız tarayıcıda çalışır; SSR/test'te (vitest) render
 *    edilirse patlar. Bu yüzden testler bu görünümü render ETMEZ,
 *    sözleşmeleri (View tipi, sekme listeleri, başlık) assert edilir.
 */
type ShowroomModel = {
  id: string
  label: string
  icon: string
  url: string
  hint: string
  /** Dosya boyutu (KB). Kullanıcıya "yavaş yüklenir" uyarısı göstermek ve
   *  hafif modeli varsayılan yapmak için kullanılır. */
  kb?: number
}
/**
 * Vitrin modelleri (testler sözleşmeyi doğrulamak için dışa açık).
 *
 * Neden KENDİ API'mizden? Modeller Khronos deposundan
 * (`raw.githubusercontent.com`) doğrudan çekiliyordu; bazı ağlarda
 * (mobil operatör, kurum ağı, VPN) bu adrese bağlantı
 * `net::ERR_CONNECTION_RESET` ile KOPUYOR ve vitrin boş kalıyordu.
 * Artık modeller backend tarafından indirilip disk önbelleğinden
 * servis ediliyor (bkz. backend/app/api/v1/showroom.py); böylece
 * kullanıcının ağı ne olursa olsun aynı dosya gelir.
 *
 * Sıralama bilinçli: en hafif modeller önce; varsayılan ToyCar.
 */
export const SHOWROOM_MODELS: ShowroomModel[] = [
  {
    // Varsayilan model HAFIF olan: kullanici "gec yukleniyor, hatta
    // yuklenmiyor" diye bildirdi. Hazir havuzdaki en kucuk model 6 KB
    // (en buyuk 12 MB). Yeni ziyaretci once bunu gorur, vitrin aninda
    // acilir; agir modeller bilerek secilir.
    id: 'box',
    label: 'Kutu',
    icon: '📦',
    url: `${API_BASE}/showroom/models/box`,
    hint: 'Hızlı yüklenen örnek (6 KB) — vitrini denemek için ideal',
    kb: 6,
  },
  {
    id: 'toycar',
    label: 'Oyuncak araba',
    icon: '🏎️',
    url: `${API_BASE}/showroom/models/toycar`,
    hint: 'Klasik araba (5,5 MB — biraz beklenir)',
    kb: 5686,
  },
  {
    id: 'helmet',
    label: 'Kask',
    icon: '🪖',
    url: `${API_BASE}/showroom/models/helmet`,
    hint: 'Dokulu yüzey ve ışık testi (3,6 MB)',
    kb: 3685,
  },
  {
    id: 'avocado',
    label: 'Avokado',
    icon: '🥑',
    url: `${API_BASE}/showroom/models/avocado`,
    hint: 'Organik biçim modeli (8 MB — yavaş)',
    kb: 8132,
  },
  {
    id: 'boombox',
    label: 'Boombox',
    icon: '📻',
    url: `${API_BASE}/showroom/models/boombox`,
    hint: 'Taşınabilir müzik kutusu (10,5 MB — yavaş)',
    kb: 10689,
  },
  {
    id: 'lantern',
    label: 'Fener',
    icon: '🏮',
    url: `${API_BASE}/showroom/models/lantern`,
    hint: 'Metal gövde ve aydınlatma testi (9,4 MB — yavaş)',
    kb: 9641,
  },
  {
    id: 'water_bottle',
    label: 'Şişe',
    icon: '🧴',
    url: `${API_BASE}/showroom/models/water_bottle`,
    hint: 'Şeffaf malzeme testi (8,5 MB — yavaş)',
    kb: 8751,
  },
  {
    id: 'sheen_chair',
    label: 'Sandalye',
    icon: '🪑',
    url: `${API_BASE}/showroom/models/sheen_chair`,
    hint: 'Kumaş/parlak yüzey testi (4,2 MB)',
    kb: 4282,
  },
  {
    id: 'dragon',
    label: 'Ejderha',
    icon: '🐉',
    url: `${API_BASE}/showroom/models/dragon`,
    hint: 'Ağır model (6,3 MB) — yavaş yüklenir',
    kb: 6412,
  },
  {
    id: 'barramundi',
    label: 'Balık',
    icon: '🐟',
    url: `${API_BASE}/showroom/models/barramundi`,
    hint: 'Pullu doku testi (12 MB — en ağır, yavaş bağlantıda bekleme)',
    kb: 12227,
  },
]
/** ModelViewer props sözleşmesi (testler bu alanları assert eder). */
export const SHOWROOM_VIEWER_PROPS = {
  environmentPreset: 'studio',
  fadeIn: true,
  autoRotate: true,
  modelXOffset: 0.1,
} as const

function ShowroomPage({
  request,
  me,
}: {
  request: (path: string, options?: RequestInit) => Promise<any>
  me?: { role?: string } | null
}) {
  // Yönetim diyalogları için (model silme onayı). Sayfanın geri kalanı
  // `request`'i App'ten prop olarak alır — tıpkı diğer sayfalar gibi.
  const { askConfirm } = useAsk()
  // Varsayilan model HAFIF olan 'box' (6 KB): kullanici "gec yukleniyor"
  // diye bildirdi. Ag yavas olsa bile saniyeler icinde acilir.
  const [modelId, setModelId] = useState('box')
  // Kulüp modelleri: sunucudan gelen liste + yükleme formu durumu.
  const [yuklenenler, setYuklenenler] = useState<{
    id: number; name: string; description?: string | null; boyut: number
  }[]>([])
  const [yuklenenMi, setYuklenenMi] = useState<string | null>(null)
  const [dosya, setDosya] = useState<File | null>(null)
  const [ad, setAd] = useState('')
  const [aciklama, setAciklama] = useState('')
  const [yukleniyor, setYukleniyor] = useState(false)
  const [uploadMsg, setUploadMsg] = useState('')

  // Hazır model ya da yüklenen model (sayısal id) — ikisi de aynı Viewer'a.
  const yuklenenModel = yuklenenMi
    ? yuklenenler.find((m) => String(m.id) === yuklenenMi)
    : undefined
  const model = useMemo(() => {
    if (yuklenenModel) {
      return {
        id: String(yuklenenModel.id),
        label: yuklenenModel.name,
        icon: '🤖',
        url: `${API_BASE}/showroom/models/${yuklenenModel.id}`,
        hint: yuklenenModel.description ?? 'Kulüp modeliniz',
      }
    }
    return SHOWROOM_MODELS.find((m) => m.id === modelId) ?? SHOWROOM_MODELS[0]
  }, [modelId, yuklenenMi, yuklenenler])

  const yuklenenleriYenile = useCallback(async () => {
    try {
      const liste = await request('/api/v1/showroom/uploaded')
      setYuklenenler(Array.isArray(liste) ? liste : [])
    } catch { /* vitrin çalışmaya devam etsin */ }
  }, [])
  useEffect(() => { void yuklenenleriYenile() }, [yuklenenleriYenile])

  return (
    <div className="showroom-page">
      <section className="club-hero">
        <div>
          <h1>Vitrin</h1>
          <p className="muted">
            Modeli sürükleyerek döndür (telefonda parmağınla). Yakınlaştırmak için
            iki parmağını aç-kapat ya da alttaki düğmelerini kullan.
            ⤢ ile modeli sığdır.
          </p>
        </div>
        <div className="club-counts">
          <span><b>{SHOWROOM_MODELS.length}</b> model</span>
        </div>
      </section>

      <div className="showroom-stage panel">
        <Suspense fallback={<p className="muted showroom-loading">3B sahne yükleniyor…</p>}>
          <ModelViewer
            url={model.url}
            width="100%"
            height="min(62vh, 520px)"
            autoFrame
            {...SHOWROOM_VIEWER_PROPS}
          />
        </Suspense>
      </div>

      <section className="panel showroom-models">
        <div className="panel-head">
          <div>
            <h2>Model seç</h2>
            <p className="muted">{model.hint}</p>
          </div>
        </div>
        <div className="showroom-model-grid">
          {SHOWROOM_MODELS.map((m) => (
            <button
              key={m.id}
              className={`showroom-model ${m.id === model.id ? 'selected' : ''}`}
              onClick={() => setModelId(m.id)}
              aria-pressed={m.id === model.id}
              title={m.hint}
            >
              <span aria-hidden="true"><Icon name="cube" /></span>
              {m.label}
              {/* Boyut rozeti: kullanici "gec yukleniyor" dedi; 8 MB ustu
                  modelin secildigini ANLASIN diye isaretlenir. */}
              {m.kb != null && m.kb >= 8000 && (
                <em className="showroom-model-heavy">{(m.kb / 1024).toFixed(0)} MB</em>
              )}
            </button>
          ))}
        </div>
        {/* Secili model agirsa: bekleme olacagini onceden soyle. */}
        {model.kb != null && model.kb >= 4000 && (
          <p className="showroom-heavy-note">
            ℹ️ Bu model {(model.kb / 1024).toFixed(1)} MB — yavaş internette
            biraz bekleyebilir. Hızlı başlangıç için “Kutu” (6 KB) modelini seç.
          </p>
        )}
      </section>

      {/* ── Kulüp modelleri: yönetici kendi 3B modelini yükleyebilir ──
          Kullanıcı talebi: "3B model yüklenebilir hale getirebilir miyiz,
          bizim robotların 3B modellerini yükleriz ve kontrol etmesini
          daha kolay yapsak." Dosyalar Render'da kalıcı olmadığı için
          sunucuya değil, veritabanına yazılır. */}
      {me?.role === 'admin' && (
        <section className="panel showroom-upload">
          <div className="panel-head">
            <div>
              <h2>Model yükle (.glb)</h2>
              <p className="muted">
                Kulübünüzün robot modelini yükleyip vitrinde inceleyin.
                En fazla 25&nbsp;MB. Dosya veritabanında saklanır, sunucu
                yeniden başlasa da silinmez.
              </p>
            </div>
          </div>

          <form
            className="showroom-upload-form"
            onSubmit={async (e) => {
              e.preventDefault()
              if (!dosya) { setUploadMsg('Önce bir dosya seçin.'); return }
              setYukleniyor(true)
              setUploadMsg('')
              try {
                const govde = new FormData()
                govde.append('dosya', dosya)
                govde.append('ad', ad.trim() || dosya.name.replace(/\.[^.]+$/, ''))
                if (aciklama.trim()) govde.append('aciklama', aciklama.trim())
                const sonuc = await request('/api/v1/showroom/uploaded', {
                  method: 'POST', body: govde,
                })
                setUploadMsg(`“${sonuc.name}” yüklendi (${Math.round(sonuc.boyut / 1024)} KB).`)
                setDosya(null); setAd(''); setAciklama('')
                void yuklenenleriYenile()
              } catch (err) {
                setUploadMsg(err instanceof Error ? err.message : 'Yükleme başarısız.')
              } finally {
                setYukleniyor(false)
              }
            }}
          >
            <label className="showroom-upload-file">
              <span>Model dosyası</span>
              <input
                type="file" accept=".glb,.gltf"
                onChange={(e) => setDosya(e.target.files?.[0] ?? null)}
              />
            </label>
            <label>
              <span>Model adı</span>
              <input
                value={ad} onChange={(e) => setAd(e.target.value)}
                placeholder="2026 Robotu" maxLength={120}
              />
            </label>
            <label>
              <span>Açıklama (isteğe bağlı)</span>
              <input
                value={aciklama} onChange={(e) => setAciklama(e.target.value)}
                placeholder="şasi revizyon 3" maxLength={300}
              />
            </label>
            <button className="primary-button" disabled={yukleniyor || !dosya}>
              {yukleniyor ? 'Yükleniyor…' : 'Yükle'}
            </button>
          </form>
          {uploadMsg && <p className="showroom-upload-msg">{uploadMsg}</p>}

          {yuklenenler.length > 0 && (
            <ul className="showroom-uploaded-list">
              {yuklenenler.map((m) => (
                <li key={m.id}>
                  <button
                    className={`showroom-model ${yuklenenMi === String(m.id) ? 'selected' : ''}`}
                    onClick={() => { setYuklenenMi(String(m.id)); setModelId(String(m.id)) }}
                    title={m.description ?? m.name}
                  >
                    <Icon name="robot" /> {m.name}
                  </button>
                  <small className="muted">{Math.round(m.boyut / 1024)} KB</small>
                  <button
                    className="link-button danger"
                    onClick={async () => {
                      const ok = await askConfirm({
                        title: 'Model silinsin mi?',
                        body: `“${m.name}” vitrinden kalıcı olarak silinecek.`,
                        tone: 'danger', confirmText: 'Sil',
                      })
                      if (!ok) return
                      try {
                        await request(`/api/v1/showroom/uploaded/${m.id}`, { method: 'DELETE' })
                        void yuklenenleriYenile()
                      } catch (e) {
                        setUploadMsg(e instanceof Error ? e.message : 'Silinemedi.')
                      }
                    }}
                  >Sil</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
/**
 * Ekip rehberi: kulüp üyeleri ve EKLİPLERİ.
 *
 * Kullanıcı isteği: "ekiplerin ve üyelerinin olduğu rehber olsun". Düz bir
 * üye listesi 'hangi ekipte kim var' sorusunu yanıtlamıyordu; bu yüzden
 * üyeler `team_role` alanından bölüme göre gruplanır (aynı normalizasyon
 * filigranın kullandığı `normalizeDepartment` ile — "Yazılım ekibi" gibi
 * serbest metinler de doğru bölüme düşer).
 *
 * Tanınmayan bölüm metni olan üyeler (ör. "Başkan") "Diğer" başlığı altında
 * toplanır; hiçbir üye kaybolmaz.
 */
function TeamDirectory({ members, me }: { members: any[]; me: any | null }) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR')
    if (!q) return members
    return members.filter((m) =>
      `${m.name ?? ''} ${m.full_name ?? ''} ${m.team_role ?? ''} ${m.role ?? ''}`
        .toLocaleLowerCase('tr-TR')
        .includes(q))
  }, [members, query])

  /** Bölüm → o bölümdeki üyeler. Sıra `DEPARTMENT_ORDER`'a göre sabit. */
  const groups = useMemo(() => {
    const byCode = new Map<string, any[]>()
    for (const m of filtered) {
      const code = normalizeDepartment(m.team_role) ?? 'diger'
      const list = byCode.get(code) ?? []
      list.push(m)
      byCode.set(code, list)
    }
    return DEPARTMENT_ORDER.filter((c) => byCode.has(c))
      .map((code) => ({ code, label: departmentLabel(code), members: byCode.get(code)! }))
  }, [filtered])

  const total = filtered.length
  return (
    <div className="team-page">
      <section className="club-hero">
        <div>
          <h1>Ekip rehberi</h1>
          <p className="muted">
            Ekipler ve ekiplerdeki üyeler. Aramak için yazmaya başla; bölüm
            başlıkları aramayla birlikte uyarlanır.
          </p>
        </div>
        <div className="club-counts">
          <span><b>{groups.length}</b> ekip</span>
          <span><b>{total}</b> üye</span>
        </div>
      </section>
      <div className="toolbar team-search">
        <input
          placeholder="İsim veya görev ara…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Ekip rehberinde ara"
        />
      </div>
      {/* Bölüm başlıkları: her ekip kendi üyeleriyle bir blok hâlinde. */}
      {groups.map((g) => (
        <section className="team-group" key={g.code} aria-label={`${g.label} ekibi`}>
          <h2 className="team-group__title">
            {g.label} <small>{g.members.length}</small>
          </h2>
          <div className="team-grid">
            {g.members.map((m) => (
              <article className="team-card" key={m.id}>
                {/* Varsa gerçek fotoğraf; yoksa isimden üretilen avatar. */}
                {m.avatar_url ? (
                  <img
                    className="avatar large"
                    src={driveThumbnailUrl(m.avatar_url)}
                    alt={m.name || m.full_name || 'Üye'}
                    loading="lazy"
                    onError={(e) => {
                      const el = e.currentTarget as HTMLImageElement
                      el.style.display = 'none'
                      el.nextElementSibling?.removeAttribute('hidden')
                    }}
                  />
                ) : null}
                <span className="avatar large" hidden={!!m.avatar_url}>
                  {initials(m.name || m.full_name)}
                </span>
                <strong>{m.name || m.full_name || 'İsimsiz'}</strong>
                <small>{m.team_role || m.role || 'Üye'}</small>
                <span className="team-meta">
                  {m.grade
                    ? `${m.grade}`
                    : (selectOptions.category[(m.category || '').toLowerCase()] ?? m.category ?? '')}
                </span>
              </article>
            ))}
          </div>
        </section>
      ))}
      {filtered.length === 0 && (
        <p className="empty">
          <span className="empty-illustration" aria-hidden="true"><Icon name="team" size={18} /></span>
          {query ? `"${query}" için eşleşen üye yok.` : (me ? 'Üye kayıtları henüz oluşturulmadı — admin üyeleri eklediğinde burada görünecek.' : 'Üye listesi mevcut değil.')}
        </p>
      )}
    </div>
  )
}
/** PWA yükleme istemi (Chrome/Android): siteyi ana ekrana eklemeyi önerir. */
function PwaInstallHint() {
  const [deferred, setDeferred] = useState<any>(null)
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem('pwa_hint_dismissed') === '1',
  )
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setDeferred(e)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])
  if (!deferred || dismissed) return null
  const close = () => { localStorage.setItem('pwa_hint_dismissed', '1'); setDismissed(true) }
  return (
    <div className="pwa-hint" role="status">
      <span>Siteyi telefonuna ekle — çevrimdışı da açılsın.</span>
      <button className="primary-button small" onClick={async () => {
        deferred.prompt()
        await deferred.userChoice
        setDeferred(null)
      }}>Yükle</button>
      {/* Kapatma düğmesi: "×" karakterine ve sınıfa güveniyordu — mobilde
          alt kenar payının altında kalıp basılamıyordu. Artık 44x44 dokunma
          alanı var ve güvenli alanın üstünde konumlanıyor. */}
      <button className="pwa-hint__close" aria-label="İpucu kapat" onClick={close}>×</button>
    </div>
  )
}
/** Son görülen: üye kaldığı yerden devam etsin. */
function ResumePanel({ items, assignments, users, me, lastView, onJump }: {
  items: Item[]; assignments: Assignment[]; users: any[]; me: any
  lastView: string | null
  onJump: (v: any) => void
}) {
  const itemName = (id: number) => items.find((i) => i.id === id)?.name ?? `Ürün #${id}`
  const myOpen = assignments.filter((a) => !a.returned_at && a.user_id === me?.id)
  const othersOpen = assignments.filter((a) => !a.returned_at && a.user_id !== me?.id)
  const today = new Date().toISOString().slice(0, 10)
  const viewNames: Record<string, string> = {
    inventory: '□ Envanter', plans: 'Planlar', board: 'Ekip panosu',
    club: 'Kulüp akışı', members: 'Üyeler', loans: 'Ödünç talepleri',
    maintenance: 'Bakım', map: 'Kulüp alanları', admin: 'Yönetim paneli',
    team: 'Ekip rehberi', settings: 'Ayarlar', code: 'Kod arşivi',
  }
  const lateOnes = othersOpen.filter((a) => a.due_date && a.due_date < today)
  return (
    <div className="resume-page">
      <Reveal motion={true}>
        <section className="club-hero">
          <div>
            <h1>Kaldığın yer</h1>
            <p className="muted">Sende ne var, kulüpte ne bekliyor? Tek ekrandan devam et.</p>
          </div>
          {lastView && viewNames[lastView] && (
            <button className="primary-button" onClick={() => onJump(lastView)}>
              ▶ {viewNames[lastView]} sayfasına dön
            </button>
          )}
        </section>
      </Reveal>
      <div className="resume-grid">
        <Reveal motion={true}>
          <div className="panel">
            <div className="panel-head">
              <div><h2>Sende duranlar</h2><p className="muted">{myOpen.length} zimmet</p></div>
            </div>
            <div className="admin-list">
              {myOpen.map((a) => (
                <article key={a.id}>
                  <span>
                    <strong>{itemName(a.item_id)}</strong> · {a.quantity - (a.returned_quantity ?? 0)} adet
                    {a.due_date && (
                      <small className={a.due_date < today ? 'danger-text' : 'muted'}>
                        {' '}· iade {a.due_date}
                      </small>
                    )}
                  </span>
                </article>
              ))}
              {myOpen.length === 0 && <p className="empty">Üzerinde zimmetli ekipman yok.</p>}
            </div>
          </div>
        </Reveal>
        <Reveal motion={true}>
          <div className="panel">
            <div className="panel-head">
              <div><h2>Gecikenler</h2><p className="muted">İade tarihi geçmiş zimmetler</p></div>
            </div>
            <div className="admin-list">
              {lateOnes.map((a) => (
                <article key={a.id} className="overdue">
                  <span>
                    <strong>{itemName(a.item_id)}</strong> ·{' '}
                    {users.find((u) => u.id === a.user_id)?.full_name ?? `Üye #${a.user_id}`} · {a.due_date}
                  </span>
                </article>
              ))}
              {lateOnes.length === 0 && <p className="empty">Geciken zimmet yok</p>}
            </div>
          </div>
        </Reveal>
        <Reveal motion={true}>
          <div className="panel">
            <div className="panel-head">
              <div><h2>Kaldığın yer</h2><p className="muted">Son açtığın sayfa</p></div>
            </div>
            <p className="hint">
              {lastView && viewNames[lastView]
                ? <>Son baktığın sayfa: <b>{viewNames[lastView]}</b></>
                : 'Henüz sayfa geçmişi yok.'}
            </p>
            <div className="row-actions">
              {Object.entries(viewNames).slice(0, 6).map(([key, label]) => (
                <button key={key} onClick={() => onJump(key)}>{label}</button>
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </div>
  )
}
/**
 * Üyeler: her rolün görebildiği, hassas veri içermeyen üye dizini.
 * E-posta/telefon bilerek gösterilmez (veri sızıntısını önlemek için).
 */
/**
 * Üye kartı için avatar: kayıtta `avatar_url` varsa onu kullan; yoksa isimden
 * üretilen sıcak tonlu SVG (isteğe göre fotoğraf eklenebilme desteği).
 *
 * ÖNEMLİ: Kullanıcı Google Drive paylaşım bağlantısı yapıştırabilir
 * (".../file/d/<id>/view?usp=drive_link"). Bu adres bir <img src> olarak
 * ÇALIŞMAZ — tarayıcı resim değil HTML sayfası alır ve `onError` tetiklenir.
 * Bu yüzden `driveThumbnailUrl()` ile thumbnail'a çevrilir. Dosyanın Drive'da
 * "herkese açık" olması bu çevrimden bağımsızdır; paylaşım kapalıysa yine de
 * görsel gelmez (sistem yöneticisine dosyayı paylaşması gerekir).
 */
function memberAvatarUrl(name: string, url?: string | null): string {
  if (url) return driveThumbnailUrl(url)
  const letters = initials(name)
  const hue = [...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 360
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="560">`
    + `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">`
    + `<stop offset="0" stop-color="hsl(${hue},72%,56%)"/>`
    + `<stop offset="1" stop-color="hsl(${(hue + 48) % 360},64%,36%)"/>`
    + `</linearGradient></defs><rect width="400" height="560" fill="url(#g)"/>`
    + `<text x="200" y="330" font-family="DM Sans, sans-serif" font-size="150" font-weight="700" `
    + `fill="rgba(255,255,255,.92)" text-anchor="middle">${letters}</text></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}
/** Kod arşivi kartındaki görsel: yüklenemezse boş döner (kart bozulmaz). */
function codeImageUrl(raw?: string | null): string {
  return driveThumbnailUrl(raw)
}
function MembersPage({ directory, me, request, veriSurumu }: { directory: DirectoryEntry[]; me: any | null; request: Request; veriSurumu?: number }) {
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | Role>('all')
  // Ekip üyeliği: üye kartından doğrudan ekle/çıkar.
  // Önceden bu yalnızca ekip panosunda, ekip seçilince sağ panelde gizliydi;
  // üye sayfasından erişilemiyordu. Artık kartın altında, tek tıkla.
  const [teams, setTeams] = useState<any[]>([])
  const [teamOf, setTeamOf] = useState<Record<number, number[]>>({})
  const [openFor, setOpenFor] = useState<number | null>(null)
  const [busyUser, setBusyUser] = useState<number | null>(null)
  const [flash, setFlash] = useState('')
  const staff = isStaff(me?.role)

  useEffect(() => {
    if (!staff) return
    void request('/api/v1/teams').then((d) => setTeams(Array.isArray(d) ? d : [])).catch(() => setTeams([]))
    // `veriSurumu`: başka ekranda ekip eklenince/silinince liste tazelensin.
  }, [request, staff, veriSurumu])

  // Hangi üye hangi ekiplerde → rozet göstermek için ekipleri sırayla oku.
  useEffect(() => {
    if (!staff || teams.length === 0) return
    let iptal = false
    void (async () => {
      const harita: Record<number, number[]> = {}
      for (const t of teams) {
        const liste = await request(`/api/v1/teams/${t.id}/members`).catch(() => [])
        if (iptal) return
        for (const m of (Array.isArray(liste) ? liste : [])) {
          harita[m.user_id] = [...(harita[m.user_id] ?? []), t.id]
        }
      }
      if (!iptal) setTeamOf(harita)
    })()
    return () => { iptal = true }
  }, [teams, staff, request])

  async function toggleTeam(userId: number, teamId: number, ekli: boolean) {
    setBusyUser(userId)
    try {
      if (ekli) {
        await request(`/api/v1/teams/${teamId}/members`, {
          method: 'POST', body: JSON.stringify({ user_id: userId }),
        })
        setTeamOf((h) => ({ ...h, [userId]: [...new Set([...(h[userId] ?? []), teamId])] }))
        setFlash('Ekip üyeliği eklendi.')
      } else {
        await request(`/api/v1/teams/${teamId}/members/${userId}`, { method: 'DELETE' })
        setTeamOf((h) => ({ ...h, [userId]: (h[userId] ?? []).filter((x) => x !== teamId) }))
        setFlash('Ekipten çıkarıldı.')
      }
      setOpenFor(null)
    } catch (e) {
      setFlash(`⚠️ ${e instanceof Error ? e.message : 'İşlem yapılamadı.'}`)
    } finally {
      setBusyUser(null)
    }
  }
  const categoryLabels: Record<string, string> = {
    student: 'Öğrenci', alumni: 'Mezun', teacher: 'Öğretmen', other: 'Diğer',
  }
  const filtered = useMemo(() => directory.filter((m) => {
    const q = query.trim().toLocaleLowerCase('tr-TR')
    const matchQuery = !q
      || m.full_name.toLocaleLowerCase('tr-TR').includes(q)
      || (m.team_role ?? '').toLocaleLowerCase('tr-TR').includes(q)
      || departmentLabel(m.team_role).toLocaleLowerCase('tr-TR').includes(q)
    const matchRole = roleFilter === 'all' || m.role === roleFilter
    return matchQuery && matchRole
  }), [directory, query, roleFilter])
  const counts = useMemo(() => ({
    total: directory.length,
    staff: directory.filter((m) => m.role !== 'junior').length,
  }), [directory])
  return (
    <div className="members-page">
      <section className="club-hero">
        <div>
          <h1>Üyeler</h1>
          <p className="muted">Kulüpteki onaylı üyeler, görevleri ve rolleri. E-posta ve telefon bilgileri gizli tutulur.</p>
        </div>
        <div className="club-counts">
          <span><b>{counts.total}</b> üye</span>
          <span><b>{counts.staff}</b> yetkili</span>
        </div>
      </section>
      <div className="panel">
        <div className="panel-head">
          <div>
            <h2>Üye listesi</h2>
            <p className="muted">{filtered.length} kişi gösteriliyor.</p>
          </div>
          <div className="toolbar">
            <input placeholder="İsim veya görev ara…" value={query} onChange={(e) => setQuery(e.target.value)} />
            <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as 'all' | Role)} aria-label="Rol filtresi">
              <option value="all">Tüm roller</option>
              <option value="admin">Admin</option>
              <option value="senior">Senior</option>
              <option value="junior">Junior</option>
            </select>
          </div>
        </div>
        <div className="member-profile-grid">
          {/* Ekip işlemi sonucu: rol değişimi olan yerde tek satır geri bildirim. */}
          {flash && <p className="admin-feedback" role="status" aria-live="polite">{flash}</p>}
          {filtered.map((m) => {
            const handle = (m.full_name || 'uye')
              .toLocaleLowerCase('tr-TR')
              .replace(/[^\p{L}\p{N}]+/gu, '.')
              .replace(/^\.+|\.+$/g, '')
            return (
              <div className="member-card-cell" key={m.id}>
                {/* Ekip rozetleri: kartın üstünde hangi ekiplerde olduğu belli olsun. */}
                {(teamOf[m.id] ?? []).length > 0 && (
                  <div className="member-team-badges">
                    {(teamOf[m.id] ?? []).map((tid) => (
                      <span key={tid} className="team-chip">
                        {teams.find((t) => t.id === tid)?.name ?? `Ekip #${tid}`}
                      </span>
                    ))}
                  </div>
                )}
                <ProfileCard
                key={m.id}
                className={`member-pc ${m.id === me?.id ? 'is-me' : ''}`}
                /* Drive paylaşım bağlantısı thumbnail'a çevrilir; aksi hâlde
                   <img> sayfa alır ve fotoğraf yerine boş kart çıkar. */
                avatarUrl={driveThumbnailUrl((m as any).avatar_url)}
                // Fotoğraf yoksa ya da bağlantı bozuksa isimden üretilen avatar.
                fallbackAvatarUrl={memberAvatarUrl(m.full_name)}
                name={m.full_name + (m.id === me?.id ? ' (sen)' : '')}
                title={departmentLabel(m.team_role) || roleName(m.role)}
                handle={handle}
                status={m.category ? categoryLabels[m.category] ?? m.category : 'Üye'}
                /* Alt isim kutusu (handle + "Çevrimiçi" + İletişim) çizilmez:
                   kullanıcı "sadece alttaki isim yazan kutucuk olmayacak" dedi.
                   İsim ve rol, fotoğrafın ÜSTÜNDE duruyor (aşağıdaki CSS). */
                showUserInfo={false}
                /* Bölüme göre değişen animasyonlu filigran kartın üstünde. */
                dept={m.team_role}
              />
                {/* EKİP ÜYELİĞİ: ekle / çıkar. Staff (admin+senior) için. */}
                {staff && teams.length > 0 && (
                  <div className="member-team-actions">
                    <button
                      className="link-button"
                      onClick={() => setOpenFor(openFor === m.id ? null : m.id)}
                      aria-expanded={openFor === m.id}
                    >
                      {(teamOf[m.id] ?? []).length > 0 ? 'Ekipleri düzenle' : 'Ekiplere ekle'}
                    </button>
                    {openFor === m.id && (
                      <div className="team-picker" role="group" aria-label="Ekip seç">
                        {teams.map((t) => {
                          const ekli = (teamOf[m.id] ?? []).includes(t.id)
                          return (
                            <button
                              key={t.id}
                              className={ekli ? 'is-in' : ''}
                              disabled={busyUser === m.id}
                              onClick={() => void toggleTeam(m.id, t.id, !ekli)}
                            >
                              {ekli ? '' : ''}{t.name}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {filtered.length === 0 && (
          <p className="empty">
            <span className="empty-illustration" aria-hidden="true"><Icon name="members" size={18} /></span>
            {directory.length === 0
              ? 'Henüz onaylı üye yok. Başvurular yönetim panelinden onaylandıkça burada görünecek.'
              : 'Aramana uyan üye yok. Farklı bir kelime dene.'}
          </p>
        )}
      </div>
    </div>
  )
}
type TeamBoardProps = {
  staff: boolean
  me: any | null
  users: any[]
  request: (path: string, options?: RequestInit) => Promise<any>
  setNotice: (v: string) => void
  setError: (v: string) => void
  /**
   * Veri sürümü. Ekip panosu ekip/görev/mesaj listesini KENDİ çekiyor;
   * başka ekranda (ör. yönetim paneli) ekip silinince buradaki liste eski
   * kalıyordu. Kullanıcı: "değişiklikten sonra eski şeyleri gösteriyor".
   */
  veriSurumu?: number
}
/**
 * Ekip panosu: ekibe görev verme (son teslim + süre), ilerleme paylaşma,
 * ekip duyurusu ve konuşma akışı. İlerleme güncellendiğinde akışa otomatik
 * mesaj düşer.
 */
function TeamBoard({ staff, me, users, request, setNotice, setError, veriSurumu }: TeamBoardProps) {
  const [teams, setTeams] = useState<Team[]>([])
  const [teamId, setTeamId] = useState<number | null>(null)
  const [tasks, setTasks] = useState<TeamTask[]>([])
  const [messages, setMessages] = useState<TeamMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msgText, setMsgText] = useState('')
  const [announce, setAnnounce] = useState(false)
  // Duyurular & konuşmalar paneli: sohbet gibi açılıp kapatılabilsin
  // (ekip panosunda görevlere odaklanmak isteyen paneli gizlesin).
  // MOBİLDE KAPALI BAŞLAR: dar ekranda panel + alt navigasyon çubuğu
  // birbirine sıkışıyordu; kullanıcı göreve odaklanır, paneli isterse
  // tek dokunuşla açar (geniş ekranda açık başlar).
  const [chatPanelOpen, setChatPanelOpen] = useState(
    () => typeof window === 'undefined' || window.innerWidth > 768,
  )
  const [taskForm, setTaskForm] = useState({ title: '', description: '', due_date: '' })
  const [showTaskForm, setShowTaskForm] = useState(false)
  const { askText, askConfirm, dialog } = useAsk()
  // request her render'da yenilenir; sonsuz donguyu onlemek icin ref.
  const requestRef = useRef(request)
  requestRef.current = request
  // Ekipleri yukle. `veriSurumu` bagimliligi SART: yalnizca bir kez yuklenince
  // (eski `[]` bagimliligi) yonetim panelinde ekip silinince pano ESKI listeyi
  // gostermeye devam ediyordu — kullanicinin "eski seyleri gosteriyor"
  // sikayetinin bir kaynagi burasiydi.
  useEffect(() => {
    let alive = true
    void requestRef.current('/api/v1/teams')
      .then((t: Team[]) => { if (alive) setTeams(Array.isArray(t) ? t : []) })
      .catch(() => { if (alive) setTeams([]) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [veriSurumu])
  // Secili ekibin gorevleri + konusma akisi.
  useEffect(() => {
    if (teamId == null) { setTasks([]); setMessages([]); return }
    let alive = true
    void Promise.all([
      requestRef.current(`/api/v1/teams/${teamId}/tasks`),
      requestRef.current(`/api/v1/teams/${teamId}/messages`),
    ])
      .then(([tk, ms]: [TeamTask[], TeamMessage[]]) => {
        if (!alive) return
        setTasks(Array.isArray(tk) ? tk : [])
        setMessages(Array.isArray(ms) ? ms : [])
      })
      .catch(() => { if (alive) { setTasks([]); setMessages([]) } })
    return () => { alive = false }
  }, [teamId])
  // Ilk ekibi otomatik sec.
  useEffect(() => {
    if (teamId == null && teams.length > 0) setTeamId(teams[0].id)
  }, [teams, teamId])
  async function refreshBoard(id: number) {
    const [tk, ms] = await Promise.all([
      request(`/api/v1/teams/${id}/tasks`),
      request(`/api/v1/teams/${id}/messages`),
    ])
    // %100'lü (done) görevler panoda GÖSTERİLMEZ: kullanıcı isteği
    // "görev yüzde yüz olunca silinsin". Sunucu kaydı silmez — yalnız
    // pano listesinden düşer, böylece geçmiş/istatistik korunur.
    // (Yerelde sürükle-bırakla %100 yapılan görev de `patchTask` içinde
    //  hemen düşer; bu filtre sayfa yenilendiğinde aynı sonucu verir.)
    setTasks((Array.isArray(tk) ? tk : []).filter((t: TeamTask) => Number(t.progress) < 100))
    setMessages(Array.isArray(ms) ? ms : [])
  }
  const daysLeft = (due?: string | null): number | null => {
    if (!due) return null
    const ms = new Date(`${due}T23:59:59`).getTime() - Date.now()
    return Math.ceil(ms / 86400000)
  }
  async function createTeam() {
    const name = await askText({
      title: 'Yeni ekip kur',
      label: 'Ekip adı',
      placeholder: 'örn. Yazılım Ekibi, Turnuva Ekibi',
      confirmText: 'Devam',
    })
    if (!name?.trim()) return
    const description = await askText({
      title: `“${name.trim()}” açıklaması`,
      label: 'Açıklama (opsiyonel)',
      placeholder: 'Ekibin ne yaptığını bir cümleyle yaz',
      confirmText: 'Ekibi kur',
    })
    if (description === null) return
    try {
      const team = await request('/api/v1/teams', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), description }),
      })
      setTeams((prev) => [...prev, team])
      setTeamId(team.id)
      setNotice(`“${team.name}” ekibi kuruldu`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ekip kurulamadı.')
    }
  }
  /** Staff: ekibe gorev verir (son teslim tarihi = yer taninan sure). */
  async function createTask(event: FormEvent) {
    event.preventDefault()
    if (teamId == null) return
    setBusy(true)
    try {
      await request(`/api/v1/teams/${teamId}/tasks`, {
        method: 'POST',
        body: JSON.stringify({
          title: taskForm.title,
          description: taskForm.description || null,
          due_date: taskForm.due_date || null,
        }),
      })
      setNotice('Görev verildi Ekip panosuna düştü.')
      setTaskForm({ title: '', description: '', due_date: '' })
      setShowTaskForm(false)
      await refreshBoard(teamId)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Görev oluşturulamadı.')
    } finally {
      setBusy(false)
    }
  }
  /** Ilerleme/durum guncellemesi: her uye yapabilir, akisa mesaj duser. */
  async function patchTask(task: TeamTask, payload: Record<string, unknown>) {
    try {
      const updated = await request(`/api/v1/teams/${task.team_id}/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      })
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)))
      const ms = await request(`/api/v1/teams/${task.team_id}/messages`)
      setMessages(Array.isArray(ms) ? ms : [])
      if (payload.progress != null) {
        setNotice(`İlerleme %${payload.progress} olarak paylaşıldı — ekip akışına düştü.`)
      }
      // İLERLEME %100 → GÖREV PANODAN DÜŞER.
      // Kullanıcı isteği: "görev yüzde yüz olunca silinsin". %100 olan bir
      // görev zaten yapılmıştır; panoda durması yalnızca gürültü yaratır.
      // `done` durumu sunucuda KALIR (geçmiş/istatistik için), yalnız EKRAN
      // listesinden düşer — böylece ilerleme kaydı kaybolmaz.
      if (Number(payload.progress) >= 100) {
        setTasks((prev) => prev.filter((t) => t.id !== task.id))
        setNotice(`“${task.title}” tamamlandı ve panodan kaldırıldı.`)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Görev güncellenemedi.')
    }
  }
  async function removeTask(task: TeamTask) {
    if (me?.role !== 'admin') {
      setError('Görev silme yalnızca admin yetkisiyle yapılabilir.')
      return
    }
    if (!(await askConfirm({
      title: `“${task.title}” görevi silinsin mi?`,
      body: 'Görev silme admin onayı gerektirir.',
      tone: 'danger',
      confirmText: 'Görevi sil',
    }))) return
    try {
      await request(`/api/v1/teams/${task.team_id}/tasks/${task.id}`, { method: 'DELETE' })
      setNotice('Görev silindi.')
      await refreshBoard(task.team_id)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Görev silinemedi.')
    }
  }
  async function sendMessage(event: FormEvent) {
    event.preventDefault()
    if (teamId == null || !msgText.trim()) return
    setBusy(true)
    try {
      await request(`/api/v1/teams/${teamId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          content: msgText.trim(),
          kind: announce && staff ? 'announcement' : 'message',
        }),
      })
      setMsgText('')
      setAnnounce(false)
      await refreshBoard(teamId)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mesaj gönderilemedi.')
    } finally {
      setBusy(false)
    }
  }
  const selected = teams.find((t) => t.id === teamId) ?? null
  const authorName = (id: number | null) => {
    if (id == null) return 'Sistem'
    if (id === me?.id) return 'Sen'
    const u = users.find((x) => x.id === id)
    return u?.full_name || u?.username || `Üye #${id}`
  }

  // ── Ekip üyeliği yönetimi ─────────────────────────────────────────────
  // "Ekip sohbeti yalnızca o ekipteki kişileri görsün" kuralının arayüz
  // tarafı: hoca (admin/senior) kimleri ekibe alacağını buradan belirler.
  const [members, setMembers] = useState<any[]>([])
  const [memberMsg, setMemberMsg] = useState('')

  async function loadMembers(team: number) {
    try {
      const data = await request(`/api/v1/teams/${team}/members`)
      setMembers(Array.isArray(data) ? data : [])
    } catch {
      // Üye değilsek 403 döner; sessiz geç (erişim yoksa liste boş kalır).
      setMembers([])
    }
  }
  // Ekip değişince üye listesini tazele.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- loadMembers her render'da yeniden oluşur; bağımlılık yalnız teamId olmalı
  useEffect(() => { if (teamId != null) void loadMembers(teamId) }, [teamId, request])

  async function addMember(userId: number) {
    if (teamId == null) return
    try {
      await request(`/api/v1/teams/${teamId}/members`, {
        method: 'POST',
        body: JSON.stringify({ user_id: userId }),
      })
      setMemberMsg('Üye eklendi.')
      await Promise.all([loadMembers(teamId), refreshBoard(teamId)])
    } catch (e) {
      setMemberMsg(e instanceof Error ? e.message : 'Üye eklenemedi.')
    }
  }

  async function removeMember(userId: number) {
    if (teamId == null) return
    const ok = await askConfirm({
      title: 'Ekipten çıkarılsın mı?',
      body: 'Bu kişi ekip sohbetini ve görev listesini göremeyecek.',
      tone: 'danger',
      confirmText: 'Çıkar',
    })
    if (!ok) return
    try {
      await request(`/api/v1/teams/${teamId}/members/${userId}`, { method: 'DELETE' })
      setMemberMsg('Üye çıkarıldı.')
      await Promise.all([loadMembers(teamId), refreshBoard(teamId)])
    } catch (e) {
      setMemberMsg(e instanceof Error ? e.message : 'Üye çıkarılamadı.')
    }
  }

  // ──

return (
    <div className="board-page">
      <section className="club-hero">
        <div>
          <h1>Ekip panosu</h1>
          <p className="muted">Görevi ver, ilerlemeyi paylaş, yer tanınan süreyi takip et ve ekip içinde konuş.</p>
        </div>
        <div className="club-counts">
          <span><b>{teams.length}</b> ekip</span>
          <span><b>{tasks.filter((t) => t.status !== 'done').length}</b> açık görev</span>
          {staff && <button className="primary-button small" onClick={() => void createTeam()}>+ Ekip kur</button>}
        </div>
      </section>
      {loading && <p className="muted">Ekipler yükleniyor…</p>}
      {!loading && teams.length === 0 && (
        <p className="empty">
          <span className="empty-illustration" aria-hidden="true"><Icon name="tasks" size={18} /></span>
          Henüz ekip kurulmamış.
          {staff ? ' “+ Ekip kur” ile ilk ekibi oluştur; ardından görev ver ve akışı başlat.' : ''}
        </p>
      )}
      {teams.length > 0 && (
        <div className="team-tabs" role="tablist" aria-label="Ekip sekmeleri"
          onKeyDown={(e) => {
            // Sekme kalıbı (WCAG 2.1.1): ok tuşlarıyla gezinilebilir olmalı.
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
            e.preventDefault()
            const i = teams.findIndex((t) => t.id === teamId)
            if (i < 0) return
            const next = teams[(i + (e.key === 'ArrowRight' ? 1 : teams.length - 1)) % teams.length]
            if (next) setTeamId(next.id)
          }}
        >
          {teams.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={teamId === t.id}
              tabIndex={teamId === t.id ? 0 : -1}
              className={teamId === t.id ? 'selected' : ''}
              onClick={() => setTeamId(t.id)}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}
      {selected && (
        <div className="board-grid">
          {/* ── Ekip üyeleri (staff yönetir) ─────────────────────────── */}
          {staff && (
            <section className="panel team-members-panel">
              <div className="panel-head">
                <div>
                  <h2>{selected.name} ekibi</h2>
                  <p className="muted">
                    Ekip sohbetini ve görevleri yalnız bu kişiler görür.
                  </p>
                </div>
              </div>

              <ul className="team-members">
                {members.map((m) => (
                  <li key={m.id}>
                    <span>
                      <b>{m.user_name}</b>
                      <em className={`role-badge ${m.user_role}`}>{m.user_role}</em>
                    </span>
                    <button
                      className="link-button"
                      onClick={() => void removeMember(m.user_id)}
                    >Çıkar</button>
                  </li>
                ))}
                {members.length === 0 && (
                  <li className="muted">Bu ekipte henüz üye yok.</li>
                )}
              </ul>

              {/* Ekibe eklenebilecek kişiler: staff olmayanlar. */}
              <details className="add-member">
                <summary>+ Ekip üyesi ekle</summary>
                <div className="add-member-list">
                  {users
                    .filter((u) => !members.some((m) => m.user_id === u.id))
                    .map((u) => (
                      <button
                        key={u.id}
                        onClick={() => void addMember(u.id)}
                      >
                        {u.full_name || u.username}
                      </button>
                    ))}
                  {users.every((u) => members.some((m) => m.user_id === u.id)) && (
                    <p className="muted">Tüm üyeler bu ekipte.</p>
                  )}
                </div>
              </details>
              {memberMsg && <p className="muted">{memberMsg}</p>}
            </section>
          )}

          <section className="panel tasks-panel">
            <div className="panel-head">
              <div>
                <h2>Görevler</h2>
                <p className="muted">{selected.description || `${selected.name} ekibinin görevleri`}</p>
              </div>
              {staff && (
                <button onClick={() => setShowTaskForm((v) => !v)}>
                  {showTaskForm ? 'Vazgeç' : '+ Görev ver'}
                </button>
              )}
            </div>
            {showTaskForm && (
              <form className="task-form" onSubmit={createTask}>
                <label>Görev başlığı
                  <input value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} required placeholder="örn. Kayıt formunu bitir" />
                </label>
                <label>Açıklama
                  <input value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} placeholder="opsiyonel" />
                </label>
                <label>Yer tanınan süre (son teslim)
                  <input type="date" value={taskForm.due_date} onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })} />
                </label>
                <button className="primary-button" disabled={busy}>{busy ? 'Veriliyor…' : 'Görevi ver'}</button>
              </form>
            )}
            <div className="task-list">
              {tasks.map((t) => {
                const left = daysLeft(t.due_date)
                // Görev kartı: soldan kaydırınca arşiv / sil çubuğu açılır
                // (React Bits SwipeRow). Yetki yoksa sadece okunur kalır.
                const canManage = me?.role === 'admin'
                const body = (
                  <>
                    <header>
                      <strong>{t.title}</strong>
                      <span className={`task-status ${t.status}`}>
                        {t.status === 'done' ? 'Tamamlandı' : t.status === 'in_progress' ? '▶️ Devam ediyor' : '🆕 Açık'}
                      </span>
                    </header>
                    {t.description && <p>{t.description}</p>}
                    <footer className="task-meta">
                      {t.due_date ? (
                        <small className={`due ${left != null && left < 0 ? 'overdue' : ''}`}>
                          {t.due_date} · {left == null ? '' : left < 0 ? `${Math.abs(left)} gün gecikti` : left === 0 ? 'son gün!' : `${left} gün kaldı`}
                        </small>
                      ) : (
                        <small className="due muted">Süre belirtilmemiş</small>
                      )}
                      {me?.role === 'admin' && (
                        <button className="link-button" onClick={() => void removeTask(t)}>Sil</button>
                      )}
                    </footer>
                    {/* İLERLEME KAYDIRICIĞI KALDIRILDI (kullanıcı isteği).
                        Yüzde ince ayar gereksiz yere alan kaplıyor ve
                        telefonda kullanışlı değildi. Yerine tek bir net
                        eylem var: "Tamamlandı". Görev ya açıktır ya bitti —
                        kısmi ilerleme takibi gereksiz karmaşıklıktı.
                        Sunucuda `progress` alanı KORUNUR (100'e çekilir),
                        böylece geçmiş veri tutarlı kalır. */}
                    <button
                      className="primary-button small task-done-btn"
                      onClick={() => void patchTask(t, { progress: 100, status: 'done' })}
                    >
                      Tamamlandı
                    </button>
                  </>
                )
                return (
                  <SwipeRow
                    key={t.id}
                    label={`Görev: ${t.title}`}
                    disabled={!canManage}
                    actions={
                      canManage
                        ? [
                            { id: 'archive', label: 'Arşiv' },
                            { id: 'delete', label: 'Sil', icon: <Icon name="trash" />, dismiss: true },
                          ]
                        : []
                    }
                    onAction={(a) => {
                      // Backend'de arşiv ucu yok: görevi "done" işaretleyip
                      // kullanıcıya bildiriyoruz. Sil ise mevcut uçta.
                      if (a.id === 'archive') {
                        void patchTask(t, { status: 'done', progress: 100 })
                        setNotice(`“${t.title}” arşivlendi`)
                      } else if (a.id === 'delete') {
                        void removeTask(t)
                      }
                    }}
                  >
                    {body}
                  </SwipeRow>
                )
              })}
              {tasks.length === 0 && (
                <p className="empty">
                  <span className="empty-illustration" aria-hidden="true"><Icon name="tasks" size={18} /></span>
                  {staff ? 'Bu ekibe henüz görev verilmedi. “+ Görev ver” ile başla.' : 'Ekibe henüz görev verilmedi.'}
                </p>
              )}
            </div>
          </section>
          <section className={`panel chat-panel ${chatPanelOpen ? 'open' : 'closed'}`}>
            {/* Başlık da düğmedir: dar ekranda "başlığa dokun" dediğimiz
                yerde gerçekten dokunulabilir olsun (metin söz veriyor). */}
            <div className="panel-head chat-panel-head">
              <div className="chat-panel-toggle">
                <button
                  type="button"
                  onClick={() => setChatPanelOpen((v) => !v)}
                  aria-expanded={chatPanelOpen}
                  aria-controls="team-chat-body"
                >
                  <h2>Duyurular & konuşmalar</h2>
                  <p className="muted">
                    {chatPanelOpen
                      ? 'Ekip içi mesajlar ve ekibe özel duyurular.'
                      : 'Panel gizli — açmak için buraya dokun.'}
                  </p>
                </button>
              </div>
              <button
                className="panel-collapse"
                onClick={() => setChatPanelOpen((v) => !v)}
                aria-expanded={chatPanelOpen}
                aria-controls="team-chat-body"
                aria-label={chatPanelOpen ? 'Duyurular panelini kapat' : 'Duyurular panelini aç'}
                title={chatPanelOpen ? 'Paneli kapat' : 'Paneli aç'}
              >
                {chatPanelOpen ? '▲ Kapat' : '▼ Aç'}
              </button>
            </div>
            <div id="team-chat-body" className="panel-collapse-body" hidden={!chatPanelOpen}>
            <div className="chat-list">
              {messages.map((m) => (
                <article className={`chat-item ${m.kind}`} key={m.id}>
                  <header>
                    <strong>{m.kind === 'announcement' ? 'Duyuru · ' : ''}{authorName(m.user_id)}</strong>
                    <small>{new Date(m.created_at).toLocaleString('tr-TR')}</small>
                  </header>
                  <p>{m.content}</p>
                </article>
              ))}
              {messages.length === 0 && (
                <p className="empty"><span className="empty-illustration" aria-hidden="true"><Icon name="chat" size={18} /></span>Henüz mesaj yok — ilk mesajı sen yaz.</p>
              )}
            </div>
            <form className="chat-form" onSubmit={sendMessage}>
              <textarea
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                placeholder={staff && announce ? 'Duyuru metni…' : 'Ekip arkadaşlarına yaz…'}
                rows={2}
                required
              />
              <div className="chat-actions">
                {staff && (
                  <label className="check">
                    <input type="checkbox" checked={announce} onChange={(e) => setAnnounce(e.currentTarget.checked)} />
                    Duyuru olarak paylaş
                  </label>
                )}
                <button className="primary-button" disabled={busy || !msgText.trim()}>Gönder →</button>
              </div>
            </form>
            </div>
          </section>
        </div>
      )}
      {dialog}
    </div>
  )
}
/** Planlar: kulüp etkinlikleri, aylık hedefler ve yol haritası. */
/** Planlari iCal (.ics) olarak disa aktarir; takvim uygulamasina eklenir. */
function downloadIcs(plans: Plan[]) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'
  const day = (d: string) => d.replace(/-/g, '')
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
  const events = plans.filter((p) => p.start_date || p.end_date).map((p) => {
    // Tum gun etkinligi: [baslangic, bitis+1] araligi DTEND haric tutulur.
    const start = day(p.start_date ?? p.end_date ?? '')
    const end = day(p.end_date ?? p.start_date ?? '')
    return [
      'BEGIN:VEVENT',
      `UID:plan-${p.id}@klup`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${day(new Date(new Date(end).getTime() + 86400000).toISOString().slice(0, 10))}`,
      `SUMMARY:${esc(p.title)}`,
      `DESCRIPTION:${esc([p.summary, p.content].filter(Boolean).join(' — '))}`,
      `STATUS:${p.status === 'done' ? 'COMPLETED' : p.status === 'active' ? 'CONFIRMED' : 'TENTATIVE'}`,
      'END:VEVENT',
    ].join('\r\n')
  })
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CZAL SOFTWARE//Kulup Planlari//TR',
    'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...events, 'END:VCALENDAR'].join('\r\n')
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'kulup-planlari.ics'
  link.click()
  URL.revokeObjectURL(url)
}
/** Resimli başarılar slaytı: görselli başarıları otomatik döndürür. */
function AchievementSlider({ items, autoplay }: { items: Publication[]; autoplay?: boolean }) {
  const withImages = items.filter((x) => Boolean(x.image_url))
  const [index, setIndex] = useState(0)
  useEffect(() => {
    if (!autoplay || withImages.length <= 1) return
    const timer = window.setInterval(() => {
      setIndex((i) => (i + 1) % withImages.length)
    }, 5000)
    return () => window.clearInterval(timer)
  }, [autoplay, withImages.length])
  if (withImages.length === 0) return null
  const safeIndex = index % withImages.length
  const current = withImages[safeIndex]
  return (
    <div className="hero-slider" aria-roledescription="slayt gösterisi">
      <div className="slider-frame" key={current.id}>
        <img
          src={current.image_url!}
          alt={current.title}
          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }}
        />
        <div className="slider-caption">
          <small>Başarı · {current.date}</small>
          <h3>{current.title}</h3>
          <p>{current.summary}</p>
        </div>
      </div>
      {withImages.length > 1 && (
        <div className="slider-dots">
          {withImages.map((x, i) => (
            <button
              key={x.id}
              className={i === safeIndex ? 'on' : ''}
              onClick={() => setIndex(i)}
              aria-label={`${i + 1}. slayt`}
            />
          ))}
        </div>
      )}
    </div>
  )
}
export function PublicHome({ onLogin, onEnter, loggedIn, autoplay, theme, onToggleTheme }: {
  onLogin: () => void
  onEnter?: () => void
  loggedIn?: boolean
  autoplay?: boolean
  /** Giriş yapmadan da tema değiştirilebilsin (tercih localStorage'da kalır). */
  theme?: 'light' | 'dark'
  onToggleTheme?: () => void
}) {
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
    // NOT: /api/v1/plans BILERE OZEL (oturumsuz 401). Vitrin herkese acik
    // oldugu icin cekilemez; bu yuzden sayac da tutulmaz. Yanlis bilgi
    // gostermek yerine hero'da kilit rozeti kullanilir.
    void Promise.all([
      get('/api/v1/announcements'),
      get('/api/v1/achievements'),
    ])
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
      {/* Tıklama kıvılcımı efekti kaldırıldı (dekoratif, işlevsiz). */}
      <nav className="public-nav">
        <span className="brand-badge"><span className="brand-mark">CZ</span><span className="brand-text">CZAL <em>Software</em></span></span>
        <div className="public-links">
          {/* "Planlar" ve "Projeler" bağlantıları kaldırıldı: bölümler
              yeni adlarını aldı (Başarılar / Etkinlikler). */}
          <a href="#basarilar">Başarılar</a>
          <a href="#iletisim">İletişim</a>
        </div>
        {onToggleTheme && (
          <button
            className="theme-toggle public"
            onClick={onToggleTheme}
            title="Giriş yapmadan tema değiştir"
            aria-label="Tema değiştir"
          >
            <Icon name={theme === 'light' ? 'moon' : 'sun'} /> {theme === 'light' ? 'Koyu tema' : 'Açık tema'}
          </button>
        )}
        {loggedIn ? (
          <button className="primary-button small" onClick={onEnter}>← Panele dön</button>
        ) : (
          <button className="primary-button small" onClick={onLogin}>Panele giriş</button>
        )}
      </nav>
      <section className="hero-section">
        <div className="hero-copy">
          <span className="pill">Kulüp envanter ve operasyon platformu</span>
          <h1>Kulübün<br /><em>üretim alanı.</em></h1>
          <p>Ekipman, stok, zimmet ve kulüp içeriğini sade bir çalışma alanında bir araya getir.</p>
          <div className="hero-actions">
            <button className="primary-button" onClick={onLogin}>
              {loggedIn ? 'Panele dön' : 'Sisteme giriş yap'} <Icon name="chevronRight" size={14} />
            </button>
          </div>
          <dl className="hero-stats">
            <div><dt>{statsReady ? announcements.length : '…'}</dt><dd>duyuru</dd></div>
            <div><dt>{statsReady ? achievements.length : '…'}</dt><dd>başarı</dd></div>
            {/* Planlar üyelere özel; sayı vermek yerine kapı rozeti gösterilir. */}
            <div><dt aria-hidden="true"><Icon name="lock" size={22} /></dt><dd>üyelere özel takvim</dd></div>
          </dl>
        </div>
      </section>
      <section className="feature-grid">
        {/* Kart adları sadeleştirildi: Stok / Zimmet / Üyelik / Vitrin. */}
        <article className="feature-card"><span className="feature-icon"><Icon name="package" size={18} /></span><h3>Stok</h3><p>Ürün, konum ve minimum stok takibini tek ekrandan yönet.</p></article>
        <article className="feature-card"><span className="feature-icon"><Icon name="transfer" size={18} /></span><h3>Zimmet</h3><p>Üyelerin aldıkları envanterler kayıt altında.</p></article>
        <article className="feature-card"><span className="feature-icon"><Icon name="check" size={18} /></span><h3>Üyelik</h3><p>Üyeler adminlerin onayıyla katılabilir.</p></article>
        <article className="feature-card"><span className="feature-icon"><Icon name="megaphone" size={18} /></span><h3>Vitrin</h3><p>Duyurular, başarılar ve yaklaşan etkinlikler herkese açık.</p></article>
      </section>
      <section className="content-preview" id="basarilar">
        <h2>Başarılar</h2>
        <AchievementSlider items={achievements} autoplay={autoplay} />
        <div className="public-card-grid">
          {announcements.map((x) => (
            <article className="public-card" key={x.id}>
              {x.image_url && (
                <img className="card-image" src={x.image_url} alt="" loading="lazy"
                  onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} />
              )}
              <small>Duyuru · {x.date}</small><h3>{x.title}</h3><p>{x.summary}</p>
            </article>
          ))}
          {achievements.map((x) => (
            <article className="public-card achievement" key={`a${x.id}`}>
              {x.image_url && (
                <img className="card-image" src={x.image_url} alt="" loading="lazy"
                  onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} />
              )}
              <small>Başarı · {x.date}</small><h3>{x.title}</h3><p>{x.summary}</p>
            </article>
          ))}
          {announcements.length === 0 && achievements.length === 0 && (
            <article className="public-card"><small>YAKINDA</small><h3>İlk duyuru yolda</h3><p>Duyurular yayınlandığında burada görünecek.</p></article>
          )}
        </div>
      </section>
      {/* Etkinlikler/plans herkese acik DEGIL (/api/v1/plans oturumsuz 401).
          Vitrinde sayi vermek yaniltici olurdu; onun yerine uyelere
          yonlendiren bir cagri yapilir. Gercek takvim panelde "Takvim"dedir. */}
      <section className="content-preview" id="etkinlikler">
        <h2>Etkinlikler</h2>
        <div className="public-card-grid">
          <article className="public-card public-card-cta">
            <small>ÜYELERE ÖZEL</small>
            <h3>Etkinlik takvimi panelde</h3>
            <p>Yaklaşan etkinlikler, hedef tarihler ve durumları giriş yaptıktan sonra Takvim bölümünde görünür.</p>
            <button className="primary-button small" onClick={onLogin}>
              {loggedIn ? 'Panele dön →' : 'Sisteme giriş yap →'}
            </button>
          </article>
        </div>
      </section>
      <footer className="contact-section" id="iletisim">
        <p className="eyebrow">İLETİŞİM</p>
        <h2>Ordexa Studios <em>ile iletişime geç</em></h2>
        <p>Kulüp üyeliği, ekipman talepleri ve iş birliği için bizimle iletişime geçin.</p>
        <a className="primary-button contact-button" href="mailto:ordexastudios@gmail.com?subject=Kulüp%20Envanter%20—%20İletişim">ORDEXA</a>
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
  motion: 'on' | 'off'
  setMotion: (v: 'on' | 'off') => void
  autoplay: 'on' | 'off'
  setAutoplay: (v: 'on' | 'off') => void
  authConfig?: AuthConfig | null
  onRefreshAuthConfig?: () => void
  onUpdated: (me: any) => void
}
function SettingsPanel({ me, request, setNotice, setError, theme, setTheme, motion, setMotion, autoplay, setAutoplay, authConfig, onRefreshAuthConfig, onUpdated }: SettingsProps) {
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', team_role: '', avatar_url: '' })
  const [pw, setPw] = useState('')
  // Ayarlar'daki "Şifre değiştir" alanında da göster/gizle düğmesi var.
  const [showPw, setShowPw] = useState(false)
  // E-posta gönderim testi (yalnızca admin): "gitti dedi ama gelmedi"
  // durumunun GERÇEK nedenini gösterir (ör. Gmail 535 kimlik doğrulama hatası).
  const [mailTo, setMailTo] = useState('')
  const [mailBusy, setMailBusy] = useState(false)
  const [mailResult, setMailResult] = useState<{ ok: boolean; to?: string; detail?: string | null } | null>(null)
  const [bridgeCopied, setBridgeCopied] = useState(false)
  async function copyGmailBridgeScript() {
    try {
      await navigator.clipboard.writeText(GMAIL_BRIDGE_SCRIPT)
      setBridgeCopied(true)
      setNotice('Apps Script kodu panoya kopyalandı.')
      window.setTimeout(() => setBridgeCopied(false), 2500)
    } catch {
      setError('Kopyalanamadı — docs/gmail-bridge.gs dosyasını açıp kopyalayabilirsin.')
    }
  }
  async function sendMailTest(e: FormEvent) {
    e.preventDefault()
    setMailBusy(true)
    setMailResult(null)
    try {
      const body = await request('/api/v1/auth/mail-test', {
        method: 'POST',
        body: JSON.stringify({ to: mailTo.trim() || null }),
      })
      setMailResult({ ok: Boolean(body?.ok), to: body?.to, detail: body?.detail })
      if (body?.ok) setNotice(`Test e-postası gönderildi: ${body.to}`)
      else setError(body?.detail ?? 'E-posta gönderilemedi.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'E-posta testi başarısız.')
    } finally {
      setMailBusy(false)
    }
  }
  useEffect(() => {
    if (me) setForm({
      full_name: me.full_name ?? '', email: me.email ?? '', phone: me.phone ?? '',
      team_role: me.team_role ?? '', avatar_url: me.avatar_url ?? '',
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
        {form.avatar_url ? (
          <>
            <img
              className="avatar large"
              src={driveThumbnailUrl(form.avatar_url)}
              alt="Profil fotoğrafın"
              onError={(e) => { const el = e.currentTarget as HTMLImageElement; el.style.display = 'none'; (el.nextElementSibling as HTMLElement | null)?.removeAttribute('hidden') }}
            />
            <span className="avatar large" hidden>{initials(me?.full_name || me?.username)}</span>
          </>
        ) : (
          <span className="avatar large">{initials(me?.full_name || me?.username)}</span>
        )}
        <div>
          <h1>{me?.full_name || me?.username || 'Profil'}</h1>
          <p className="muted">@{me?.username} · {roleHints[me?.role as Role] ?? 'Üye'}</p>
        </div>
        <span className={`role-badge ${me?.role ?? 'junior'}`}>{roleName(me?.role)}</span>
      </div>
      <div className="settings-grid">
        <form className="settings-card" onSubmit={saveProfile}>
          <h2>Profil bilgileri</h2>
          <p className="muted">Kullanıcı adın ve rolün değişmez. Diğer alanları güncelleyebilirsin.</p>
          <label>Kullanıcı adı<input value={me?.username ?? ''} disabled /></label>
          <label>Rol<input value={roleName(me?.role)} disabled /></label>
          <label>Ad Soyad<input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></label>
          <label>E-posta<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label>Telefon<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
          <label>Bölümün (ne iş yapıyorsun)
            <select value={form.team_role} onChange={(e) => setForm({ ...form, team_role: e.target.value })}>
              <option value="">Seçiniz… (opsiyonel)</option>
              {departmentSelectOptions(form.team_role).map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <small className="hint">Yazılım / Mekanik / Karışık / Diğer — filigran buna göre çizilir.</small>
          </label>
          <label>Profil fotoğrafı (isteğe bağlı)
            <input
              type="url"
              placeholder="https://… (resim bağlantısı)"
              value={form.avatar_url}
              onChange={(e) => setForm({ ...form, avatar_url: e.target.value })}
            />
            <small className="hint">Dosya yüklenmez — bir bağlantı yapıştır. Boş bırakırsan isminle bir avatar üretilir.</small>
          </label>
          <button className="primary-button">Kaydet</button>
        </form>
        <form className="settings-card" onSubmit={changePassword}>
          <h2>Şifre değiştir</h2>
          <label className="pw-label" htmlFor="settings-new-password">Yeni şifre (en az 8 karakter)</label>
          <span className="password-wrap">
            <input
              id="settings-new-password"
              type={showPw ? 'text' : 'password'}
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
            />
            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowPw((v) => !v)}
              aria-controls="settings-new-password"
              aria-pressed={showPw}
              aria-label={showPw ? 'Şifreyi gizle' : 'Şifreyi göster'}
              title={showPw ? 'Şifreyi gizle' : 'Şifreyi göster'}
            >
              <Icon name={showPw ? 'viewOff' : 'view'} />
            </button>
          </span>
          <button className="primary-button">Şifreyi güncelle</button>
        </form>
        <div className="settings-card">
          <h2>Görünüm & hareket</h2>
          <p className="muted">Arayüz tercihlerin tarayıcıda saklanır.</p>
          <div className="theme-row">
            <button className={theme === 'light' ? 'selected' : ''} onClick={() => setTheme('light')}>Açık</button>
            <button className={theme === 'dark' ? 'selected' : ''} onClick={() => setTheme('dark')}>Koyu</button>
          </div>
          <div className="pref-row">
            <span>Animasyonlar</span>
            <div className="theme-row compact">
              <button className={motion === 'on' ? 'selected' : ''} onClick={() => setMotion('on')}>Açık</button>
              <button className={motion === 'off' ? 'selected' : ''} onClick={() => setMotion('off')}>Kapalı</button>
            </div>
          </div>
          <div className="pref-row">
            <span>Başarı slaydı otomatik oynat</span>
            <div className="theme-row compact">
              <button className={autoplay === 'on' ? 'selected' : ''} onClick={() => setAutoplay('on')}>Açık</button>
              <button className={autoplay === 'off' ? 'selected' : ''} onClick={() => setAutoplay('off')}>Kapalı</button>
            </div>
          </div>
        </div>
        {me?.role === 'admin' && (
          <>
          <div className="settings-card security-status-card">
            <div className="security-card-head">
              <h2><Icon name="lock" size={16} /> Güvenlik &amp; Ücretsiz E-posta Durumu</h2>
              {onRefreshAuthConfig && (
                <button
                  type="button"
                  className="outline-button small"
                  onClick={onRefreshAuthConfig}
                >
                  Durumu yenile
                </button>
              )}
            </div>
            <p className="muted">
              Canlı ayarlar <code>/api/v1/auth/config</code> ucundan okunur.
            </p>
            <div className="security-badges">
              <div className="security-badge-row">
                <span>E-posta sağlayıcı</span>
                <strong className={`sec-pill ${authConfig?.mail_enabled ? 'ok' : 'muted-pill'}`}>
                  {authConfig ? formatMailProvider(authConfig.mail_provider) : 'Yükleniyor…'}
                </strong>
              </div>
              <div className="security-badge-row">
                <span>E-posta doğrulama</span>
                <strong className={`sec-pill ${authConfig?.email_verification_required ? 'ok' : 'off'}`}>
                  {authConfig ? (authConfig.email_verification_required ? 'Aktif' : 'Pasif') : '—'}
                </strong>
              </div>
              <div className="security-badge-row">
                <span>Brute-Force kalkanı</span>
                <strong className={`sec-pill ${authConfig?.bruteforce_protection ? 'ok' : authConfig ? 'off' : 'muted-pill'}`}>
                  {authConfig ? (authConfig.bruteforce_protection ? 'Aktif' : 'Pasif') : '—'}
                </strong>
              </div>
            </div>
            <details className="mail-setup" open={!authConfig?.mail_enabled}>
              <summary>Ücretsiz Gmail Köprüsü kurulumu (telefon/kart yok — 3 adım)</summary>
              <ol>
                <li>
                  <code>script.google.com</code> adresinde <b>Yeni proje</b> aç,{' '}
                  <code>docs/gmail-bridge.gs</code> kodunu yapıştır ve kaydet.
                  <div style={{ marginTop: 6 }}>
                    <button
                      type="button"
                      className="outline-button small"
                      onClick={copyGmailBridgeScript}
                    >
                      {bridgeCopied ? 'Kopyalandı' : 'Apps Script kodunu kopyala'}
                    </button>
                  </div>
                </li>
                <li>
                  <b>Proje Ayarları → Komut Dosyası Özellikleri</b> içine{' '}
                  <code>MAIL_WEBHOOK_SECRET</code> (uzun rastgele anahtar) ekle, sonra{' '}
                  <b>Dağıt → Yeni dağıtım → Web uygulaması</b> (Çalıştıran: <b>Ben</b>, Erişimi olanlar: <b>Herkes</b>) seçip <code>/exec</code> adresini kopyala.
                </li>
                <li>
                  Render → <b>Environment</b> bölümüne ekle ve kaydet:
                  <ul>
                    <li><code>MAIL_WEBHOOK_URL</code> = kopyaladığın <code>/exec</code> adresi</li>
                    <li><code>MAIL_WEBHOOK_SECRET</code> = aynı gizli anahtar</li>
                    <li><code>EMAIL_VERIFICATION_MODE=auto</code></li>
                  </ul>
                </li>
              </ol>
              <p className="muted" style={{ marginTop: 8, fontSize: 12 }}>
                Günde 100 ücretsiz e-posta gönderir; Gmail gelen kutunu okumaz. Kendi alan adın varsa <code>RESEND_API_KEY</code> (GitHub ile giriş, telefon yok) da kullanabilirsin.
              </p>
            </details>
          </div>
          <form className="settings-card" onSubmit={sendMailTest}>
            <h2>E-posta gönderim testi</h2>
            <p className="muted">
              Sistem e-postası gönderilemiyorsa gerçek SMTP/API hatası burada görünür.
              Yalnızca yöneticiler kullanabilir.
            </p>
            <details className="mail-setup">
              <summary>SMTP ayarlarım nerede? (Gmail)</summary>
              <ol>
                <li>
                  Google Hesabı → <b>Güvenlik</b> → <b>2 Adımlı Doğrulama</b> açık olmalı.
                </li>
                <li>
                  Google Hesabı → <b>Uygulama parolaları</b> → “Mail” için
                  <b> 16 haneli</b> parola üret. Normal hesap şifresi <b>ÇALIŞMAZ</b>.
                </li>
                <li>
                  Render → servis → <b>Environment</b> → şu üç anahtarı <b>elle</b> gir
                  (<code>render.yaml</code> boş bırakır, otomatik gelmez):
                  <ul>
                    <li><code>SMTP_USER</code> = tam Gmail adresin</li>
                    <li><code>SMTP_PASSWORD</code> = 16 haneli uygulama parolası</li>
                    <li><code>SMTP_HOST</code> = smtp.gmail.com · <code>SMTP_PORT</code> = 587</li>
                  </ul>
                </li>
                <li>Kaydettikten sonra servis otomatik yeniden başlar, sonra testi gönder.</li>
              </ol>
              <p className="hint">
                Aşağıdaki sonuçta “SMTP yapılandırması eksik” yazıyorsa bu
                değişkenler Render'da tanımlı DEĞİLDİR demektir.
              </p>
            </details>
            <label>Alıcı adres (boşsa kendi adresin)
              <input
                type="email"
                value={mailTo}
                onChange={(e) => setMailTo(e.target.value)}
                placeholder={me?.email ?? 'ad@ornek.com'}
              />
            </label>
            <button className="primary-button" disabled={mailBusy}>
              {mailBusy ? 'Gönderiliyor…' : 'Test e-postası gönder'}
            </button>
            {mailResult && (
              <p className={mailResult.ok ? 'hint' : 'hint warning'}>
                {mailResult.ok
                  ? `Gönderildi: ${mailResult.to}`
                  : `${mailResult.detail ?? 'Gönderilemedi.'}`}
              </p>
            )}
          </form>
          </>
        )}
      </div>
    </section>
  )
}
type AdminProps = {
  request: (path: string, options?: RequestInit) => Promise<any>
  categories: Category[]
  onExport: (kind: 'members' | 'categories') => void
  me: any | null
  /** Veri sürümü: başka ekranlarda yapılan değişikliklerden sonra bu
   *  panelin listelerini de tazelemek için (kullanıcı: "eski şeyleri
   *  gösteriyor"). Artan değer, panelin veriyi yeniden çekmesini tetikler. */
  veriSurumu: number
  /**
   * Yazma sonrası çağrılır: envanter/konum gibi diğer ekranların da
   * tazelemesi için merkezî "veri değişti" sinyalini yükseltir.
   * (Kullanıcı: "değişiklikten sonra site kendini oto yenilesin".)
   */
  onVeriDegisti?: () => void | Promise<void>
}
const auditActionLabels: Record<string, string> = {
  'user.approved': 'Üye onaylandı',
  'user.rejected': 'Başvuru reddedildi',
  'user.role_changed': 'Rol değişti',
  'user.deactivated': 'Hesap pasifleştirildi',
  'item.created': 'Ürün eklendi',
  'item.updated': 'Ürün güncellendi',
  'item.deleted': 'Ürün silindi',
  'stock.in': 'Stok girişi',
  'stock.out': 'Stok çıkışı',
  'stock.adjustment': 'Stok düzeltme',
  'assignment.created': 'Zimmet oluşturuldu',
  'assignment.returned': 'İade alındı',
  'category.created': 'Kategori eklendi',
  'category.updated': 'Kategori güncellendi',
  'category.deleted': 'Kategori silindi',
}
/** Denetim kaydi ekrani: kim, ne zaman, ne yapti (staff-only). */
function AuditLogView({ rows, request, canManage, onChanged }: {
  rows: any[]; request: (p: string, o?: RequestInit) => Promise<any>; canManage: boolean; onChanged: () => void
}) {
  const [query, setQuery] = useState('')
  const [action, setAction] = useState('all')
  const [actor, setActor] = useState('all')
  const [busy, setBusy] = useState(false)
  const { askText, askConfirm, dialog } = useAsk()
  const actions = useMemo(() => Array.from(new Set(rows.map((r) => r.action))).sort(), [rows])
  const actorName = (id: number | null) => (id ? `#${id}` : 'sistem')
  const filtered = rows.filter((r) => {
    const q = query.trim().toLocaleLowerCase('tr-TR')
    const detail = JSON.stringify(r.details ?? {}).toLocaleLowerCase('tr-TR')
    const matchQuery = !q || (auditActionLabels[r.action] ?? r.action).toLocaleLowerCase('tr-TR').includes(q)
      || String(r.entity_type ?? '').toLocaleLowerCase('tr-TR').includes(q) || detail.includes(q)
    const matchAction = action === 'all' || r.action === action
    const matchActor = actor === 'all' || String(r.user_id) === actor
    return matchQuery && matchAction && matchActor
  })
  const actors = useMemo(() => Array.from(new Set(rows.map((r) => r.user_id).filter(Boolean))).sort() as number[], [rows])

  /** Tek tek silme: kritik işlem — yazılı onay istenir. */
  async function removeOne(id: number) {
    if (!(await askText({
      title: 'Bu denetim kaydı silinsin mi?',
      body: 'Denetim izi kalıcı olarak silinir. Bu kaydın neyi kimin yaptığını bir daha göremezsin.',
      tone: 'danger', label: 'Onay metni', requireText: 'SİL', placeholder: 'SİL', confirmText: 'Kalıcı olarak sil',
    }))) return
    setBusy(true)
    try {
      await request(`/api/v1/audit-logs/${id}`, { method: 'DELETE' })
      onChanged()
    } catch (err) {
      setFeedback(`⚠️ ${err instanceof Error ? err.message : 'Kayıt silinemedi.'}`)
    } finally {
      setBusy(false)
    }
  }

  /** Toplu silme: ne kadar kayıt silineceği yazılı onayda belirtilir. */
  async function removeAll() {
    const count = rows.length
    if (!count) return
    if (!(await askConfirm({
      title: `${count} denetim kaydının tamamı silinsin mi?`,
      body: 'Tüm geçmiş kalıcı olarak yok edilir. Bu işlem geri alınamaz.',
      tone: 'danger', confirmText: `Evet, ${count} kaydı sil`,
    }))) return
    setBusy(true)
    try {
      await request('/api/v1/audit-logs', { method: 'DELETE' })
      onChanged()
    } catch (err) {
      setFeedback(`⚠️ ${err instanceof Error ? err.message : 'Kayıtlar silinemedi.'}`)
    } finally {
      setBusy(false)
    }
  }
  const [feedback, setFeedback] = useState('')
  return (
    <div className="audit-view">
      <p className="hint">Kim, ne zaman, ne yaptı? Stok hareketleri, zimmet/iade, üye onayları ve rol değişiklikleri burada izlenir. Kayıtları yalnız admin silebilir.</p>
      {feedback && (
        <p className={`admin-feedback ${feedback.startsWith('⚠️') ? 'danger' : 'success'}`} role="status" aria-live="polite">
          {feedback}<button onClick={() => setFeedback('')}>×</button>
        </p>
      )}
      <div className="panel-head">
        <div className="toolbar">
          <input placeholder="İşlem veya nesne ara…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select value={action} onChange={(e) => setAction(e.target.value)} aria-label="İşlem filtresi">
            <option value="all">Tüm işlemler</option>
            {actions.map((a) => <option key={a} value={a}>{auditActionLabels[a] ?? a}</option>)}
          </select>
          <select value={actor} onChange={(e) => setActor(e.target.value)} aria-label="Kullanıcı filtresi">
            <option value="all">Tüm kullanıcılar</option>
            {actors.map((a) => <option key={a} value={String(a)}>{actorName(a)}</option>)}
          </select>
          {/* Toplu silme: kullanıcı "DENETİM KAYDI ... toplu silinebilsin" dedi. */}
          {canManage && rows.length > 0 && (
            <button className="danger-button" disabled={busy} onClick={() => void removeAll()}>
              {busy ? 'Siliniyor…' : `Tümünü temizle (${rows.length})`}
            </button>
          )}
        </div>
      </div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>TARİH</th><th>KİŞİ</th><th>İŞLEM</th><th>NESNE</th><th>DETAY</th>{canManage && <th aria-label="İşlem" />}</tr></thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id}>
                <td data-label="Tarih"><small>{new Date(r.timestamp).toLocaleString('tr-TR')}</small></td>
                <td data-label="Kişi">{actorName(r.user_id)}</td>
                <td data-label="İşlem"><span className="status available">{auditActionLabels[r.action] ?? r.action}</span></td>
                <td data-label="Nesne"><small>{r.entity_type}{r.entity_id ? ` #${r.entity_id}` : ''}</small></td>
                <td data-label="Detay"><small className="muted">{r.details ? Object.entries(r.details).map(([k, v]) => `${k}: ${v}`).join(' · ') : '—'}</small></td>
                {/* Satır bazlı silme: denetim kaydı şişmesini önler. */}
                {canManage && (
                  <td data-label="Sil">
                    <button className="danger-button" disabled={busy}
                      onClick={() => void removeOne(r.id)} aria-label="Bu kaydı sil" title="Bu kaydı sil"><Icon name="trash" size={14} /></button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <p className="empty"><span className="empty-illustration" aria-hidden="true"><Icon name="archive" size={18} /></span>Filtreye uyan denetim kaydı yok.</p>}
      </div>
      {dialog}
    </div>
  )
}
function AdminPanel({ request, categories, onExport, me, veriSurumu, onVeriDegisti }: AdminProps) {
  const [tab, setTab] = useState<AdminTab>('approvals')
  const [rows, setRows] = useState<any[]>([])
  const [editing, setEditing] = useState<any | null>(null)
  const [form, setForm] = useState<Record<string, any>>({})
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState('')
  // Liste çok uzunsa (mobilde) form ekrandan aşağı itilmesin: aç/kapa.
  const [listOpen, setListOpen] = useState(true)
  // Liste arama: çok kayıt olduğunda arananı bulmak için (tüm alanlarda arar).
  const [rowFilter, setRowFilter] = useState('')
  // Raf taşıma: kaynak raf + hedef raf seçimi (409 sonrası çıkış yolu).
  const [moveSource, setMoveSource] = useState<any | null>(null)
  const [moveTarget, setMoveTarget] = useState('')
  const { askText, askConfirm, dialog } = useAsk()
  // list: rolleri/gizli taslaklari getiren yol, write: POST/PUT/DELETE'in gittigi yol.
  // (Backend'de POST /announcements/manage diye bir route yok; /manage sadece GET icin var.)
  const cfg = {
    announcements: { list: '/api/v1/announcements/manage', write: '/api/v1/announcements', title: 'Duyurular' },
    achievements: { list: '/api/v1/achievements/manage', write: '/api/v1/achievements', title: 'Başarılar' },
    users: { list: '/api/v1/auth/users', write: '/api/v1/auth/users', title: 'Kullanıcılar' },
    plans: { list: '/api/v1/plans', write: '/api/v1/plans', title: 'Planlar' },
    code: { list: '/api/v1/code-archive/manage', write: '/api/v1/code-archive', title: 'Kod arşivi' },
    // Kulüp sekmeleri: raf/oda, ekip ve görevler de panelden yönetilebiliyor.
    locations: { list: '/api/v1/locations', write: '/api/v1/locations', title: 'Raflar' },
    teams: { list: '/api/v1/teams', write: '/api/v1/teams', title: 'Ekipler' },
    // Görevler ekip başına dağılmış durumda; panel hepsini düz liste çekiyor.
    tasks: { list: '/api/v1/tasks/all', write: '/api/v1/tasks', title: 'Görevler' },
  } as const
  const defaults = () =>
    tab === 'categories' ? { name: '', description: '' } :
    tab === 'locations' ? { name: '', kind: 'shelf', slots: 1 } :
    tab === 'teams' ? { name: '', description: '' } :
    (tab === 'announcements' || tab === 'achievements')
      ? { title: '', summary: '', content: '', image_url: '', date: new Date().toISOString().slice(0, 10), status: 'draft' } :
    tab === 'plans'
      ? { title: '', summary: '', content: '', image_url: '', start_date: '', end_date: '', status: 'planned' } :
    tab === 'code'
      ? { title: '', description: '', repository_url: '', language: '', version: '', image_url: '', published: true } :
    { username: '', email: '', role: 'junior', category: 'student', team_role: '', project_association: '', avatar_url: '', active: true, password: '' }
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- defaults() tab'a göre saf; her render'da yeniden oluşur
  useEffect(() => { setForm(defaults()) }, [tab])
  useEffect(() => {
    if (tab === 'approvals') { void request('/api/v1/auth/users/pending').then(setRows).catch(() => setRows([])); return }
    if (tab === 'audit') { void request('/api/v1/audit-logs?limit=200').then(setRows).catch(() => setRows([])); return }
    const path = tab === 'categories' ? '/api/v1/categories' : cfg[tab].list
    void request(path).then(setRows).catch(() => setRows([]))
    // `veriSurumu` bağımlılığı: başka bir ekranda değişiklik yapıldığında
    // (ör. ürün ekleme) bu liste de eskimiş veriyi göstermesin.
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- sekme/veri sürümü değişince çek
  }, [tab, veriSurumu])
  async function approve(id: number, role?: string) {
    setFeedback('')
    try {
      if (role) await request(`/api/v1/auth/users/${id}`, { method: 'PUT', body: JSON.stringify({ role }) })
      await request(`/api/v1/auth/users/${id}/approve`, { method: 'POST' })
      setFeedback('Başvuru onaylandı')
      setRows(await request('/api/v1/auth/users/pending'))
    } catch (err) {
      setFeedback(`⚠️ ${err instanceof Error ? err.message : 'Başvuru onaylanamadı.'}`)
    }
  }
  async function reject(id: number) {
    if (!(await askConfirm({
      title: 'Başvuru reddedilsin mi?',
      body: 'Kullanıcı bilgilendirilir ve hesap açılmaz.',
      tone: 'danger',
      confirmText: 'Reddet',
    }))) return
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
    tab === 'locations' ? ['name', 'kind', 'slots'] :
    tab === 'teams' ? ['name', 'description'] :
    // Görevler: yalnız düzenleme (yeni görev ekip panosundan atanır).
    tab === 'tasks' ? ['title', 'description', 'status', 'due_date'] :
    (tab === 'announcements' || tab === 'achievements') ? ['title', 'summary', 'content', 'image_url', 'date', 'status'] :
    tab === 'plans' ? ['title', 'summary', 'content', 'image_url', 'start_date', 'end_date', 'status'] :
    tab === 'code' ? ['title', 'description', 'repository_url', 'language', 'version', 'image_url', 'published'] :
    ['username', 'email', 'role', 'category', 'team_role', 'project_association', 'avatar_url', 'active']
  // 'approvals' ve 'audit' yazma akışı yoktur; onlar kendi ekranlarını çizer.
  type WriteableTab = Exclude<AdminTab, 'approvals' | 'audit'>
  const tabPath = (t: AdminTab): string => {
    switch (t) {
      case 'categories': return '/api/v1/categories'
      case 'approvals': return '/api/v1/auth/users/pending'
      case 'audit': return '/api/v1/audit-logs'
      default: return cfg[t].list
    }
  }
  const writePath = (t: WriteableTab) => (t === 'categories' ? '/api/v1/categories' : cfg[t].write)
  /** Görevler ekip başına dağınık; silme/düzenleme yolu ekip içinden geçer. */
  const writePathForRow = (t: AdminTab, row: any) =>
    t === 'tasks' && row?.team_id ? `${API_BASE}/teams/${row.team_id}/tasks` : writePath(t as WriteableTab)
  async function save(event: FormEvent) {
    event.preventDefault()
    if (tab === 'approvals' || tab === 'audit') return
    setSaving(true)
    setFeedback('')
    try {
      // Bos birakilan alanlar gonderilmez: backend "bos birak → degistirme"
      // mantigiyla calisir (bos sifre/gorsel 422 hatasi uretmez).
      const payload: Record<string, any> = { ...form }
      if (payload.password === '' || payload.password == null) delete payload.password
      if (typeof payload.image_url === 'string' && payload.image_url.trim() === '') delete payload.image_url
      // Kod arşivinde depo alani opsiyonel; bos gonderilince 422 doner.
      if (typeof payload.repository_url === 'string' && payload.repository_url.trim() === '') {
        delete payload.repository_url
        payload.repository_url = null
      }
      if (tab === 'code' && !editing) payload.repository_url ??= null
      for (const key of ['start_date', 'end_date', 'team_role', 'project_association', 'category']) {
        if (payload[key] === '') delete payload[key]
      }
      if (tab === 'users' && !editing) {
        // Panelden kullanici olusturma: rol secilebilir, hesap aninda aktif olur.
        payload.password = payload.password || 'Degistir123!'
        payload.category = payload.category || 'student'
        await request('/api/v1/auth/users', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
      } else {
        // Görevler ekip başına dağınık: yol satırdaki team_id'den kurulur.
        const base = tab === 'tasks' && editing?.team_id
          ? `${API_BASE}/teams/${editing.team_id}/tasks`
          : writePath(tab)
        const path = editing ? `${base}/${editing.id}` : base
        // Takvim/raf alanları boş string gönderilirse 422 üretir.
        if (typeof payload.due_date === 'string' && payload.due_date === '') delete payload.due_date
        if (typeof payload.description === 'string' && payload.description === '') delete payload.description
        await request(path, {
          method: editing ? 'PUT' : 'POST',
          body: JSON.stringify(payload),
        })
      }
      setFeedback(editing ? 'Kayıt güncellendi' : 'Kayıt eklendi')
      setEditing(null)
      setForm(defaults())
      setRows(await request(tabPath(tab)))
      // Diğer ekranlar da tazelensin (ürün listesi, konum panosu…).
      await onVeriDegisti?.()
    } catch (err) {
      // Hata sessizce yutulurdu; artik ekranda gorunuyor.
      setFeedback(`⚠️ ${err instanceof Error ? err.message : 'Kayıt kaydedilemedi.'}`)
    } finally {
      setSaving(false)
    }
  }
  /** Seçili rafın ürünlerini hedef rafa taşı (raf silme engelini çözer). */
  async function moveShelfItems() {
    if (!moveSource || !moveTarget) return
    setSaving(true)
    try {
      const sonuc = await request(`/api/v1/locations/${moveSource.id}/move-items`, {
        method: 'POST',
        body: JSON.stringify({ target_location_id: Number(moveTarget) }),
      })
      setFeedback(`${sonuc.moved} ürün “${sonuc.to}” rafına taşındı`)
      setMoveSource(null)
      setMoveTarget('')
      setRows(await request('/api/v1/locations'))
    } catch (err) {
      setFeedback(`⚠️ ${err instanceof Error ? err.message : 'Ürünler taşınamadı.'}`)
    } finally {
      setSaving(false)
    }
  }

  async function remove(id: number, row?: any) {
    // Silme kritik: tek kutuda yazılı onay (admin onayı).
    const typed = await askText({
      title: 'Bu kayıt silinsin mi?',
      body: 'Silme işlemi ADMIN ONAYI gerektirir ve geri alınamaz.',
      tone: 'danger',
      label: 'Onay metni',
      requireText: 'SİL',
      placeholder: 'SİL',
      confirmText: 'Kalıcı olarak sil',
    })
    if (typed !== 'SİL') {
      setFeedback('Silme iptal edildi.')
      return
    }
    setSaving(true)
    setFeedback('')
    try {
      await request(`${writePathForRow(tab, row)}/${id}`, { method: 'DELETE' })
      // Mesaj SEKMEYE GÖRE değişir: kullanıcı sekmede gerçekten ne olduğunu
      // görmeli. Özellikle kullanıcı sekmesi: DELETE artık KALICI SİLİM
      // yapıyor (eskiden sadece pasifleştirip "silindi" diyordu).
      setFeedback(
        tab === 'users'
          ? 'Kullanıcı kalıcı olarak silindi'
          : 'Kayıt silindi',
      )
      setRows(await request(tabPath(tab)))
      // Diğer ekranlar da tazelensin (ürün listesi, konum panosu…).
      await onVeriDegisti?.()
    } catch (err) {
      // 409 (ürünlü raf) gibi durumlar: backend'in açıklaması olduğu gibi
      // gösterilir, yoksa kullanıcı "neden silinmedi?" diye sorar.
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
          <p className="muted">Bir başlık seç, formu doldur, kaydet. Her sekmenin ne yaptığı altındaki notta yazıyor.</p>
        </div>
        <div className="role-legend">
          {(Object.keys(roleLabels) as Role[]).map((role) => (
            <span key={role} className={`role-badge ${role}`}>{roleLabels[role]}<em>{roleHints[role]}</em></span>
          ))}
        </div>
      </div>
      {/* Sekmeler gruplandı: Üyeler / İçerik / Kurulum. Hangi başlığın nerede
          olduğunu bulmak için 8 sekmeyi baştan sona okumak gerekmiyor. */}
      <div className="admin-tabs">
        {ADMIN_TAB_GROUPS.map((group) => (
          <div className="admin-tabgroup" key={group.title}>
            <span className="admin-tabgroup-title">{group.title}</span>
            {group.tabs.map((key) => (
              <button
                key={key}
                className={tab === key ? 'selected' : ''}
                onClick={() => { setTab(key); setEditing(null); setRowFilter('') }}
                title={adminTabInfo[key].hint}
              >
                {adminTabInfo[key].label}
              </button>
            ))}
          </div>
        ))}
      </div>
      {/* Seçili başlığın ne yaptığını söyleyen tek satırlık not. */}
      <div className="admin-tab-intro">
        <h2>{adminTabInfo[tab].title}</h2>
        <p className="muted">{adminTabInfo[tab].hint}</p>
      </div>
      {feedback && (
        <p className={`admin-feedback ${feedback.startsWith('⚠️') ? 'danger' : 'success'}`} role="status" aria-live="polite">
          {feedback}
          <button onClick={() => setFeedback('')}>×</button>
        </p>
      )}
      {tab === 'audit' ? (
        <AuditLogView
          rows={rows}
          request={request}
          canManage={me?.role === 'admin'}
          onChanged={() => void request('/api/v1/audit-logs?limit=200').then(setRows).catch(() => setRows([]))}
        />
      ) : tab === 'approvals' ? (
        <div className="admin-list">
          {rows.length === 0 && <p className="empty">Onay bekleyen başvuru yok.</p>}
          {rows.map((row: any) => (
            <article key={row.id} className="approval-card">
              <span className="avatar">{initials(row.full_name || row.username)}</span>
              <div className="approval-info">
                <strong>{row.full_name || row.username}</strong>
                <small>@{row.username} · {row.email} · {row.phone || 'tel yok'}</small>
                <small>{selectOptions.category[(row.category || '').toLowerCase()] ?? row.category}{row.team_role ? ` · ${row.team_role}` : ''}</small>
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
      {tab === 'locations' && (
          <section className="panel move-panel">
            <h2>Ürünleri başka rafa taşı</h2>
            {!moveSource ? (
              <p className="hint">Listeden bir rafın <b>“Ürünleri taşı”</b> düğmesine bas.</p>
            ) : (
              <>
                <p className="muted">
                  <b>{moveSource.name}</b> rafındaki ürünler taşınacak. Ürünler silinmez —
                  yalnızca konumları değişir, stok geçmişi ve zimmetler bozulmaz.
                </p>
                <label>Hedef raf
                  <select value={moveTarget} onChange={(e) => setMoveTarget(e.target.value)}>
                    <option value="">Raf seç…</option>
                    {rows.filter((r: any) => r.id !== moveSource.id).map((r: any) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({locationKindLabels[r.kind] ?? r.kind})
                      </option>
                    ))}
                  </select>
                </label>
                <div className="row-actions">
                  <button className="primary-button" disabled={saving || !moveTarget}
                    onClick={() => void moveShelfItems()}>
                    {saving ? 'Taşınıyor…' : 'Taşı'}
                  </button>
                  <button onClick={() => { setMoveSource(null); setMoveTarget('') }}>Vazgeç</button>
                </div>
              </>
            )}
          </section>
        )}
      <form className="admin-editor" onSubmit={save}>
        <h2>{editing ? 'Kaydı düzenle' : 'Yeni kayıt'}</h2>
        {tab === 'categories' && (
          <p className="hint">Kategoriler yalnızca <b>envanterdeki ürünleri gruplar</b> (örn. Elektronik, Mekanik Eşya). Üyelik formundaki “Üyelik tipi” ile bir ilişkileri yoktur.</p>
        )}
        {(tab === 'announcements' || tab === 'achievements' || tab === 'plans') && (
          <p className="hint">Görsel alanı internetten bağlantı (URL) ister — dosya yüklenmez, depolama alanına yazılmaz. Boş bırakılabilir.</p>
        )}
        {tab === 'users' && editing?.is_owner && (
          <p className="hint">Kurucu hesap: rol ve aktiflik kilitli (kurucu hiçbir yönetici tarafından düşürülemez). Diğer alanları güncelleyebilirsin.</p>
        )}
        {fields.map((f) => {
          // Kurucu hesapta rol/aktiflik değiştirilemez: alanlar kilitlenir.
          const ownerLocked = tab === 'users' && Boolean(editing?.is_owner) && (f === 'role' || f === 'active')
          const options = f === 'role' ? (tab === 'users' ? roleLabels : undefined)
            : f === 'status' ? (tab === 'plans' ? planStatusLabels
              : tab === 'tasks' ? taskStatusOptions : selectOptions.status)
            : f === 'kind' && tab === 'locations' ? locationKindOptions
            // Bölüm alanı yönetim panelinde de yazılı değil seçmeli:
            // eski serbest metinler "(kayıtlı)" etiketiyle listede kalır.
            : f === 'team_role' ? Object.fromEntries(departmentSelectOptions(form.team_role).map((o) => [o.value, o.label]))
            : selectOptions[f]
          const label = fieldLabels[f] ?? f
          // Alan ipucu: formda etiketin altında görünür (yanlış doldurmayı önler).
          const hint = fieldHints[f]
          if (options) {
            return (
              <label key={f}>{label}
                <select disabled={ownerLocked} value={form[f] ?? ''} onChange={(e) => setForm({ ...form, [f]: e.target.value })}>
                  <option value="">Seçiniz…</option>
                  {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                </select>
                {hint && <em className="field-hint">{hint}</em>}
              </label>
            )
          }
          const isCheckbox = f === 'active' || f === 'published'
          const isDate = f === 'date' || f === 'start_date' || f === 'end_date'
          return (
            <label key={f}>{label}
              <input
                type={isDate ? 'date' : (isCheckbox ? 'checkbox' : 'text')}
                checked={isCheckbox ? Boolean(form[f]) : undefined}
                disabled={ownerLocked}
                value={isCheckbox ? '' : (form[f] ?? '')}
                onChange={(e) => setForm({ ...form, [f]: isCheckbox ? e.currentTarget.checked : e.currentTarget.value })}
                placeholder={f === 'image_url' ? 'https://…/gorsel.jpg' : undefined}
              />
              {hint && <em className="field-hint">{hint}</em>}
            </label>
          )
        })}
        {/* Şifre alanı hem YENİ KAYITTA hem DÜZENLEME sırasında görünür.
            Düzenlemede önce gizliydi; backend şifre değiştirmeyi destekliyor
            (admin için) ama arayüzden erişilemiyordu. Boş bırakılırsa
            mevcut şifre korunur. */}
        {tab === 'users' && (
          <label>
            Şifre
            <input
              type="password"
              autoComplete="new-password"
              value={form.password ?? ''}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder={editing
                ? 'Boş bırakılırsa mevcut şifre değişmez'
                : 'Yeni kullanıcı için: Degistir123!'}
            />
            <em className="field-hint">
              {editing
                ? 'Admin olarak bu kullanıcının şifresini değiştirebilirsin. Boş bırakırsan dokunulmaz.'
                : 'Kullanıcıya güvenli bir şekilde iletilmeli; en az 8 karakter.'}
            </em>
          </label>
        )}
        <button className="primary-button" disabled={saving}>
          {saving ? <><span className="spinner" aria-hidden="true" /> Kaydediliyor…</> : (editing ? 'Güncelle' : 'Ekle')}
        </button>
      </form>
      {/* Uzun listeler (özellikle telefonda) formu ekrandan aşağı itmesin:
          liste isteğe göre kapatılıp açılabilir. */}
      <div className="admin-list-toggle">
        <button onClick={() => setListOpen((v) => !v)} aria-expanded={listOpen}>
          {listOpen
            ? `▲ Kayıtları gizle (${tab === 'categories' ? categories.length : rows.length})`
            : `▼ Kayıtları göster (${tab === 'categories' ? categories.length : rows.length})`}
        </button>
      </div>
      {listOpen && (
      <>
      {/* Liste arama: uzun listelerde aranan kaydı filtreler (tüm alanlarda arar). */}
      <input
        className="admin-row-filter"
        type="search"
        value={rowFilter}
        onChange={(e) => setRowFilter(e.target.value)}
        placeholder="Kayıtlarda ara…"
        aria-label="Kayıtlarda ara"
      />
      <div className="admin-list">
        {(tab === 'categories' ? categories : rows).filter((row: any) =>
          !rowFilter.trim()
            || Object.values(row).some((v) => String(v ?? '').toLowerCase().includes(rowFilter.trim().toLowerCase()))
        ).map((row: any) => (
          <article key={row.id}>
            <div>
              <strong>{row.title || row.name || row.username}</strong>
              {/* Raf türü: "Raf A3" yerine ne olduğu belli olsun (oda/dolap/raf). */}
              {tab === 'locations' && (
                <small>{locationKindLabels[row.kind] ?? row.kind} · {row.slots} göz</small>
              )}
              {/* Görev: hangi ekipte, kime atanmış, süresi ne — listede görünsün. */}
              {tab === 'tasks' && (
                <small>{row.team_name} · {row.assignee_id ? `#${row.assignee_id}` : 'atanmadı'} · {row.due_date || 'süresiz'}</small>
              )}
              {tab === 'teams' && <small>{row.description || 'Açıklama yok'}</small>}
              <small>{row.summary || row.email || row.description || row.role || ''}</small>
              {/* Yayın durumu rozeti: taslak/yayında/arşiv satırda hemen görünür. */}
              {row.status && tab !== 'tasks' && <span className={`pub-badge ${row.status}`}>{publicationStatus[row.status] ?? row.status}</span>}
              {/* Görev durumu farklı bir sözlük kullanıyor. */}
              {row.status && tab === 'tasks' && <span className="status available">{taskStatusLabels[row.status] ?? row.status}</span>}
            </div>
            <div className="row-actions">
              {tab === 'users' && <span className={`role-badge ${row.role}`}>{roleName(row.role)}</span>}
              {tab === 'users' && row.is_owner && (
                <span className="owner-badge" title="Kurucu hesap: başka bir yönetici düşüremez">Kurucu</span>
              )}
              {/* Tüm adminler eşit yetkili; tek istisna kurucu hesap: başka bir
                  yönetici onu düzenleyemez. Kendi hesabını düzenleyebilir. */}
              {(tab !== 'users' || !row.is_owner || row.id === me?.id) && (
                <button onClick={() => { setEditing(row); setForm({ ...defaults(), ...row }) }}>Düzenle</button>
              )}
              {!(tab === 'users' && row.is_owner) && (
                <button className="danger-button" onClick={() => void remove(row.id, row)}>Sil</button>
              )}
              {/* Ürünlü raf silinemez (409) — kullanıcı çıkmaz sokakta kalmasın:
                  doğrudan hedef raf seçip ürünleri taşıyabilir, sonra siler. */}
              {tab === 'locations' && (
                <button onClick={() => { setEditing(null); setForm({}); setMoveSource(row) }}>
                  Ürünleri taşı
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      </>
      )}
      </>
      )}
      {/* Onay diyaloğu: native confirm/prompt yerine tema uyumlu kutu */}
      {dialog}
    </section>
  )
}
