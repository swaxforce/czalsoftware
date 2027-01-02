import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { API_BASE } from './api'
import { Reveal, type Request } from './Modules'
import { useAsk } from './Dialogs'
import { Icon } from './ui/Icon'
import ProfileCard from './ui/ProfileCard'
import SwipeRow from './ui/SwipeRow'
import { driveThumbnailUrl } from './imageUrl'
import { DEPARTMENT_ORDER, departmentLabel, departmentSelectOptions, normalizeDepartment } from './departments'
import { GMAIL_BRIDGE_SCRIPT, formatMailProvider, type AuthConfig } from './EmailVerifyBox'
import { NAV_GROUPS, type View } from './Sidebar'
import { STOK_SITESI, stokAdresi } from './site'
import { DahaMenusu } from './panel/DahaMenusu'
import { gunEtiketi, gunFarki, tariheCevir } from './panel/tarih'
import { SayfaHatasi } from './panel/SayfaHatasi'
import { SiteIcerigi } from './panel/SiteIcerigi'
// three.js + drei ~600KB'dır; KULLANICI SAYFASI AÇILANA KADAR İNDİRİLMEZ.
// Bu yüzden vitrin görünümü `React.lazy` ile ayrı parçaya (chunk) konur.
const ModelViewer = lazy(() => import('./ModelViewer'))

type ItemStatus = 'available' | 'in_use' | 'maintenance' | 'retired'
export type Item = { id: number; name: string; serial_number: string | null; image_url?: string | null; status: ItemStatus; quantity: number; min_quantity: number; category_id?: number | null; location_id?: number | null; specs?: string | null }
export type Category = { id: number; name: string; description: string | null }
export type Assignment = { id: number; item_id: number; user_id: number; quantity: number; returned_quantity: number; returned_at: string | null; due_date?: string | null }
/** Herkese acik, hassas veri icermeyen uye dizini girdisi. */
export type DirectoryEntry = { id: number; full_name: string; team_role: string | null; category: string | null; role: Role; avatar_url?: string | null }
export type Publication = { id: number; title: string; summary: string; content: string | null; image_url?: string | null; date: string; status?: 'draft' | 'published' | 'archived' }
// Kulüp cesitlilik modülleri
export type Plan = { id: number; title: string; summary: string; content: string | null; image_url: string | null; start_date: string | null; end_date: string | null; status: 'planned' | 'active' | 'done' }
type Team = { id: number; name: string; description: string | null }
type TeamTask = { id: number; team_id: number; title: string; description: string | null; assignee_id: number | null; created_by: number | null; due_date: string | null; progress: number; status: 'open' | 'in_progress' | 'done' }
type TeamMessage = { id: number; team_id: number; user_id: number | null; content: string; kind: 'message' | 'announcement'; created_at: string }
type AdminTab = 'approvals' | 'site' | 'announcements' | 'achievements' | 'users' | 'categories' | 'plans' | 'code' | 'audit' | 'locations' | 'teams' | 'tasks'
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
  site: {
    icon: '🌐', label: 'Site içeriği', group: 'İçerik',
    title: 'Site içeriği',
    hint: 'Ziyaretçi sitesindeki sponsorlar, ekipler, projeler, haberler ve metinler. Değişiklik, “Siteye kaydet” deyince yayına girer.',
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
 *  Her grupta en fazla 3 sekme: kullanıcı hangi grubun ne olduğunu tek
 *  bakışta anlasın. Kategoriler ve raflar yalnız stok sitesinde yönetilir. */
const ADMIN_TAB_GROUPS: Array<{ title: string; tabs: AdminTab[] }> = STOK_SITESI ? [
  { title: 'Stok düzeni', tabs: ['categories', 'locations'] },
] : [
  { title: 'Üyeler', tabs: ['approvals', 'users'] },
  { title: 'Yayın', tabs: ['site', 'announcements', 'achievements', 'code'] },
  { title: 'Kulüp', tabs: ['teams', 'tasks', 'plans'] },
  { title: 'Kayıt', tabs: ['audit'] },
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
  open: 'Başlanmadı', in_progress: 'Sürüyor', done: 'Tamamlandı',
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
export const statusLabels: Record<ItemStatus, string> = {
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
export const isStaff = (role?: string | null) => role === 'admin' || role === 'senior'
/** Sekme başlığı + tarayıcı sekmesi adı: tek kaynaktan (uzun ternary zinciri yerine). */
export const viewTitles: Record<string, string> = {
  // Başlıklar sol menüdeki adlarla AYNI: eskiden menüde "Görevler" yazıp
  // sayfada "Ekip panosu" görünüyordu; kullanıcı doğru yerde mi emin olamıyordu.
  overview: STOK_SITESI ? 'Stok özeti' : 'Genel bakış',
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
  showroom: '3B vitrin',
  apps: 'Uygulamalar',
  projects: 'Projeler',
  room: 'Robotik Odası',
  arena: 'Kod Arena',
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
  image_url: 'Fotoğraf adresi', avatar_url: 'Profil fotoğrafı (URL)', start_date: 'Başlangıç tarihi', end_date: 'Bitiş tarihi', due_date: 'Son teslim tarihi',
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
  planned: 'Planlandı', active: 'Devam ediyor', done: 'Tamamlandı',
}
/** Raf türü seçenekleri (yönetim paneli "Raflar & odalar" formu). */
const locationKindOptions: Record<string, string> = {
  shelf: 'Raf (A3, B2…)', cabinet: 'Dolap', room: 'Oda', storage: 'Depo',
}
/** Görev durumu seçenekleri (yönetim paneli "Görevler" formu). */
const taskStatusOptions: Record<string, string> = {
  open: 'Başlanmadı', in_progress: 'Sürüyor', done: 'Tamamlandı',
}
function initials(value?: string | null) {
  const parts = (value ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'OX'
  return parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('')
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
export function ClubFeed({ feed, staff }: ClubProps) {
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
                  <small><time dateTime={p.date}>{gunEtiketi(p.date, new Date())}</time></small>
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
export function CodeArchivePage({ request }: { request: (path: string, options?: RequestInit) => Promise<any> }) {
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

export function ShowroomPage({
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
          <SayfaHatasi
            key={model.url}
            yedek={
              <p className="muted showroom-loading" role="alert">
                Bu cihazda 3B görüntü açılamadı. Başka bir tarayıcıda ya da tarayıcının
                donanım hızlandırmasını açarak dene.
              </p>
            }
          >
            <ModelViewer
              url={model.url}
              width="100%"
              height="min(62vh, 520px)"
              autoFrame
              {...SHOWROOM_VIEWER_PROPS}
            />
          </SayfaHatasi>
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
export function TeamDirectory({ members, me }: { members: any[]; me: any | null }) {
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
export function PwaInstallHint() {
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
export function ResumePanel({ me, lastView, onJump }: {
  me: any
  lastView: string | null
  onJump: (v: View) => void
}) {
  const sayfalar = NAV_GROUPS.flatMap((g) => g.items).filter((i) => i.view !== 'resume' && i.view !== 'overview'
    && (!i.staffOnly || isStaff(me?.role)))
  const son = sayfalar.find((i) => i.view === lastView)
  return (
    <div className="resume-page">
      <Reveal motion={true}>
        <section className="club-hero">
          <div>
            <h1>Kaldığın yer</h1>
            <p className="muted">{son ? `Son açtığın sayfa: ${son.label}. ${son.hint}.` : 'Henüz sayfa geçmişi yok. Aşağıdan birini aç.'}</p>
          </div>
          {son && (
            <button className="primary-button" onClick={() => onJump(son.view)}>
              {son.label} sayfasına dön
            </button>
          )}
        </section>
      </Reveal>
      <div className="resume-grid">
        <Reveal motion={true}>
          <div className="panel">
            <div className="panel-head"><div><h2>Sık kullanılanlar</h2></div></div>
            <div className="row-actions">
              {sayfalar.filter((i) => !i.listeden && i.view !== lastView).slice(0, 6).map((i) => (
                <button key={i.view} onClick={() => onJump(i.view)} title={i.hint}>{i.label}</button>
              ))}
            </div>
          </div>
        </Reveal>
        <Reveal motion={true}>
          <div className="panel">
            <div className="panel-head">
              <div><h2>Sende duran parçalar</h2><p className="muted">Ödünç aldıkların ve iade günleri stok sitesinde.</p></div>
            </div>
            <div className="row-actions">
              <a className="btn" href={stokAdresi('loans')} target="_blank" rel="noopener noreferrer">Stok takipte aç</a>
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
export function MembersPage({ directory, me, request, veriSurumu }: { directory: DirectoryEntry[]; me: any | null; request: Request; veriSurumu?: number }) {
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
/** Biten görevler (%100) panoda durmaz; ilk açılışta da, yenilemede de aynı kural. */
const acikGorevler = (list: unknown): TeamTask[] =>
  (Array.isArray(list) ? list as TeamTask[] : []).filter((t) => Number(t.progress) < 100)
/**
 * Ekip panosu: ekibe görev verme (son teslim + süre), ilerleme paylaşma,
 * ekip duyurusu ve konuşma akışı. İlerleme güncellendiğinde akışa otomatik
 * mesaj düşer.
 */
export function TeamBoard({ staff, me, users, request, setNotice, setError, veriSurumu }: TeamBoardProps) {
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
  const [taskForm, setTaskForm] = useState({ title: '', description: '', due_date: '', assignee_id: '' })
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
        setTasks(acikGorevler(tk))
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
    setTasks(acikGorevler(tk))
    setMessages(Array.isArray(ms) ? ms : [])
  }
  const daysLeft = (due?: string | null): number | null => {
    if (!due) return null
    // Takvim günü farkı: teslim günü gün boyu "son gün" görünür.
    return gunFarki(tariheCevir(due), new Date())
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
          assignee_id: taskForm.assignee_id ? Number(taskForm.assignee_id) : null,
        }),
      })
      setNotice('Görev verildi, ekip panosuna düştü.')
      setTaskForm({ title: '', description: '', due_date: '', assignee_id: '' })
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
                  <h2>{/ekib/i.test(selected.name) ? selected.name : `${selected.name} ekibi`}</h2>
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
                <label>Kim yapacak?
                  <select value={taskForm.assignee_id} onChange={(e) => setTaskForm({ ...taskForm, assignee_id: e.target.value })}>
                    <option value="">Henüz belli değil</option>
                    {members.map((m) => <option key={m.id} value={m.user_id}>{m.user_name}</option>)}
                  </select>
                </label>
                <label>Son teslim tarihi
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
                        {t.status === 'done' ? 'Tamamlandı' : t.status === 'in_progress' ? 'Sürüyor' : 'Başlanmadı'}
                      </span>
                    </header>
                    {t.description && <p>{t.description}</p>}
                    <footer className="task-meta">
                      <small>
                        {t.assignee_id == null
                          ? 'Sorumlu yok'
                          : `Sorumlu: ${t.assignee_id === me?.id ? 'Sen' : (members.find((m) => m.user_id === t.assignee_id)?.user_name ?? 'Ekip dışı üye')}`}
                      </small>
                      {t.due_date ? (
                        <small className={`due ${left != null && left < 0 ? 'overdue' : ''}`}>
                          {tariheCevir(t.due_date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}, {left == null ? '' : left < 0 ? `${Math.abs(left)} gün gecikti` : left === 0 ? 'son gün!' : `${left} gün kaldı`}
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
                    {/* Sunucu da aynı kuralı uygular: üye yalnız kendi görevini bitirebilir. */}
                    {(staff || t.assignee_id === me?.id) && (
                      <button
                        className="primary-button small task-done-btn"
                        onClick={() => void patchTask(t, { progress: 100, status: 'done' })}
                      >
                        Tamamlandı
                      </button>
                    )}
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
export function downloadIcs(plans: Plan[]) {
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
export function SettingsPanel({ me, request, setNotice, setError, theme, setTheme, motion, setMotion, autoplay, setAutoplay, authConfig, onRefreshAuthConfig, onUpdated }: SettingsProps) {
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', team_role: '', avatar_url: '' })
  const [pw, setPw] = useState('')
  // Ayarlar'daki "Şifre değiştir" alanında da göster/gizle düğmesi var.
  const [showPw, setShowPw] = useState(false)
  // E-posta gönderim testi (yalnızca admin): "gitti dedi ama gelmedi"
  // durumunun GERÇEK nedenini gösterir (ör. Gmail 535 kimlik doğrulama hatası).
  const [eskiSifre, setEskiSifre] = useState('')
  const [epostaSifresi, setEpostaSifresi] = useState('')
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
  const epostaDegisti = form.email.trim().toLowerCase() !== (me?.email ?? '').toLowerCase()
  async function saveProfile(e: FormEvent) {
    e.preventDefault()
    try {
      const govde = epostaDegisti ? { ...form, current_password: epostaSifresi } : form
      const updated = await request('/api/v1/auth/me', { method: 'PUT', body: JSON.stringify(govde) })
      onUpdated(updated)
      setEpostaSifresi('')
      setNotice('Profilin güncellendi.')
    } catch (err) { setError(err instanceof Error ? err.message : 'Güncellenemedi.') }
  }
  async function changePassword(e: FormEvent) {
    e.preventDefault()
    try {
      const updated = await request('/api/v1/auth/me', { method: 'PUT', body: JSON.stringify({ password: pw, current_password: eskiSifre }) })
      onUpdated(updated)
      setPw('')
      setEskiSifre('')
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
          {epostaDegisti && (
            <label>Mevcut şifren
              <input
                type="password"
                value={epostaSifresi}
                onChange={(e) => setEpostaSifresi(e.target.value)}
                required
                autoComplete="current-password"
              />
              <small className="hint">E-postanı değiştirmek için gerekli.</small>
            </label>
          )}
          <label>Telefon<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
          <label>Bölümün (isteğe bağlı)
            <select value={form.team_role} onChange={(e) => setForm({ ...form, team_role: e.target.value })}>
              <option value="">Seçmek istersen…</option>
              {departmentSelectOptions(form.team_role).map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <small className="hint">Ekip rehberinde bu bölümün altında görünürsün.</small>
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
          <label>Mevcut şifren
            <input
              type="password"
              value={eskiSifre}
              onChange={(e) => setEskiSifre(e.target.value)}
              required
              autoComplete="current-password"
            />
          </label>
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
  onExport: (kind: 'inventory' | 'movements' | 'members' | 'categories') => void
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
  'item.archived': 'Ürün silindi, geçmişi duruyor',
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
  const actorName = (id: number | null, silinen?: number) => (id ? `#${id}` : silinen ? `silinen hesap #${silinen}` : 'sistem')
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
                <td data-label="Kişi">{actorName(r.user_id, r.details?.silinen_hesap)}</td>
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
export function AdminPanel({ request, categories, onExport, me, veriSurumu, onVeriDegisti }: AdminProps) {
  const [tab, setTab] = useState<AdminTab>(ADMIN_TAB_GROUPS[0].tabs[0])
  const [rows, setRows] = useState<any[]>([])
  const [editing, setEditing] = useState<any | null>(null)
  // Kişilerde boş "yeni kayıt" formu kendiliğinden açılmaz: var olan kişiyi
  // orada düzenlediğini sanan yönetici "şifre boş" uyarısına takılıyordu.
  const [yeniKisi, setYeniKisi] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const duzenle = (row: any) => {
    setEditing(row)
    setForm({ ...defaults(), ...row })
    // Form listenin üstünde: ekranın dışında kalmasın.
    window.setTimeout(() => formRef.current?.scrollIntoView({ block: 'start' }), 0)
  }
  const formuKapat = () => { setEditing(null); setYeniKisi(false); setForm(defaults()) }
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
    tasks: { list: '/api/v1/teams/tasks/all', write: '/api/v1/teams', title: 'Görevler' },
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
    if (tab === 'site') return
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
      body: 'Başvuru silinir ve hesap açılmaz. İsterse yeniden başvurabilir.',
      tone: 'danger',
      confirmText: 'Reddet',
    }))) return
    setFeedback('')
    try {
      await request(`/api/v1/auth/users/${id}/reject`, { method: 'POST' })
      setFeedback('Başvuru reddedildi ve silindi.')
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
  // 'approvals', 'audit' ve 'site' bu formu kullanmaz; onlar kendi ekranlarını çizer.
  type WriteableTab = Exclude<AdminTab, 'approvals' | 'audit' | 'site'>
  const tabPath = (t: AdminTab): string => {
    switch (t) {
      case 'categories': return '/api/v1/categories'
      case 'approvals': return '/api/v1/auth/users/pending'
      case 'audit': return '/api/v1/audit-logs'
      case 'site': return '/api/v1/site-content/full'
      default: return cfg[t].list
    }
  }
  const writePath = (t: WriteableTab) => (t === 'categories' ? '/api/v1/categories' : cfg[t].write)
  /** Görevler ekip başına dağınık; silme/düzenleme yolu ekip içinden geçer. */
  const writePathForRow = (t: AdminTab, row: any) =>
    t === 'tasks' && row?.team_id ? `/api/v1/teams/${row.team_id}/tasks` : writePath(t as WriteableTab)
  async function save(event: FormEvent) {
    event.preventDefault()
    if (tab === 'approvals' || tab === 'audit' || tab === 'site') return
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
        payload.category = payload.category || 'student'
        await request('/api/v1/auth/users', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
      } else {
        // Görevler ekip başına dağınık: yol satırdaki team_id'den kurulur.
        const base = tab === 'tasks' && editing?.team_id
          ? `/api/v1/teams/${editing.team_id}/tasks`
          : writePath(tab)
        const path = editing ? `${base}/${editing.id}` : base
        // Takvim/raf alanları boş string gönderilirse 422 üretir.
        if (typeof payload.due_date === 'string' && payload.due_date === '') delete payload.due_date
        if (typeof payload.description === 'string' && payload.description === '') delete payload.description
        await request(path, {
          // Ekip ve görev uçları parçalı günceller (PATCH); PUT 405 döner.
          method: editing ? (tab === 'tasks' || tab === 'teams' ? 'PATCH' : 'PUT') : 'POST',
          body: JSON.stringify(payload),
        })
      }
      setFeedback(editing ? 'Kayıt güncellendi' : 'Kayıt eklendi')
      formuKapat()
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
                onClick={() => { setTab(key); setEditing(null); setYeniKisi(false); setRowFilter('') }}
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
      {tab === 'site' ? (
        <SiteIcerigi request={request} />
      ) : tab === 'audit' ? (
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
        <DahaMenusu
          label="Dışa aktar"
          items={STOK_SITESI ? [
            { label: 'Kategorileri CSV indir', icon: 'download', onClick: () => onExport('categories') },
            { label: 'Stok listesini CSV indir', icon: 'download', onClick: () => onExport('inventory') },
            { label: 'Stok hareketlerini CSV indir', icon: 'download', onClick: () => onExport('movements') },
          ] : [
            { label: 'Üyeleri CSV indir', icon: 'download', onClick: () => onExport('members') },
          ]}
        >
          Dışa aktar
        </DahaMenusu>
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
      {tab === 'users' && !editing && !yeniKisi ? (
        <div className="admin-yeni">
          <button type="button" className="primary-button" onClick={() => setYeniKisi(true)}>Yeni kişi ekle</button>
          <p className="hint">Var olan kişiyi değiştirmek için aşağıda adının yanındaki Düzenle'ye bas.</p>
        </div>
      ) : (
      <form className="admin-editor" ref={formRef} onSubmit={save}>
        <h2>{tab === 'users'
          ? (editing ? `${editing.full_name || editing.username}: bilgilerini düzenle` : 'Yeni kişi')
          : (editing ? 'Kaydı düzenle' : 'Yeni kayıt')}</h2>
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
          const hint = f === 'status' && tab !== 'announcements' && tab !== 'achievements' ? undefined : fieldHints[f]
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
          const isDate = f === 'date' || f === 'due_date' || f === 'start_date' || f === 'end_date'
          return (
            <label key={f}>{label}
              <input
                type={isDate ? 'date' : (isCheckbox ? 'checkbox' : 'text')}
                checked={isCheckbox ? Boolean(form[f]) : undefined}
                disabled={ownerLocked}
                value={isCheckbox ? '' : (form[f] ?? '')}
                required={tab === 'users' && (f === 'username' || f === 'email')}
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
                ? 'Değiştirmeyeceksen boş bırak'
                : 'En az 8 karakter'}
              // Eskiden boş bırakılınca herkesçe bilinen tek bir şifre
              // atanıyordu; o hesaplara isteyen girebilirdi.
              required={!editing}
              minLength={8}
            />
            <em className="field-hint">
              {editing
                ? 'Boş bırakırsan şifresi aynı kalır.'
                : 'Her üyeye ayrı bir geçici şifre yaz ve kendisine ilet; Hesabım sayfasından değiştirsin.'}
            </em>
          </label>
        )}
        <button className="primary-button" disabled={saving}>
          {saving ? <><span className="spinner" aria-hidden="true" /> Kaydediliyor…</> : (editing ? 'Güncelle' : 'Ekle')}
        </button>
        {(editing || yeniKisi) && (
          <button type="button" className="outline-button" disabled={saving} onClick={formuKapat}>Vazgeç</button>
        )}
      </form>
      )}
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
                  yönetici onu düzenleyemez ve silemez. Kendi hesabını düzenleyebilir.
                  Ürünlü raf silinemez (409): önce "Ürünleri taşı" ile boşaltılır. */}
              {tab === 'users' && (!row.is_owner || row.id === me?.id) && (
                <button type="button" className="btn" onClick={() => duzenle(row)}>Düzenle</button>
              )}
              <DahaMenusu
                label="Kayıt işlemleri"
                items={[
                  {
                    label: 'Düzenle', icon: 'edit',
                    hidden: tab === 'users',
                    onClick: () => duzenle(row),
                  },
                  {
                    label: 'Ürünleri taşı', icon: 'transfer', hidden: tab !== 'locations',
                    onClick: () => { setEditing(null); setForm({}); setMoveSource(row) },
                  },
                  {
                    label: 'Sil', icon: 'trash', danger: true,
                    hidden: tab === 'users' && Boolean(row.is_owner),
                    onClick: () => void remove(row.id, row),
                  },
                ]}
              />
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
