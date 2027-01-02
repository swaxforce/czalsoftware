import { useState } from 'react'
import { driveThumbnailUrl } from './imageUrl'
import { ANA_SITE_URL, KOD_ARENA_URL, STOK_SITESI, stokAdresi } from './site'
import { useKuzgun } from './panel/uygulamaListesi'
import { Icon, type IconName } from './ui/Icon'

/** Uygulamadaki tüm görünümler (App.tsx'teki `view` state'i ile aynı). */
export type View =
  | 'overview' | 'resume' | 'inventory' | 'plans' | 'notes' | 'board'
  | 'loans' | 'map' | 'club' | 'team' | 'members' | 'maintenance'
  | 'code' | 'admin' | 'settings' | 'showroom'
  | 'apps' | 'projects' | 'room' | 'arena'

export type NavItem = {
  view: View
  icon: IconName
  label: string
  /** "Ne işe yarar?" — tek satır, sade dille. */
  hint: string
  /** Yalnızca senior/admin görür. */
  staffOnly?: boolean
  /** Sekme şeridinde değil, Uygulamalar listesinden açılır. */
  listeden?: boolean
}

export type NavGroup = { title: string; blurb: string; icon: IconName; items: NavItem[] }

/**
 * Menünün TEK kaynağı. Sol menüde yalnız gruplar görünür; grubun sayfaları
 * sayfanın üstündeki sekme şeridinden (panel/BolumSekmeleri) açılır.
 */
export const ANA_MENU: NavGroup[] = [
  {
    title: 'Genel',
    blurb: 'Bugünün özeti ve kaldığın yer',
    icon: 'dashboard',
    items: [
      { view: 'overview', icon: 'dashboard', label: 'Genel bakış', hint: 'Bugünün durumu: yaklaşan etkinlikler ve haberler' },
      { view: 'resume', icon: 'clock', label: 'Devam et', hint: 'Yarım kalan işin ve son açtığın sayfa' },
    ],
  },
  {
    title: 'Kulüp',
    blurb: 'Duyurular, görevler ve kişiler',
    icon: 'team',
    items: [
      { view: 'club', icon: 'megaphone', label: 'Duyurular', hint: 'Kulüp akışı: duyurular, başarılar ve taslaklar' },
      { view: 'board', icon: 'tasks', label: 'Görevler', hint: 'Ekip görevleri: sorumlu, durum, ilerleme' },
      { view: 'members', icon: 'members', label: 'Üyeler', hint: 'Aktif üyeler, görevleri ve iletişim kartları' },
      { view: 'team', icon: 'team', label: 'Ekipler', hint: 'Kim hangi ekipte, kiminle iletişim kurulur' },
    ],
  },
  {
    title: 'Uygulamalar',
    blurb: 'Kulübün uygulamaları ve projeleri',
    icon: 'robot',
    items: [
      { view: 'apps', icon: 'dashboard', label: 'Uygulamalar', hint: 'Simülatör, Kod Arena, Kuzgun ve diğer uygulamalar' },
      { view: 'projects', icon: 'robot', label: 'Projeler', hint: 'Kulübün yazılım, robotik ve yapay zekâ projeleri' },
      { view: 'room', icon: 'computer', label: 'Robotik Odası', hint: 'Işık, kapı ve 14 bilgisayarın durumu; kapı uygulaması demosu', listeden: true },
      { view: 'arena', icon: 'keyboard', label: 'Kod Arena', hint: 'Kulüp sıralaması, ısınma soruları ve arena duyuruları', listeden: true },
      { view: 'code', icon: 'code', label: 'Kod arşivi', hint: 'Kulüp depoları ve projeleri; kopyalayıp geliştirebilirsin', listeden: true },
      { view: 'showroom', icon: 'cube', label: '3B vitrin', hint: 'Araba modelini döndür, yakınlaştır ve ekran görüntüsü al', listeden: true },
    ],
  },
  {
    title: 'Defter',
    blurb: 'Notlar, yapılacaklar ve takvim',
    icon: 'note',
    items: [
      { view: 'notes', icon: 'note', label: 'CZAL Defter', hint: 'Notion tarzı sayfalar, yapılacaklar ve kulüp takvimi' },
    ],
  },
  {
    title: 'Hesap',
    blurb: 'Profilin ve kulüp yönetimi',
    icon: 'settings',
    items: [
      { view: 'settings', icon: 'user', label: 'Hesabım', hint: 'Profil, şifre, tema ve bildirim tercihi' },
      { view: 'admin', icon: 'settings', label: 'Yönetim', hint: 'Başvuru onayı, içerik, kullanıcı ve ayarlar', staffOnly: true },
    ],
  },
]

/** Stok sitesi: az sayfa olduğu için her sayfa menüde doğrudan durur. */
export const STOK_MENU: NavGroup[] = [
  {
    title: 'Özet',
    blurb: 'Azalan stok, bekleyen talep ve sende olanlar',
    icon: 'dashboard',
    items: [{ view: 'overview', icon: 'dashboard', label: 'Özet', hint: 'Azalan stok, bekleyen talep ve sende olanlar' }],
  },
  {
    title: 'Stok',
    blurb: 'Parça bul, ekle ve zimmetle',
    icon: 'package',
    items: [{ view: 'inventory', icon: 'package', label: 'Stok', hint: 'Ürün ekle; adet, durum ve raf kodunu düzenle' }],
  },
  {
    title: 'Ödünç',
    blurb: 'Ödünç al, onayla, iade et',
    icon: 'transfer',
    items: [{ view: 'loans', icon: 'transfer', label: 'Ödünç', hint: 'Ödünç al, onayla, iade et; hepsi kayıt altında' }],
  },
  {
    title: 'Bakım',
    blurb: 'Bozulanı bildir, tamiri takip et',
    icon: 'wrench',
    items: [{ view: 'maintenance', icon: 'wrench', label: 'Bakım', hint: 'Bozulanı bildir, bakım tarihini takip et' }],
  },
  {
    title: 'Yerleşim',
    blurb: 'Hangi ürün hangi rafta',
    icon: 'location',
    items: [{ view: 'map', icon: 'location', label: 'Yerleşim', hint: 'Hangi ürün hangi rafta: raflar ve odalar' }],
  },
  {
    title: 'Yönetim',
    blurb: 'Kategoriler, raflar ve dışa aktarma',
    icon: 'settings',
    items: [{ view: 'admin', icon: 'settings', label: 'Yönetim', hint: 'Kategoriler, raflar ve odalar', staffOnly: true }],
  },
]

export const NAV_GROUPS: NavGroup[] = STOK_SITESI ? STOK_MENU : ANA_MENU

/** Görünümün ait olduğu menü grubu (takvim, Defter'in bir sekmesidir). */
export function grupBul(view: string): NavGroup {
  const v = view === 'plans' ? 'notes' : view
  return NAV_GROUPS.find((g) => g.items.some((i) => i.view === v)) ?? NAV_GROUPS[0]
}

/** Menü arama: ad veya açıklamada geçiyorsa eşleşir (Türkçe küçük harf duyarlı). */
export function matchesNav(query: string, item: Pick<NavItem, 'label' | 'hint'>): boolean {
  const q = query.trim().toLocaleLowerCase('tr')
  if (!q) return true
  return `${item.label} ${item.hint}`.toLocaleLowerCase('tr').includes(q)
}

const roleLabels: Record<string, string> = { admin: 'Admin', senior: 'Senior', junior: 'Junior' }

const grupAdi = (title: string) =>
  title === 'Genel' ? 'Genel bakış' : title === 'Defter' ? 'CZAL Defter' : title

/**
 * Aramaya uyan sayfalar. Sekme şeridindeki ve Uygulamalar listesindeki
 * sayfalar da çıkar: menüde yalnız gruplar göründüğü için asıl onlar aranır.
 */
export function sayfaBul(query: string, staff: boolean): (NavItem & { grup: string })[] {
  const q = query.trim()
  if (!q) return []
  const sayfalar = NAV_GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, grup: grupAdi(g.title) })))
    .filter((i) => !i.staffOnly || staff)
  const adinda = (i: NavItem) => matchesNav(q, { label: i.label, hint: '' })
  // Bir iki harf açıklamaların çoğunda geçer; orada yalnız adlara bakılır.
  const aciklamada = q.length < 3 ? [] : sayfalar.filter((i) => !adinda(i) && matchesNav(q, i))
  return [...sayfalar.filter(adinda), ...aciklamada]
}

const STOK_BAGLANTISI = STOK_SITESI
  ? { label: 'Kulüp sitesi', hint: 'Duyurular, görevler ve defter; yeni sekmede açılır' }
  : { label: 'Stok takip', hint: 'Stok, ödünç, bakım ve yerleşim; yeni sekmede açılır' }
/** Stok takip'in altındaki kulüp uygulamaları (yalnız ana site). */
const KOD_ARENA = { label: 'Kod Arena', hint: 'Kod yazma alıştırmaları ve yarışmalar; yeni sekmede açılır' }
const KUZGUN = { label: 'Kuzgun', hint: 'Kulübün görev takip uygulaması' }
const SOHBET = { label: 'Sohbet', hint: 'Kulüp ve ekip odalarında yazış' }

/** Sol menü (masaüstünde sabit, mobilde soldan kayan çekmece). */
export function Sidebar({ view, go, me, lowStockCount, navOpen, onClose, onLogout, onOpenChat, onKuzgun, chatUnread = 0, lastByGroup }: {
  view: View
  go: (next: View) => void
  me: any | null
  lowStockCount: number
  navOpen: boolean
  onClose: () => void
  onLogout: () => void
  /** Verilirse menüde "Sohbet" girdisi görünür (bir görünüm değil, eylemdir). */
  onOpenChat?: () => void
  /** Kuzgun'u indirir. Verilirse ve panelden açıksa menüde "Kuzgun" görünür. */
  onKuzgun?: () => void
  chatUnread?: number
  /** Her grupta en son açılan sayfa: gruba dönünce kaldığın yer açılır. */
  lastByGroup?: Record<string, View>
}) {
  const role = me?.role ?? 'junior'
  const staff = role === 'admin' || role === 'senior'
  const name = me?.full_name || me?.username || ''
  const initials =
    name.trim().split(/\s+/).slice(0, 2).map((p: string) => p[0]?.toUpperCase() ?? '').join('') || 'CZ'
  const active = grupBul(view).title
  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !i.staffOnly || staff) }))
    .filter((g) => g.items.length > 0)
  const [query, setQuery] = useState('')
  const araniyor = query.trim().length > 0
  const sonuclar = sayfaBul(query, staff)
  const baglantiVar = matchesNav(query, STOK_BAGLANTISI)
  // Aramada "Kod Arena" zaten sayfa olarak çıkar; ikinci kez yazılmaz.
  const arenaVar = !STOK_SITESI && !araniyor
  const kuzgun = useKuzgun()
  const kuzgunWeb = kuzgun?.ac.tur === 'web' ? kuzgun.ac.adres : null
  const kuzgunIndir = () => { setQuery(''); onKuzgun?.(); onClose() }
  const kuzgunVar = !!onKuzgun && !!kuzgun && matchesNav(query, KUZGUN)
  const sohbetVar = !!onOpenChat && matchesNav(query, SOHBET)
  const ac = (v: View) => {
    setQuery('')
    go(v)
  }

  return (
    <nav className={navOpen ? 'sidebar cz-side open' : 'sidebar cz-side'} aria-label="Ana menü">
      <div className="sidebar-head cz-side__head">
        <span className="cz-brand">
          <img src="assets/cs-logo.png" alt="" width={38} height={38} />
          <span>
            <strong>CZAL</strong>
            <em>{STOK_SITESI ? 'STOK' : 'SOFTWARE'}</em>
          </span>
        </span>
        <button className="nav-close" onClick={onClose} aria-label="Menüyü kapat">
          <Icon name="close" />
        </button>
      </div>
      <form
        className="cz-ara"
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          if (sonuclar.length > 0) ac(sonuclar[0].view)
        }}
      >
        <Icon name="search" size={16} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape') setQuery('') }}
          placeholder="Sayfa ara"
          aria-label="Menüde sayfa ara"
          autoComplete="off"
        />
        {query && (
          <button type="button" onClick={() => setQuery('')} aria-label="Aramayı temizle">
            <Icon name="close" size={14} />
          </button>
        )}
      </form>
      <div className="nav-scroll cz-side__list">
        <p className="cz-ara__durum" role="status">
          {araniyor && `${sonuclar.length + Number(baglantiVar) + Number(kuzgunVar) + Number(sohbetVar)} sonuç`}
        </p>
        {araniyor && sonuclar.map((i) => (
          <button
            key={i.view}
            className={i.view === view ? 'active nav-item cz-nav cz-sonuc' : 'nav-item cz-nav cz-sonuc'}
            onClick={() => ac(i.view)}
            title={i.hint}
          >
            <span className="nav-icon"><Icon name={i.icon} size={18} /></span>
            <span className="nav-text">
              <strong>{i.label}</strong>
              {i.grup !== i.label && <em>{i.grup}</em>}
            </span>
          </button>
        ))}
        {araniyor && sonuclar.length === 0 && !baglantiVar && !kuzgunVar && !sohbetVar && (
          <p className="cz-ara__bos">“{query.trim()}” ile eşleşen sayfa yok.</p>
        )}
        {!araniyor && groups.map((g) => {
          const on = g.title === active
          const last = lastByGroup?.[g.title]
          const target = last && g.items.some((i) => i.view === last && !i.listeden) ? last : g.items[0].view
          return (
            <button
              key={g.title}
              className={on ? 'active nav-item cz-nav' : 'nav-item cz-nav'}
              onClick={() => go(target)}
              aria-current={on ? 'page' : undefined}
              title={g.blurb}
            >
              <span className="nav-icon"><Icon name={g.icon} size={18} /></span>
              <span className="nav-text"><strong>{grupAdi(g.title)}</strong></span>
              {g.title === 'Stok' && lowStockCount > 0 && (
                <em className="nav-badge warn" title={`${lowStockCount} üründe stok azaldı`}>{lowStockCount}</em>
              )}
            </button>
          )
        })}
        {baglantiVar && <a
          className="nav-item cz-nav"
          href={STOK_SITESI ? `${ANA_SITE_URL}/#panel/overview` : stokAdresi()}
          target="_blank"
          rel="noopener noreferrer"
          title={STOK_BAGLANTISI.hint}
        >
          <span className="nav-icon"><Icon name={STOK_SITESI ? 'globe' : 'package'} size={18} /></span>
          <span className="nav-text"><strong>{STOK_BAGLANTISI.label}</strong></span>
          <span className="cz-dis" aria-hidden="true">↗</span>
        </a>}
        {arenaVar && (
          <a className="nav-item cz-nav" href={KOD_ARENA_URL} target="_blank" rel="noopener noreferrer" title={KOD_ARENA.hint}>
            <span className="nav-icon"><Icon name="keyboard" size={18} /></span>
            <span className="nav-text"><strong>{KOD_ARENA.label}</strong></span>
            <span className="cz-dis" aria-hidden="true">↗</span>
          </a>
        )}
        {kuzgunVar && kuzgunWeb && (
          <div className="cz-cift">
            <a className="nav-item cz-nav" href={kuzgunWeb} target="_blank" rel="noopener noreferrer" title={`${KUZGUN.hint}; yeni sekmede açılır`}>
              <span className="nav-icon"><Icon name="tasks" size={18} /></span>
              <span className="nav-text"><strong>{KUZGUN.label}</strong></span>
              <span className="cz-dis" aria-hidden="true">↗</span>
            </a>
            <button type="button" className="cz-cift__indir" onClick={kuzgunIndir} title="Windows için indir" aria-label="Kuzgun'u Windows için indir">
              <Icon name="download" size={17} />
            </button>
          </div>
        )}
        {kuzgunVar && !kuzgunWeb && (
          <button className="nav-item cz-nav" onClick={kuzgunIndir} title={`${KUZGUN.hint}; Windows için indir`}>
            <span className="nav-icon"><Icon name="download" size={18} /></span>
            <span className="nav-text"><strong>{KUZGUN.label}</strong></span>
          </button>
        )}
        {onOpenChat && sohbetVar && (
          <button
            className="nav-item nav-chat cz-nav"
            onClick={() => { setQuery(''); onOpenChat(); onClose() }}
            title={SOHBET.hint}
          >
            <span className="nav-icon"><Icon name="chat" size={18} /></span>
            <span className="nav-text"><strong>Sohbet</strong></span>
            {chatUnread > 0 && (
              <em className="nav-badge warn" title={`${chatUnread} okunmamış mesaj`}>
                {chatUnread > 9 ? '9+' : chatUnread}
              </em>
            )}
          </button>
        )}
      </div>
      <div className="cz-side__foot">
        {me && (
          <div className="user-chip">
            {me.avatar_url ? (
              <img className="avatar" src={driveThumbnailUrl(me.avatar_url)} alt="" loading="lazy" />
            ) : (
              <span className="avatar">{initials}</span>
            )}
            <span className="user-chip-text">
              <strong>{name}</strong>
              <small className={`role-badge ${role}`}>{roleLabels[role] ?? 'Junior'}</small>
            </span>
          </div>
        )}
        <button className="nav-item cz-nav cz-logout" onClick={onLogout}>
          <span className="nav-icon"><Icon name="logout" size={18} /></span>
          <span className="nav-text"><strong>Çıkış yap</strong></span>
        </button>
      </div>
    </nav>
  )
}
