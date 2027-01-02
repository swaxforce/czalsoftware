import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
// Sıra önemli: genel.css taban kuralları verir, bileşen stilleri ve aşağıdaki
// dört dosya onun üstüne biner; kabuk.css en sonda kalmalı.
import './panel/genel.css'
import { API } from './api'
import { ANA_SITE_URL, SITE_ADI, STOK_SITESI, STOK_SITE_URL, stokGorunumuMu, stokAdresi } from './site'
import { ChatWidget, LoansPanel, MaintenancePanel, roleName, useOverviewStats, type Request } from './Modules'
import { ClubSpaces } from './ClubSpaces'
import { AddItemPanel } from './AddItem'
import { NotesPanel } from './NotesPanel'
import { NotificationCenter } from './Notifications'
import { ContentSkeleton, ShortcutHelp, ToastStack, useAsk, useForm } from './Dialogs'
import { useHotkeys, useLastView } from './hooks'
import { NAV_GROUPS, Sidebar, grupBul, type View } from './Sidebar'
import { Icon } from './ui/Icon'
import { ModalShell } from './ui/ModalShell'
import MobileTabs, { type MobileTabItem } from './MobileTabs'
import AwayScreen from './ui/AwayScreen'
import { departmentSelectOptions } from './departments'
import { awayUntilFromMinutes, readAwayUntil, writeAwayUntil } from './away'
import { EmailVerifyBox, extractRetryAfterSeconds, type AuthConfig } from './EmailVerifyBox'
import { CommandPalette } from './CommandPalette'
import {
  AdminPanel, ClubFeed, CodeArchivePage, MembersPage, PwaInstallHint, ResumePanel, SettingsPanel,
  ShowroomPage, TeamBoard, TeamDirectory, downloadIcs, isStaff, statusLabels, viewTitles,
  type Assignment, type Category, type DirectoryEntry, type Item, type Plan, type Publication,
} from './Pages'
import { OkutulanUrun, QrEtiket, QrOkuyucu } from './panel/QrStok'
import { adrestekiUrun } from './qrKod'
import { duzTiklama, gecisHedefi, gecisiKur, gecisleGit, istenenStokSayfasi, stokGecisAdresi, yeniSekmedeAc } from './gecis'
import { kuzgunIste, kuzgunIstendi, kuzgunVazgec } from './kuzgunIstegi'
import { PilDugmesi } from './vitrin/PilDugmesi'
import { kayitliTema, temaKaydet, tersTema, type Tema } from './tema'
import { Vitrin } from './vitrin/Vitrin'
import { ekranGecisi } from './vitrin/gecis'
import { BolumSekmeleri } from './panel/BolumSekmeleri'
import { Envanter, rafBilgisi, type StokSekmesi, type StokSirasi } from './panel/Envanter'
import { GenelBakis } from './panel/GenelBakis'
import { KodArena } from './panel/KodArena'
import { Projeler } from './panel/Projeler'
import { SifreIste } from './panel/SifreYenile'
import { YeniSifre } from './panel/YeniSifre'
import { metinYayinda, useSiteIcerigi } from './vitrin/siteIcerigi'
import { RobotikOdasi } from './panel/RobotikOdasi'
import { SayfaHatasi } from './panel/SayfaHatasi'
import { Simulator } from './panel/Simulator'
import { StokOzeti } from './panel/StokOzeti'
import { Uygulamalar } from './panel/Uygulamalar'
import { girisGecisi } from './panel/girisGecisi'
import { uygulamaAcildi, type Uygulama } from './panel/uygulamaListesi'
import './panel/ekranlar.css'
import './App.css'
import './design-system.css'
import './panel/kabuk.css'

const SIM_ADRESI = '#panel/apps/simulator'

/** Giriş ekranının yanındaki kısa tanıtım. */
const GIRIS_TANITIMI: Array<[string, string]> = STOK_SITESI
  ? [
      ['Parça bul', 'Hangi parça nerede, kaç tane var.'],
      ['Ödünç al', 'Parçayı iste, onaylanınca üzerine yazılsın.'],
      ['Arıza yaz', 'Bozulanı bildir, tamirini takip et.'],
    ]
  : [
      ['Görevler ve takvim', 'Kim ne yapıyor, sırada ne var.'],
      ['Duyurular ve defter', 'Kulüpten haberler, notlar ve yapılacaklar.'],
      ['Kod Arena ve Robotik Odası', 'Kulübün kendi araçları tek yerde.'],
    ]

/** Adresteki (#panel/board gibi) sayfa; tanınmıyorsa genel bakış. */
function adrestenGorunum(): View {
  if (!STOK_SITESI && window.location.hash === SIM_ADRESI) return 'apps'
  const ad = window.location.hash.match(/^#panel\/(\w+)$/)?.[1]
  return NAV_GROUPS.flatMap((g) => g.items).find((i) => i.view === ad)?.view ?? (ad === 'plans' && !STOK_SITESI ? 'plans' : 'overview')
}

/** Depo sayfaları stok sitesine taşındı: ana sitedeki eski adresler oraya gider. */
function tasinanSayfayaGit(): boolean {
  const ad = window.location.hash.match(/^#panel\/(\w+)$/)?.[1]
  if (STOK_SITESI || !ad || !stokGorunumuMu(ad)) return false
  void gecisleGit(stokAdresi(ad))
  return true
}

/** `girisAcik`: ziyaretçi vitrinde "Üye girişi"ne bastıysa giriş ekranıyla açılır. */
export default function App({ girisAcik = false }: { girisAcik?: boolean }) {
  const [token, setToken] = useState(localStorage.getItem('access_token'))
  // Stok sitesinde vitrin yoktur: oturum yoksa doğrudan giriş ekranı açılır.
  const [showLogin, setShowLogin] = useState(STOK_SITESI || girisAcik)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [capsLockOn, setCapsLockOn] = useState(false)
  const [authBusy, setAuthBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [view, setView] = useState<View>(() => (localStorage.getItem('access_token') ? adrestenGorunum() : 'overview'))
  // QR etiketi okutulunca açılan ürün. `sira` her okutmada artar: aynı ürün
  // ikinci kez okutulunca pencere yeni bir onayla baştan açılır.
  const [okutulan, setOkutulan] = useState<{ id: number; sira: number } | null>(() => {
    const id = STOK_SITESI ? adrestekiUrun(window.location.hash) : null
    return id ? { id, sira: 0 } : null
  })
  const urunAc = (id: number) => setOkutulan((o) => ({ id, sira: (o?.sira ?? 0) + 1 }))
  const [okuyucuAcik, setOkuyucuAcik] = useState(false)
  // Seçim yoksa panel KOYU (kulüp teması), ziyaretçi sitesi açık başlar (bkz. src/tema.ts).
  const [secilenTema, setSecilenTema] = useState(kayitliTema)
  const theme: Tema = secilenTema ?? 'dark'
  const vitrinTemasi: Tema = secilenTema ?? 'light'
  const setTheme = (tema: Tema) => {
    setSecilenTema(tema)
    temaKaydet(tema)
  }
  // "Masadan kalktım" (uzaklaşma) ekranı: süre tarayıcıda saklanır (bkz. src/away.ts).
  const [awayUntil, setAwayUntil] = useState<number | null>(() => readAwayUntil())
  const [awayOpen, setAwayOpen] = useState(false)
  const [me, setMe] = useState<any | null>(null)
  // Cikis yapmadan siteye donmek icin: token varken vitrin gosterilir.
  const [showPublic, setShowPublic] = useState(false)
  // Ayarlar tercihleri (localStorage'da saklanir).
  const [motion, setMotion] = useState<'on' | 'off'>(() => (localStorage.getItem('motion') as 'on' | 'off') || 'on')
  const [autoplay, setAutoplay] = useState<'on' | 'off'>(() => (localStorage.getItem('autoplay') as 'on' | 'off') || 'on')
  useEffect(() => {
    document.documentElement.dataset.theme = theme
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
  const [etiketler, setEtiketler] = useState<Item[] | null>(null)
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
  /** Simülatör tam ekran açık mı? Kendi adresi vardır (#panel/apps/simulator). */
  // Eski ortak şifreyle girildi: yeni şifre belirlenene kadar panel açılmaz.
  const [sifreYenile, setSifreYenile] = useState(false)
  const siteIcerigi = useSiteIcerigi()
  const kvkkYayinda = metinYayinda(siteIcerigi)
  const [simOpen, setSimOpen] = useState(() => !STOK_SITESI && window.location.hash === SIM_ADRESI)
  /** Uygulamalar listesinden ya da aramadan bir kulüp uygulaması açar. */
  function openApp(app: Uygulama) {
    if (app.ac.tur === 'hazirlaniyor') return
    if (app.ac.tur === 'indir') {
      kuzgunIndirmeyiBaslat()
      return
    }
    if (app.ac.tur === 'web') { sekmedeAc(app.ac.adres); return }
    uygulamaAcildi(app.id)
    if (app.ac.tur === 'sayfa') { go(app.ac.view); return }
    if (view !== 'apps') go('apps')
    window.history.pushState(null, '', SIM_ADRESI)
    setSimOpen(true)
  }
  /** Sayfa değiştirir; tarayıcının geri tuşu çalışsın diye adrese de yazar. */
  function go(next: View) {
    if (next !== view) window.history.pushState(null, '', `#panel/${next}`)
    setView(next)
    setSimOpen(false)
    setNavOpen(false)
    setProfileOpen(false)
  }
  useEffect(() => {
    const onPop = () => {
      if (tasinanSayfayaGit()) return
      const okunan = STOK_SITESI ? adrestekiUrun(window.location.hash) : null
      if (okunan) { urunAc(okunan); return }
      setView(adrestenGorunum())
      setSimOpen(!STOK_SITESI && window.location.hash === SIM_ADRESI)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  // Ürün açılınca adres temizlenir: sayfa yenilenince aynı onay yeniden çıkmaz.
  useEffect(() => {
    if (!token || !okutulan || !adrestekiUrun(window.location.hash)) return
    window.history.replaceState(null, '', '#panel/inventory')
    setView('inventory')
  }, [token, okutulan])
  // Her menü grubunda en son açılan sayfa: gruba dönünce kaldığın yer açılır.
  const [lastByGroup, setLastByGroup] = useState<Record<string, View>>({})
  useEffect(() => {
    const title = grupBul(view).title
    setLastByGroup((prev) => (prev[title] === view ? prev : { ...prev, [title]: view }))
  }, [view])
  // Profil menüsü: Esc ile ya da dışarı tıklayınca kapanır.
  const [profileOpen, setProfileOpen] = useState(false)
  useEffect(() => {
    if (!profileOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setProfileOpen(false) }
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.('.cz-profile')) setProfileOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [profileOpen])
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
  const [sifreIsteAcik, setSifreIsteAcik] = useState(false)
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
  // Klavye kısayolları: "/" aramaya (stok sitesinde stok aramasına), "Ctrl/Cmd+K" komut paleti, "R" yenile, "?" yardım, "Esc" kapat.
  useHotkeys({
    focusSearch: () => {
      if (!STOK_SITESI) { setCmdOpen(true); return }
      go('inventory')
      window.setTimeout(() => searchRef.current?.focus(), 60)
    },
    toggleMenu: () => setCmdOpen((v) => !v),
    refresh: () => refreshNow(),
    help: () => setHelpOpen(true),
    close: () => {
      setCmdOpen(false)
      setNavOpen(false)
      setHelpOpen(false)
      setSelectedItem(null)
      setEditItem(null)
      setEtiketler(null)
      setOkuyucuAcik(false)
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
      body: STOK_SITESI
        ? 'Yalnız stok sitesinden çıkarsın. Kulüp sitesindeki oturumun açık kalır.'
        : 'Yalnız bu siteden çıkarsın. Stok takip ya da Kuzgun açıksa oradan da ayrıca çık.',
      confirmText: 'Çıkış yap',
    })
    if (!ok) return
    // Süresi dolan oturumda okutulan ürün kalır, girişten sonra açılır; bilerek çıkınca kalmaz.
    setOkutulan(null)
    logout()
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
      // Vitrinin alt sayfaları (#/projeler gibi) başlığı kendileri yazar.
      if (!showLogin && /^#\/\w/.test(window.location.hash)) return
      document.title = !token && showLogin
        ? `${authMode === 'register' ? 'Kayıt ol' : 'Giriş yap'} · ${SITE_ADI}`
        : 'CZAL Software | Yazılım ve Robotik Kulübü'
      return
    }
    document.title = `${viewTitles[view] ?? 'Panel'} · ${STOK_SITESI ? SITE_ADI : 'CZAL Kulüp'}`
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
    // Saklanan anahtar okunur, `token` state'i DEĞİL: oturum yenilendikten
    // sonra tekrarlanan istek aynı closure'da çalışır ve state'in eski
    // değerini görürdü. Yenileme başarılı olsa bile ikinci istek 401 alıyor,
    // kullanıcı 30 dakikada bir sistemden atılıyordu.
    Authorization: `Bearer ${localStorage.getItem('access_token') ?? token ?? ''}`,
    ...(json ? { 'Content-Type': 'application/json' } : {}),
  })
  const refreshing = useRef<Promise<boolean> | null>(null)
  /**
   * Access token suresi dolduysa refresh token ile sessizce yeniler.
   * Backend refresh ucu pasif hesabi reddettigi icin yeni token gelmezse
   * false doner ve kullanici cikis yapar.
   * Aynı anda 401 alan istekler tek yenilemeyi paylaşır.
   */
  function refreshSession(): Promise<boolean> {
    refreshing.current ??= renewToken().finally(() => { refreshing.current = null })
    return refreshing.current
  }
  async function renewToken(): Promise<boolean> {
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
  async function sendRequest(path: string, options: RequestInit = {}, allowRefresh = true): Promise<any> {
    let response: Response
    try {
      response = await fetch(`${API}${path}`, {
        ...options,
        headers: { ...headers(typeof options.body === 'string'), ...(options.headers ?? {}) },
      })
    } catch {
      // Render ÜCRETSİZ plan konteyneri ~15 dk hareketsizlik sonrası UYUTUR.
      // İlk istek bağlantı reddiyle (fetch reject) karşılaşır ve kullanıcı
      // "Sunucuya ulaşılamadı" hatasıyla kalır — oysa sunucu 30-60 sn
      // içinde kendiliğinden uyanır. Çözüm: uyanana kadar otomatik bekle ve
      // TEKRAR DENE. Kullanıcı "hata" görmek yerine kısa bir bekleme yaşar.
      const uyandi = await waitForServer()
      if (uyandi) return sendRequest(path, options, allowRefresh)
      throw new Error('Sunucuya ulaşılamadı. Backend uyanıyor olabilir; biraz sonra tekrar deneyin. İnternet bağlantınızı ve API adresini kontrol edin.')
    }
    if (response.status === 401) {
      // 401 = access token gecersiz/suresi dolmus olabilir; bir kez yenile.
      if (allowRefresh && (await refreshSession())) {
        return sendRequest(path, options, false)
      }
      localStorage.removeItem('refresh_token')
      logout()
      throw new Error('Oturum süresi doldu. Lütfen tekrar giriş yap.')
    }
    if (response.status === 403 && response.headers.get('X-Auth-Reason') === 'password_change_required') {
      setSifreYenile(true)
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
  // `request` kimliği SABİT kalmalı: bildirim merkezi ve özet istatistikleri onu
  // effect bağımlılığı olarak kullanıyor. Her render'da yeni bir fonksiyon
  // verilince "istek → yanıt → render → istek" döngüsü kuruluyor ve panel
  // açık kaldıkça API'ye ardı ardına istek gidiyordu.
  const sendRef = useRef(sendRequest)
  sendRef.current = sendRequest
  const request = useCallback<Request>((path, options) => sendRef.current(path, options), [])
  const sekmedeAc = (adres: string) => {
    void yeniSekmedeAc(adres).then((acildi) => {
      if (!acildi) setError('Tarayıcın yeni sekmeyi engelledi. Bu siteye izin verip yeniden dene.')
    })
  }
  // Ana siteye girmiş üye stok sitesine ve Kuzgun'a tekrar giriş yapmadan geçer:
  // o sitelere giden bütün bağlantılar tek yerden yakalanır (bkz. src/gecis.ts).
  useEffect(() => {
    if (STOK_SITESI || !token) return
    gecisiKur((hedef) => request(`/api/v1/gecis/${hedef}`, { method: 'POST' }))
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]')
      if (!a || e.defaultPrevented || !duzTiklama(e) || !gecisHedefi(a.href)) return
      e.preventDefault()
      sekmedeAc(a.href)
    }
    document.addEventListener('click', onClick)
    return () => {
      gecisiKur(null)
      document.removeEventListener('click', onClick)
    }
  }, [token, request])
  useEffect(() => { tasinanSayfayaGit() }, [])
  // Stok sitesi "ana sitedeki oturumla gir" dedi: girişliyse hemen, değilse girişten sonra döner.
  useEffect(() => {
    const sayfa = STOK_SITESI ? null : istenenStokSayfasi(window.location.hash)
    if (sayfa === null || !token || !me || me.must_change_password) return
    window.history.replaceState(null, '', window.location.pathname)
    void gecisleGit(`${STOK_SITE_URL}/${sayfa && `#${sayfa}`}`)
  }, [token, me])
  /** Kurulum dosyasının adresini alıp indirmeyi başlatır; sayfa yerinde kalır. */
  async function kuzgunIndir() {
    const { adres } = await request('/api/v1/kuzgun/indirme')
    window.location.assign(adres)
    setNotice('Kuzgun iniyor. İnince dosyaya çift tıkla.')
  }
  const kuzgunIndirmeyiBaslat = () => {
    kuzgunIndir().catch((e) => setError(e instanceof Error ? e.message : 'İndirme başlatılamadı.'))
  }
  // Üye, sitede "Giriş yap, indir"e basıp geldi: indirmeye kaldığı yerden devam.
  // Kuzgun tarayıcıda da açılıyorsa indirme başlamaz; iki seçenek listede durur.
  useEffect(() => {
    if (STOK_SITESI || !token || !me || me.must_change_password || !kuzgunIstendi()) return
    go('apps')
    if (!siteIcerigi.kuzgun.web) kuzgunIndirmeyiBaslat()
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- yalnız oturum açılınca bir kez
  }, [token, me])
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
      // TEK DALGA: rolden bağımsız istekler paralel gider; yalnızca
      // `/auth/users` ROL KOŞULLU olduğu için `me` yanıtını bekler.
      // Her site yalnız kendi verisini çeker: ana site stok uçlarına,
      // stok sitesi duyuru/plan uçlarına hiç gitmez.
      const bos = () => []
      const loadUsers = (m: any) => (isStaff(m?.role) ? request('/api/v1/auth/users').catch(bos) : [])
      if (STOK_SITESI) {
        const [m, i, c, a, low, loc] = await Promise.all([
          request('/api/v1/auth/me'),
          request('/api/v1/items'),
          request('/api/v1/categories'),
          request('/api/v1/assignments'),
          request('/api/v1/items/low-stock').catch(bos),
          request('/api/v1/locations').catch(bos),
        ])
        setMe(m)
        setItems(i)
        setCategories(c)
        setAssignments(a)
        setLowStock(low as Item[])
        setLocations(loc as any[])
        setUsers(await loadUsers(m))
      } else {
        const [m, ann, ach, pln, dir] = await Promise.all([
          request('/api/v1/auth/me'),
          request('/api/v1/announcements').catch(bos),
          request('/api/v1/achievements').catch(bos),
          request('/api/v1/plans').catch(bos),
          // Uye dizini herkese acik (hassas veri icermeyen minimal liste).
          request('/api/v1/auth/directory').catch(bos),
        ])
        setMe(m)
        setFeed([...(ann as Publication[]), ...(ach as Publication[])]
          .sort((x, y) => String(y.date).localeCompare(String(x.date))))
        setPlans(pln as Plan[])
        setDirectory(dir as DirectoryEntry[])
        setUsers(await loadUsers(m))
      }
      setLastSync(Date.now())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Veriler yüklenemedi.')
    }
  }, [token, request])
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
    // Yeni oturumda iskelet gösterilir; anahtar sessizce yenilendiyse
    // gösterilmez (yoksa yazılmakta olan form yarım kalırdı).
    if (!me) setBooted(false)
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
    setEtiketler(null)
    setOkuyucuAcik(false)
    setMe(null)
    setSifreYenile(false)
    setView('overview')
    setSimOpen(false)
    if (window.location.hash.startsWith('#panel/')) {
      window.history.replaceState(null, '', window.location.pathname)
    }
    setShowLogin(STOK_SITESI)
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
    // Geçiş animasyonu basılan düğmeden başlar; `await` sonrasında
    // `currentTarget` boşaldığı için düğme şimdi alınır.
    const button = (event.currentTarget as HTMLFormElement).querySelector<HTMLElement>('button[type="submit"]')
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
      girisGecisi({
        origin: button?.getBoundingClientRect() ?? null,
        motion: motion === 'on',
        onCovered: () => {
          setToken(body.access_token)
          setShowLogin(false)
          setLoginLockSeconds(0)
          clearAuthForms()
        },
      })
    } catch (e) {
      if (e instanceof TypeError) {
        setError('Sunucuya ulaşılamadı. Yeni uyanıyor olabilir, 30-60 saniye bekleyip tekrar dene.')
      } else {
        setError(friendlyAuthError(e, 'Giriş yapılamadı.'))
      }
    } finally {
      setAuthBusy(false)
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
      body: 'Ürün stok listesinden kalkar ve geri getirilemez. Stok hareketi ya da ödünç kaydı varsa geçmişte durur.',
      tone: 'danger',
      label: 'Onay metni',
      requireText: 'SİL',
      placeholder: 'SİL',
      confirmText: 'Ürünü sil',
    })
    if (typed !== 'SİL') {
      setNotice('Silme iptal edildi.')
      return
    }
    try {
      await request(`/api/v1/items/${item.id}`, { method: 'DELETE' })
      setNotice('Ürün silindi.')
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
  const [sortBy, setSortBy] = useState<StokSirasi>('name')
  const [inventoryTab, setInventoryTab] = useState<StokSekmesi>('items')
  const visibleItems = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR')
    const catName = (id?: number | null) =>
      categories.find((c) => c.id === id)?.name.toLocaleLowerCase('tr-TR') ?? ''
    // Raf kodu ürünün kendi kaydında da durabilir; ikisine birden bakılır.
    const shelf = (i: Item) => {
      const raf = rafBilgisi(i, locations)
      return (raf.code ?? raf.name).toLocaleLowerCase('tr-TR')
    }
    const list = items.filter((i) => {
      const matchQuery = !q
        || i.name.toLocaleLowerCase('tr-TR').includes(q)
        || (i.serial_number ?? '').toLocaleLowerCase('tr-TR').includes(q)
        || catName(i.category_id).includes(q)
        || shelf(i).includes(q)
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
  const overviewStats = useOverviewStats(request, STOK_SITESI && Boolean(token) && staff, lastSync ?? 0)
  /**
   * Mobil alt gezinme çubuğu (5 yuva: 4 sık sayfa + Menü çekmecesi).
   *
   * Telefonda en sık açılan 4 bölüm sabit alt çubukta kalır; diğer sayfalar
   * ve hesap işlemleri "Menü" çekmecesinden açılır.
   */
  const mobileTabs = useMemo<MobileTabItem[]>(() => (STOK_SITESI ? [
    { id: 'overview', label: 'Özet', iconName: 'dashboard' },
    { id: 'inventory', label: 'Stok', iconName: 'package', badge: lowStockItems.length },
    { id: 'loans', label: 'Ödünç', iconName: 'transfer' },
    { id: 'maintenance', label: 'Bakım', iconName: 'wrench' },
    { id: '__menu__', label: 'Menü', iconName: 'menu' },
  ] : [
    { id: 'overview', label: 'Genel', iconName: 'dashboard' },
    { id: 'club', label: 'Kulüp', iconName: 'team' },
    { id: 'notes', label: 'Defter', iconName: 'note' },
    { id: 'apps', label: 'Uygulama', iconName: 'robot' },
    { id: '__menu__', label: 'Menü', iconName: 'menu' },
  ]), [lowStockItems.length])
  const activeTab = navOpen
    ? '__menu__'
    : mobileTabs.find((t) => t.id !== '__menu__' && grupBul(t.id).title === grupBul(view).title)?.id ?? '__menu__'
  /** Alt çubuk: grupta kaldığın sayfayı açar (listeden açılan alt sayfalar hariç). */
  function openTab(id: string) {
    if (id === '__menu__') { setNavOpen(true); return }
    const grup = grupBul(id)
    const last = lastByGroup[grup.title]
    go(last && grup.items.some((i) => i.view === last && !i.listeden) ? last : id as View)
  }
  const lastView = useLastView(view, NAV_GROUPS.flatMap((g) => g.items.map((i) => i.view)))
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
  const toggleTheme = () => setTheme(theme === 'light' ? 'dark' : 'light')
  const openChat = () => setChatSignal((n) => n + 1)
  const firstName = (me?.full_name || me?.username || 'ekip').split(' ')[0]
  const newNote = () => {
    go('notes')
    window.setTimeout(() => {
      const button = document.getElementById('defter-new-page-btn')
      button?.focus()
      button?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 80)
  }
  // Siteyi gör: cikis yapmadan herkese acik vitrine donus.
  if (!STOK_SITESI && token && showPublic) {
    return (
    <Vitrin
      loggedIn
      autoplay={autoplay === 'on'}
      onEnter={() => setShowPublic(false)}
      onLogin={() => setShowPublic(false)}
      onKuzgun={kuzgunIndir}
      theme={vitrinTemasi}
      onToggleTheme={() => setTheme(tersTema(vitrinTemasi))}
    />
    )
  }
  if (!STOK_SITESI && !token && !showLogin) {
    return (
    <Vitrin
      autoplay={autoplay === 'on'}
      onLogin={() => { kuzgunVazgec(); setShowLogin(true) }}
      onKuzgun={() => { kuzgunIste(); setShowLogin(true) }}
      theme={vitrinTemasi}
      onToggleTheme={() => setTheme(tersTema(vitrinTemasi))}
    />
    )
  }
  if (token && (sifreYenile || me?.must_change_password)) {
    return (
      <YeniSifre
        ad={me?.full_name || me?.username}
        request={request}
        onCikis={logout}
        onTamam={(yeni) => {
          setMe(yeni)
          setSifreYenile(false)
          setError('')
          void veriDegisti()
        }}
      />
    )
  }
  if (token) {
    return (
    <main className="app-shell">
      {simOpen && (
        <Simulator
          geri="Uygulamalar"
          onClose={() => {
            window.history.replaceState(null, '', '#panel/apps')
            setSimOpen(false)
          }}
        />
      )}
      {navOpen && <div className="nav-backdrop" onClick={() => setNavOpen(false)} aria-hidden="true" />}
      <Sidebar
        view={view}
        go={go}
        me={me}
        lowStockCount={lowStockItems.length}
        navOpen={navOpen}
        onClose={() => setNavOpen(false)}
        onLogout={() => void confirmLogout()}
        onOpenChat={STOK_SITESI ? undefined : openChat}
        onKuzgun={STOK_SITESI ? undefined : kuzgunIndirmeyiBaslat}
        chatUnread={chatUnread}
        lastByGroup={lastByGroup}
      />
      <AwayScreen
        open={awayOpen || !!awayUntil}
        until={awayUntil}
        name={me?.full_name || me?.username}
        onStart={(e) => {
          const t = awayUntilFromMinutes(e)
          setAwayUntil(t)
          writeAwayUntil(t)
          setAwayOpen(true)
        }}
        onReturn={() => {
          setAwayUntil(null)
          writeAwayUntil(null)
          setAwayOpen(false)
        }}
        onClose={() => setAwayOpen(false)}
      />
      <section className="content">
        <header className="topbar cz-top">
          <button
            className="menu-toggle"
            onClick={() => setNavOpen(true)}
            aria-label="Menüyü aç"
            aria-expanded={navOpen}
          >
            <Icon name="menu" size={18} />
          </button>
          <div className="topbar-title">
            <h2>{viewTitles[view] ?? 'Genel bakış'}</h2>
          </div>
          <div className="topbar-actions">
            {STOK_SITESI && (
              <button type="button" className="qs-ac" onClick={() => setOkuyucuAcik(true)}>
                <Icon name="qr" size={20} />
                <span>QR okut</span>
              </button>
            )}
            <PilDugmesi tema={theme} onToggle={() => setTheme(tersTema(theme))} />
            <button
              type="button"
              className="more-btn"
              aria-label="Hızlı arama (Ctrl+K)"
              title="Hızlı arama (Ctrl+K)"
              onClick={() => setCmdOpen(true)}
            >
              <Icon name="search" size={16} />
            </button>
            <NotificationCenter
              request={request}
              items={items}
              assignments={assignments}
              staff={staff}
              meId={me?.id}
              go={go}
              version={lastSync ?? 0}
            />
            <div className="cz-profile">
              <button
                className={`cz-avatar${awayUntil ? ' is-away' : ''}`}
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                aria-label="Profil menüsü"
                onClick={() => setProfileOpen((e) => !e)}
              >
                {(me?.full_name || me?.username || 'Ü').trim().charAt(0).toLocaleUpperCase('tr')}
              </button>
              {profileOpen && (
                <div className="cz-menu" role="menu" aria-label="Profil menüsü">
                  <div className="cz-menu__head">
                    <strong>{me?.full_name || me?.username}</strong>
                    <span className={`role-badge ${me?.role ?? 'junior'}`}>{roleName(me?.role)}</span>
                  </div>
                  {STOK_SITESI ? (
                    <a role="menuitem" href={`${ANA_SITE_URL}/#panel/settings`} target="_blank" rel="noopener noreferrer">
                      <Icon name="user" size={16} />
                      Hesabım
                    </a>
                  ) : (
                    <button role="menuitem" onClick={() => go('settings')}>
                      <Icon name="user" size={16} />
                      Hesabım
                    </button>
                  )}
                  <div className="cz-menu__pil">
                    {theme === 'light' ? 'Açık tema' : 'Koyu tema'}
                    <PilDugmesi tema={theme} onToggle={() => setTheme(tersTema(theme))} />
                  </div>
                  <button
                    role="menuitem"
                    onClick={() => {
                      setAwayOpen(true)
                      setProfileOpen(false)
                    }}
                  >
                    <Icon name="away" size={16} />
                    Masadan kalktım
                  </button>
                  <button
                    role="menuitem"
                    onClick={() => {
                      refreshNow()
                      setProfileOpen(false)
                    }}
                    disabled={syncing}
                  >
                    <Icon name="refresh" size={16} />
                    {syncing ? 'Yenileniyor…' : 'Verileri yenile'}
                  </button>
                  <button
                    role="menuitem"
                    onClick={() => {
                      setHelpOpen(true)
                      setProfileOpen(false)
                    }}
                  >
                    <Icon name="keyboard" size={16} />
                    Klavye kısayolları
                  </button>
                  {STOK_SITESI ? (
                    <a role="menuitem" href={ANA_SITE_URL} target="_blank" rel="noopener noreferrer">
                      <Icon name="globe" size={16} />
                      Kulüp sitesi
                    </a>
                  ) : (
                    <button
                      role="menuitem"
                      onClick={() => {
                        setShowPublic(true)
                        setProfileOpen(false)
                      }}
                    >
                      <Icon name="globe" size={16} />
                      Siteyi gör
                    </button>
                  )}
                  <button
                    role="menuitem"
                    className="cz-menu__danger"
                    onClick={() => {
                      setProfileOpen(false)
                      confirmLogout()
                    }}
                  >
                    <Icon name="logout" size={16} />
                    Çıkış yap
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <BolumSekmeleri view={view} go={go} staff={staff} />
        <MobileTabs items={mobileTabs} active={activeTab} onChange={openTab} />
        <ToastStack
          notice={notice}
          error={error}
          onDismissNotice={() => setNotice('')}
          onDismissError={() => setError('')}
        />
        {apiDown ? (
          <div className="api-down" role="alert">
            <span className="api-down__icon">
              <Icon name="alert" size={20} />
            </span>
            <div>
              <h3>API sunucusuna ulaşılamadı</h3>
              <pre>{apiDown}</pre>
              <button className="primary-button small" onClick={() => window.location.reload()}>
                Sayfayı yenile
              </button>
            </div>
          </div>
        ) : booted ? (
          <SayfaHatasi key={view}>
            {STOK_SITESI ? (
            view === 'inventory' ? (
                <Envanter
                  staff={staff}
                  items={items}
                  visible={visibleItems}
                  categories={categories}
                  locations={locations}
                  loans={activeAssignments}
                  low={lowStockItems}
                  view={inventoryTab}
                  setView={setInventoryTab}
                  search={search}
                  setSearch={setSearch}
                  searchRef={searchRef}
                  category={categoryFilter}
                  setCategory={setCategoryFilter}
                  sort={sortBy}
                  setSort={(e) => setSortBy(e)}
                  statusLabels={statusLabels}
                  userName={userName}
                  itemName={(e) => itemById.get(e)?.name ?? `Ürün #${e}`}
                  headMenu={[
                    {
                      label: 'Kategori ekle',
                      icon: 'tag',
                      onClick: () => void addCategory(),
                    },
                    {
                      label: 'QR etiketleri',
                      icon: 'qr',
                      hidden: visibleItems.length === 0,
                      onClick: () => setEtiketler(visibleItems),
                    },
                    {
                      label: 'Stok CSV',
                      icon: 'download',
                      onClick: () => downloadCsv('inventory'),
                    },
                    {
                      label: 'Hareketler CSV',
                      icon: 'download',
                      onClick: () => downloadCsv('movements'),
                    },
                  ]}
                  rowMenu={(e) => {
                    const t = itemById.get(e)
                    return t
                      ? [
                          {
                            label: 'Stok gir',
                            icon: 'add',
                            onClick: () => void restock(t),
                          },
                          {
                            label: 'Stoktan çıkar',
                            icon: 'minus',
                            onClick: () => void consume(t),
                          },
                          {
                            label: 'Düzenle',
                            icon: 'edit',
                            onClick: () => openEdit(t),
                          },
                          {
                            label: 'QR etiket',
                            icon: 'qr',
                            onClick: () => setEtiketler([t]),
                          },
                          {
                            label: 'Sil',
                            icon: 'trash',
                            danger: true,
                            hidden: me?.role !== 'admin',
                            onClick: () => void deleteItem(t),
                          },
                        ]
                      : []
                  }}
                  onAssign={(e) => {
                    setSelectedItem(itemById.get(e) ?? null)
                    setShowAssignModal(true)
                  }}
                  onRestock={(e) => {
                    const t = itemById.get(e)
                    if (t) {
                      restock(t)
                    }
                  }}
                  onReturn={(e) => {
                    const t = activeAssignments.find((t) => t.id === e)
                    if (t) {
                      returnAssignment(t)
                    }
                  }}
                  onAsk={() => go('loans')}
                  onAdd={() => openAddItem()}
                  addPanel={
                    staff && addOpen ? (
                      <AddItemPanel
                        request={request}
                        categories={categories}
                        locations={locations}
                        open
                        onToggle={setAddOpen}
                        onCreated={veriDegisti}
                        setNotice={setNotice}
                        setError={setError}
                      />
                    ) : null
                  }
                />
              ) : view === 'loans' ? (
                <LoansPanel
                  request={request}
                  staff={staff}
                  me={me}
                  motion={motion === 'on'}
                  askForm={askForm}
                  askConfirm={askConfirm}
                  setNotice={setNotice}
                  setError={setError}
                />
              ) : view === 'maintenance' ? (
                <MaintenancePanel
                  request={request}
                  items={items}
                  staff={staff}
                  motion={motion === 'on'}
                  askForm={askForm}
                  setNotice={setNotice}
                  setError={setError}
                />
              ) : view === 'map' ? (
                <ClubSpaces
                  request={request}
                  items={items}
                  staff={staff}
                  motion={motion === 'on'}
                  askForm={askForm}
                  onAddItem={openAddItem}
                  setNotice={setNotice}
                  setError={setError}
                  veriSurumu={veriSurumu}
                />
              ) : view === 'admin' ? (
                <AdminPanel
                  request={request}
                  categories={categories}
                  onExport={downloadCsv}
                  me={me}
                  veriSurumu={veriSurumu}
                  onVeriDegisti={veriDegisti}
                />
              ) : (
                <StokOzeti
                  name={firstName}
                  staff={staff}
                  low={lowStockItems}
                  mine={myActive}
                  itemName={(id) => itemById.get(id)?.name ?? `Ürün #${id}`}
                  data={overviewStats}
                  go={go}
                  onRestock={(id) => {
                    const item = lowStockItems.find((i) => i.id === id)
                    if (item) void restock(item)
                  }}
                />
              )
            ) : view === 'settings' ? (
              <SettingsPanel
                me={me}
                request={request}
                setNotice={setNotice}
                setError={setError}
                theme={theme}
                setTheme={setTheme}
                motion={motion}
                setMotion={setMotion}
                autoplay={autoplay}
                setAutoplay={setAutoplay}
                authConfig={authConfig}
                onRefreshAuthConfig={() => void loadAuthConfig()}
                onUpdated={setMe}
              />
            ) : view === 'admin' ? (
              <AdminPanel
                request={request}
                categories={categories}
                onExport={downloadCsv}
                me={me}
                veriSurumu={veriSurumu}
                onVeriDegisti={veriDegisti}
              />
            ) : view === 'club' ? (
              <ClubFeed feed={feed} staff={staff} />
            ) : view === 'code' ? (
              <CodeArchivePage request={request} />
            ) : view === 'showroom' ? (
              <ShowroomPage request={request} me={me} />
            ) : view === 'projects' ? (
              <Projeler go={go} request={request} />
            ) : view === 'apps' ? (
              <Uygulamalar key={simOpen ? 'acik' : 'liste'} onOpen={openApp} onIndir={kuzgunIndirmeyiBaslat} />
            ) : view === 'room' ? (
              <RobotikOdasi />
            ) : view === 'arena' ? (
              <KodArena request={request} />
            ) : view === 'team' ? (
              <TeamDirectory members={activeMembers} me={me} />
            ) : view === 'resume' ? (
              <ResumePanel me={me} lastView={lastView} onJump={go} />
            ) : view === 'members' ? (
              <MembersPage directory={directory} me={me} request={request} veriSurumu={veriSurumu} />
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
              <TeamBoard
                staff={staff}
                me={me}
                users={users}
                request={request}
                setNotice={setNotice}
                setError={setError}
                veriSurumu={veriSurumu}
              />
            ) : (
              <GenelBakis
                name={firstName}
                plans={plans}
                news={feed}
                go={go}
                onOpenApp={openApp}
              />
            )}
          </SayfaHatasi>
        ) : (
          <ContentSkeleton slowHint={slowBoot} />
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
        onNavigate={(e) => go(e)}
        onOpenApp={STOK_SITESI ? undefined : openApp}
        onSelectInventoryItem={(e) => {
          setInventoryTab('items')
          setSearch(e)
          setCategoryFilter('all')
          go('inventory')
          window.setTimeout(() => searchRef.current?.focus(), 60)
        }}
        onToggleTheme={toggleTheme}
        onOpenChat={STOK_SITESI ? undefined : openChat}
        onOpenHelp={() => setHelpOpen(true)}
        onNewNote={STOK_SITESI ? undefined : newNote}
      />
      {dialog}
      {formDialog}
      {STOK_SITESI && showAssignModal && selectedItem && (
        <ModalShell title="Zimmet oluştur" onClose={() => setShowAssignModal(false)}>
          <p className="hint modal-sub">
            <strong>{selectedItem.name}</strong>
            {' · stokta '}
            {selectedItem.quantity}
            {' adet'}
          </p>
          <form onSubmit={createAssignment}>
            <label>
              Üye
              <select value={assignUserId} onChange={(e) => setAssignUserId(e.target.value)} required>
                <option value="">Seçiniz…</option>
                {users
                  .filter((e) => e.active !== false && e.id !== me?.id)
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.full_name || e.username}
                      {' ('}
                      {roleName(e.role)})
                    </option>
                  ))}
              </select>
            </label>
            {users.length === 0 && (
              <p className="hint">Üye listesi boş görünüyor — önce yönetim panelinden kullanıcı ekleyin.</p>
            )}
            <label>
              Miktar
              <input
                type="number"
                min="1"
                max={selectedItem.quantity}
                value={assignQty}
                onChange={(e) => setAssignQty(e.target.value)}
                required
              />
            </label>
            <label>
              Son iade tarihi (opsiyonel)
              <input
                type="date"
                value={assignDueDate}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setAssignDueDate(e.target.value)}
              />
            </label>
            <p className="hint">Son iade tarihi verirsen gecikme olduğunda panelde kırmızı uyarı çıkar.</p>
            <button className="primary-button">Kaydet</button>
          </form>
        </ModalShell>
      )}
      {STOK_SITESI && etiketler && <QrEtiket items={etiketler} onClose={() => setEtiketler(null)} />}
      {STOK_SITESI && okuyucuAcik && (
        <QrOkuyucu
          items={items}
          onUrun={(id) => {
            setOkuyucuAcik(false)
            urunAc(id)
          }}
          onClose={() => setOkuyucuAcik(false)}
        />
      )}
      {STOK_SITESI && okutulan && booted && (
        <OkutulanUrun
          key={`${okutulan.id}-${okutulan.sira}`}
          id={okutulan.id}
          staff={staff}
          request={request}
          userName={userName}
          onDegisti={() => void veriDegisti()}
          onBaska={() => {
            setOkutulan(null)
            setOkuyucuAcik(true)
          }}
          onOdunc={() => {
            setOkutulan(null)
            go('loans')
          }}
          onClose={() => setOkutulan(null)}
        />
      )}
      {STOK_SITESI && editItem && (
        <ModalShell title="Ürünü düzenle" onClose={() => setEditItem(null)}>
          <form onSubmit={saveItem}>
            <label>
              Ürün adı
              <input
                value={editForm.name}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    name: e.target.value,
                  })
                }
                required
              />
            </label>
            <label>
              Minimum stok
              <input
                type="number"
                min="0"
                value={editForm.min_quantity}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    min_quantity: Number(e.target.value),
                  })
                }
                required
              />
            </label>
            <label>
              Durum
              <select
                value={editForm.status}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    status: e.target.value,
                  })
                }
              >
                {Object.entries(statusLabels).map(([e, t]) => (
                  <option key={e} value={e}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Görsel bağlantısı (URL)
              <input
                value={editForm.image_url}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    image_url: e.target.value,
                  })
                }
                placeholder="https://…/urun-gorseli.jpg"
              />
            </label>
            <label>
              Teknik özellikler (JSON)
              <input
                value={editForm.specs}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    specs: e.target.value,
                  })
                }
                placeholder={'{"cpu":"i5-12400","ram":"16GB","gpu":"RTX 3060"}'}
              />
            </label>
            {editForm.specs.trim().startsWith('{') &&
              (() => {
                try {
                  const e = JSON.parse(editForm.specs)
                  return (
                    <p className="hint specs-preview">
                      {Object.entries(e).map(([e, t]) => (
                        <span key={e}>
                          <b>{e.toUpperCase()}</b> {String(t)}
                        </span>
                      ))}
                    </p>
                  )
                } catch {
                  return <p className="hint warning">JSON geçerli değil; kaydederken boş olur.</p>
                }
              })()}
            <p className="hint">
              Bilgisayar/kamera gibi ürünler için CPU, RAM, GPU, disk gibi bilgileri JSON olarak yaz.
            </p>
            <p className="hint">
              Görsel internetten link olarak eklenir — dosya yüklenmez, depolama alanına yazılmaz. Boş bırakılırsa
              kaldırılır.
            </p>
            <p className="hint">
              {'Stok sayısı bu formda '}
              <b>güncellenmez</b>
              {
                ': miktar yalnızca “Stok gir” / “Çıkış” hareketleriyle değişir ve her değişim kayda geçer. Şu anki miktar: '
              }
              <b>{editItem.quantity}</b>
              {' adet.'}
            </p>
            <button className="primary-button">Kaydet</button>
          </form>
        </ModalShell>
      )}
      {!STOK_SITESI && (
        <ChatWidget
          request={request}
          me={me}
          staff={staff}
          askConfirm={askConfirm}
          openSignal={chatSignal}
          onUnread={setChatUnread}
        />
      )}
      <PwaInstallHint />
    </main>
    )
  }
  return (
    <main className={`gr${vitrinTemasi === 'dark' ? ' gr--koyu' : ''}`}>
      <section className="gr-main">
        <header className="gr-top">
          <span className="gr-brand">
            <img src="assets/cs-logo.png" alt="" width={40} height={40} />
            {SITE_ADI}
          </span>
          <PilDugmesi tema={vitrinTemasi} onToggle={() => setTheme(tersTema(vitrinTemasi))} />
          {STOK_SITESI ? (
            <a className="gr-back" href={ANA_SITE_URL}>Kulüp sitesi</a>
          ) : (
            <button
              type="button"
              className="gr-back"
              onClick={() =>
                ekranGecisi({
                  opening: false,
                  target: '.vt-login',
                  update: () => {
                    setShowLogin(false)
                    clearAuthForms()
                  },
                })
              }
            >
              Siteye dön
            </button>
          )}
        </header>
        <div className="gr-sheet">
          {sifreIsteAcik ? (
            <SifreIste
              baslangic={username}
              onGeri={() => {
                setSifreIsteAcik(false)
                setError('')
                setNotice('')
              }}
            />
          ) : emailVerifyOpen ? (
            <EmailVerifyBox
              apiBase={API}
              identifier={emailVerifyIdentifier}
              emailHint={emailVerifyHint}
              initialNotice={emailVerifyNotice}
              initialCooldownSec={emailVerifyCooldown}
              onVerified={(e) => {
                setEmailVerifyOpen(false)
                setAuthMode('login')
                setLoginUnverifiedId('')
                setError('')
                setUsername(emailVerifyIdentifier)
                setNotice(
                  e.active === false
                    ? 'E-posta adresin doğrulandı! Admin onayından sonra giriş yapabilirsin.'
                    : (e.message ?? 'E-posta adresin doğrulandı! Şimdi giriş yapabilirsin.'),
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
              <h1>{authMode === 'login' ? 'Üye girişi' : 'Üyelik başvurusu'}</h1>
              <p className="gr-lead">
                {authMode === 'login'
                  ? STOK_SITESI
                    ? 'Kulüp sitesine girdiysen şifre yazman gerekmez.'
                    : 'Görevler, duyurular, defter ve kulüp takvimi içeride.'
                  : 'Formu doldur. Bir yönetici onaylayınca aynı bilgilerle giriş yaparsın.'}
              </p>
              {STOK_SITESI && (
                <a className="gr-gecis" href={stokGecisAdresi(ANA_SITE_URL, okutulan?.id)}>Kulüp sitesindeki oturumla gir</a>
              )}
              {/* Kayıt yalnız ana siteden: stok sitesi aynı hesapla açılır. */}
              {!STOK_SITESI && (
                <div className="gr-switch" role="group" aria-label="Giriş ya da kayıt">
                  <button
                    type="button"
                    aria-pressed={authMode === 'login'}
                    onClick={() => {
                      setAuthMode('login')
                      clearAuthForms()
                    }}
                  >
                    Giriş yap
                  </button>
                  <button
                    type="button"
                    aria-pressed={authMode === 'register'}
                    onClick={() => {
                      setAuthMode('register')
                      clearAuthForms()
                    }}
                  >
                    Kayıt ol
                  </button>
                </div>
              )}
              <form key={authMode} onSubmit={authMode === 'login' ? login : register}>
                {authMode === 'register' && (
                  <>
                    <label>
                      Ad Soyad
                      <input
                        value={regFullName}
                        onChange={(e) => setRegFullName(e.target.value)}
                        required
                        autoComplete="name"
                        placeholder="İsim yazınız"
                      />
                    </label>
                    <label>
                      E-posta
                      <input
                        type="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        required
                        autoComplete="email"
                        placeholder="ad@ornek.com"
                      />
                    </label>
                    <label>
                      Telefon
                      <input
                        type="tel"
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        required
                        autoComplete="tel"
                        placeholder="05__ ___ __ __"
                      />
                    </label>
                    <label>
                      Üyelik tipi
                      <select value={regCategory} onChange={(e) => setRegCategory(e.target.value as typeof regCategory)}>
                        <option value="student">Öğrenci</option>
                        <option value="alumni">Mezun</option>
                        <option value="teacher">Öğretmen</option>
                        <option value="other">Diğer</option>
                      </select>
                    </label>
                    <label>
                      Bölümün (isteğe bağlı)
                      <select value={regTeamRole} onChange={(e) => setRegTeamRole(e.target.value)}>
                        <option value="">Seçmek istersen…</option>
                        {departmentSelectOptions(regTeamRole).map((e) => (
                          <option key={e.value} value={e.value}>
                            {e.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                <label>
                  Kullanıcı adı
                  <input
                    value={authMode === 'login' ? username : regUsername}
                    onChange={(e) =>
                      authMode === 'login' ? setUsername(e.target.value) : setRegUsername(e.target.value)
                    }
                    required
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                  />
                </label>
                {authMode === 'login' ? (
                  <>
                    <label className="pw-label" htmlFor="login-password">
                      Şifre
                    </label>
                    <span className="password-wrap">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        onKeyUp={(e) => capsLockCheck(e, setCapsLockOn)}
                        required
                        autoComplete="current-password"
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowPassword((e) => !e)}
                        aria-controls="login-password"
                        aria-pressed={showPassword}
                        aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                        title={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                      >
                        <Icon name={showPassword ? 'viewOff' : 'view'} />
                      </button>
                    </span>
                    {capsLockOn && <p className="hint warning">Caps Lock açık, şifreni kontrol et.</p>}
                  </>
                ) : (
                  <>
                    <label className="pw-label" htmlFor="reg-password">
                      Şifre (en az 8 karakter)
                    </label>
                    <span className="password-wrap">
                      <input
                        id="reg-password"
                        type={showRegPassword ? 'text' : 'password'}
                        value={regPassword}
                        onChange={(e) => {
                          const t = e.target.value
                          setRegPassword(t)
                          setPwStrength(t ? localPasswordStrength(t) : null)
                        }}
                        onKeyUp={(e) => capsLockCheck(e, setRegCapsLockOn)}
                        required
                        minLength={8}
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowRegPassword((e) => !e)}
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
                          {[0, 1, 2, 3].map((e) => (
                            <span key={e} className={e < pwStrength.score ? 'on' : ''} />
                          ))}
                        </div>
                        <p className="pw-label">
                          {'Şifre gücü: '}
                          <strong>{pwStrength.label}</strong>
                        </p>
                        {pwStrength.feedback.length > 0 && pwStrength.score < 3 && (
                          <ul className="pw-tips">
                            {pwStrength.feedback.slice(0, 2).map((e) => (
                              <li key={e}>{e}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                    {regCapsLockOn && <p className="hint warning">Caps Lock açık, şifreni kontrol et.</p>}
                  </>
                )}
                {authMode === 'login' && loginLockSeconds > 0 && (
                  <p className="gr-note gr-note--bad" role="alert">
                    {'Çok fazla hatalı deneme oldu. '}
                    {loginLockSeconds}
                    {' saniye sonra yeniden dene.'}
                  </p>
                )}
                {error && (
                  <p className="gr-note gr-note--bad" role="alert">
                    {error}
                  </p>
                )}
                {authMode === 'login' && loginUnverifiedId && (
                  <button
                    type="button"
                    className="gr-alt"
                    onClick={() => {
                      setEmailVerifyIdentifier(loginUnverifiedId)
                      setEmailVerifyHint(loginUnverifiedId.includes('@') ? loginUnverifiedId : '')
                      setEmailVerifyNotice('Gelen kutundaki 6 haneli kodu gir ya da yeni kod iste.')
                      setEmailVerifyCooldown(0)
                      setError('')
                      setEmailVerifyOpen(true)
                    }}
                  >
                    E-postanı doğrula
                  </button>
                )}
                {notice && (
                  <p className="gr-note" role="status">
                    {notice}
                  </p>
                )}
                {authMode === 'register' && kvkkYayinda && (
                  <p className="gr-note">
                    Bilgilerinin nasıl kullanıldığını{' '}
                    <a href="#/gizlilik" target="_blank" rel="noopener">aydınlatma metninde</a> okuyabilirsin.
                  </p>
                )}
                <button type="submit" className="gr-go" disabled={authBusy || (authMode === 'login' && loginLockSeconds > 0)}>
                  {authBusy ? (
                    <>
                      <span className="spinner" aria-hidden="true" />
                      {' Lütfen bekleyin…'}
                    </>
                  ) : authMode === 'login' ? (
                    STOK_SITESI ? 'Stoğu aç' : 'Panele gir'
                  ) : (
                    'Başvuruyu gönder'
                  )}
                </button>
                {authMode === 'login' && (
                  <button type="button" className="gr-unut" onClick={() => setSifreIsteAcik(true)}>
                    Şifremi unuttum
                  </button>
                )}
              </form>
            </>
          )}
        </div>
      </section>
      <aside className="gr-side">
        {STOK_SITESI ? (
          <img
            src="vitrin/robot.webp"
            width={1080}
            height={670}
            alt="Kulübün yarışma robotu: sarı ön tampon, mesafe sensörleri ve kablolar"
          />
        ) : (
          <img
            src="vitrin/ekip.webp"
            width={2000}
            height={1112}
            alt="Kulüp ekibi 18. Uluslararası MEB Robot Yarışması’nda, Antalya, Mayıs 2026"
          />
        )}
        <h2>{STOK_SITESI ? 'Burada ne yapılır?' : 'Panelde neler var?'}</h2>
        <dl>
          {GIRIS_TANITIMI.map(([baslik, metin]) => (
            <div key={baslik}>
              <dt>{baslik}</dt>
              <dd>{metin}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </main>
  )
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
