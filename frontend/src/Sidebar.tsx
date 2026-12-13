import { useState } from 'react'
import { driveThumbnailUrl } from './imageUrl'
import { Icon, type IconName } from './ui/Icon'

/**
 * Sol menünün TEK kaynağı.
 *
 * Neden böyle? Menü eskiden App.tsx içinde elle yazılmış 16 ayrı butondu:
 * adlar muğlaktı ("Kaldığım yer", "Ekip panosu"), ne işe yaradıkları yazmıyordu
 * ve arama yoktu — bu yüzden sayfa bulmak zorlaşıyordu.
 */

/** Uygulamadaki tüm görünümler (App.tsx'teki `view` state'i ile aynı). */
export type View =
  | 'overview' | 'resume' | 'inventory' | 'plans' | 'notes' | 'board'
  | 'loans' | 'map' | 'club' | 'team' | 'members' | 'maintenance'
  | 'code' | 'admin' | 'settings' | 'showroom'

export type NavItem = {
  view: View
  icon: IconName
  label: string
  /** "Ne işe yarar?" — tek satır, sade dille. */
  hint: string
  /** Yalnızca senior/admin görür. */
  staffOnly?: boolean
}

export type NavGroup = { title: string; blurb: string; items: NavItem[] }

export const KOD_ARENA_URL = 'https://kodarena-wk2j.onrender.com'

export type ExternalNavItem = {
  id: string
  group: string
  href: string
  label: string
  hint: string
}

export const EXTERNAL_NAV_ITEMS: ExternalNavItem[] = [
  {
    id: 'kod-arena',
    group: 'Kod',
    href: KOD_ARENA_URL,
    label: 'Kod Arena',
    hint: 'Kodlama yarışmaları ve pratik platformu',
  },
]

export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Bugün',
    blurb: 'Güne başlarken ilk baktığın 3 sayfa',
    items: [
      { view: 'overview', icon: 'dashboard', label: 'Panel özeti', hint: 'Bugünün durumu: stok, bekleyen onay, son hareketler' },
      { view: 'resume', icon: 'clock', label: 'Devam et', hint: 'Yarım kalan işin ve son açtığın sayfa' },
      { view: 'notes', icon: 'note', label: 'CZAL Defter', hint: 'Notion tarzı sayfalar, yapılacaklar ve kulüp takvimi' },
    ],
  },
  {
    title: 'Depo',
    blurb: 'Eşya al, ver, onar',
    items: [
      { view: 'inventory', icon: 'package', label: 'Stok listesi', hint: 'Ürün ekle; adet, durum ve raf kodunu düzenle' },
      { view: 'loans', icon: 'transfer', label: 'Ödünç (zimmet)', hint: 'Ödünç al, onayla, iade et — kayıt altında' },
      { view: 'maintenance', icon: 'wrench', label: 'Bakım', hint: 'Bozulanı bildir, bakım tarihini takip et' },
      { view: 'map', icon: 'location', label: 'Yerleşim', hint: 'Hangi ürün hangi rafta: görsel oda haritası' },
    ],
  },
  {
    title: 'Kulüp',
    blurb: 'Birlikte yaptıklarımız',
    items: [
      { view: 'club', icon: 'megaphone', label: 'Duyurular', hint: 'Kulüp akışı: duyurular, başarılar ve taslaklar' },
      { view: 'board', icon: 'tasks', label: 'Görevler', hint: 'Ekip görevleri: sorumlu, durum, ilerleme' },
    ],
  },
  {
    // Kod arşivi kendi kategorisinde: yönetim panelinden kaldırıldı ama
    // üyeler depoları görmeye devam etsin. Kulüp kategorisine koysaydık
    // "duyuru/görev/takvim" ile karışırdı.
    title: 'Kod',
    blurb: 'Üyelere açık depolar',
    items: [
      { view: 'code', icon: 'code', label: 'Kod arşivi', hint: 'Kulüp depoları ve projeleri; kopyalayıp geliştirebilirsin' },
    ],
  },
  {
    title: 'Kişiler',
    blurb: 'Kimi, ney için arayabilirim',
    items: [
      { view: 'members', icon: 'members', label: 'Üyeler', hint: 'Aktif üyeler, görevleri ve iletişim kartları' },
      { view: 'team', icon: 'team', label: 'Ekip rehberi', hint: 'Kim hangi ekipte, kiminle iletişim kurulur' },
    ],
  },
  {
    // 3B vitrin: React Bits ModelViewer (three.js). Üyeler modeli
    // döndürebilir/yakınlaştırabilir; kulübün "vitrin" temasına uygun.
    title: 'Vitrin',
    blurb: 'Kulüp 3B sahnesi',
    items: [
      { view: 'showroom', icon: 'cube', label: 'Vitrin (3B)', hint: 'Araba modelini döndür, yakınlaştır ve ekran görüntüsü al' },
    ],
  },
  {
    title: 'Ayarlar',
    blurb: 'Hesabın ve kulübün yönetimi',
    items: [
      { view: 'admin', icon: 'settings', label: 'Yönetim', hint: 'Başvuru onayı, içerik, kullanıcı ve ayarlar', staffOnly: true },
      { view: 'settings', icon: 'user', label: 'Hesabım', hint: 'Profil, şifre, tema ve bildirim tercihi' },
    ],
  },
]

/** Menü arama: ad veya açıklamada geçiyorsa eşleşir (Türkçe küçük harf duyarlı). */
export function matchesNav(query: string, item: Pick<NavItem, 'label' | 'hint'>): boolean {
  const q = query.trim().toLocaleLowerCase('tr')
  if (!q) return true
  return `${item.label} ${item.hint}`.toLocaleLowerCase('tr').includes(q)
}

const roleLabels: Record<string, string> = { admin: 'Admin', senior: 'Senior', junior: 'Junior' }

/**
 * Sol menü (masaüstünde sabit, mobilde soldan kayan çekmece).
 *
 * Karışıklığı önlemek için üç kural:
 *  1. Her grubun altında o grubun ne işe yaradığı (blurb) yazar.
 *  2. Her maddenin altında tek satır açıklama vardır.
 *  3. Gruplar açılıp kapatılabilir; arama ad VEYA açıklamadan bulur.
 */
export function Sidebar({ view, go, me, lowStockCount, navOpen, onClose, theme, onToggleTheme, onShowPublic, onLogout, onOpenChat, chatUnread = 0 }: {
  view: View
  go: (next: View) => void
  me: any | null
  /** Düşük stoklu ürün sayısı: menüde hatırlatıcı olarak görünür. */
  lowStockCount: number
  navOpen: boolean
  onClose: () => void
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  onShowPublic: () => void
  onLogout: () => void
  /** Yuzen sohbet balonunu acar (ekstra menu girdisi). */
  onOpenChat?: () => void
  /** Sohbette okunmamis mesaj sayisi (rozet). */
  chatUnread?: number
}) {
  const [query, setQuery] = useState('')
  // Gruplar açılıp kapatılabilir: kalabalık menü tek bakışta taranır.
  // Arama yapılırken tüm gruplar zorla açılır (sonuç gizlenmesin).
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  // Ray modu: menü yalnızca ikona daralır. Tercih localStorage'da tutulur,
  // çünkü "ekranı boşuna yer kaplıyor" hissi kişiseldir.
  const [rail, setRail] = useState(() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem('nav_rail') === '1'
    } catch {
      return false
    }
  })
  const toggleRail = () => {
    setRail((prev) => {
      const next = !prev
      try { localStorage.setItem('nav_rail', next ? '1' : '0') } catch { /* gizli mod */ }
      return next
    })
  }
  const searching = query.trim().length > 0
  const isCollapsed = (title: string) => (searching ? false : collapsed[title] === true)
  const toggleGroup = (title: string) => setCollapsed((c) => ({ ...c, [title]: !c[title] }))
  const role = (me?.role ?? 'junior') as 'admin' | 'senior' | 'junior'
  const isStaff = role === 'admin' || role === 'senior'
  const fullName: string = me?.full_name || me?.username || ''
  const initials = fullName.trim().split(/\s+/).slice(0, 2)
    .map((part: string) => part[0]?.toUpperCase() ?? '').join('') || 'CZ'

  // Arama + yetki süzgeci: boş kalan gruplar hiç çizilmez.
  const groups = NAV_GROUPS
    .map((group) => ({
      ...group,
      items: group.items.filter((i) => (!i.staffOnly || isStaff) && matchesNav(query, i)),
      externals: EXTERNAL_NAV_ITEMS.filter((e) => e.group === group.title && matchesNav(query, e)),
    }))
    .filter((group) => group.items.length > 0 || group.externals.length > 0)

  return (
    <nav className={`${navOpen ? 'sidebar open' : 'sidebar'}${rail ? ' rail' : ''}`} aria-label="Ana menü">
      <div className="sidebar-head">
        <span className="brand-lockup">
          <span className="brand-badge small"><span className="brand-mark">CZ</span></span>
          <span className="brand-name">CZAL<span> Software</span></span>
        </span>
        {/* Ray modu düğmesi: menüyü ikona daraltır / geri açar. */}
        <button
          className="nav-rail-toggle"
          onClick={toggleRail}
          aria-pressed={rail}
          aria-label={rail ? 'Menüyü genişlet' : 'Menüyü ikona daralt'}
          title={rail ? 'Menüyü genişlet' : 'Menüyü ikona daralt'}
        >
          <Icon name="sidebar" />
        </button>
        <button className="nav-close" onClick={onClose} aria-label="Menüyü kapat"><Icon name="close" /></button>
      </div>

      {/* Menü arama: "zimmet", "bakım", "not" yazınca ilgili sayfa bulunur. */}
      <label className="nav-search">
        <span className="nav-search-icon" aria-hidden="true"><Icon name="search" size={14} /></span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Sayfa ara…"
          aria-label="Menüde ara"
        />
        {query && (
          <button type="button" onClick={() => setQuery('')} aria-label="Aramayı temizle"><Icon name="close" size={14} /></button>
        )}
      </label>

      <div className="nav-scroll">
        {groups.length === 0 && <p className="nav-empty">“{query}” ile eşleşen sayfa yok.</p>}

        {groups.map((group) => {
          // Ray modunda grup başlığı açılıp kapanmaz; yalnızca ince bir ayraç olur.
          const shut = rail ? false : isCollapsed(group.title)
          return (
            <div className={`nav-group${rail ? ' rail-group' : ''}`} key={group.title}>
              <button
                type="button"
                className="nav-label nav-label-toggle"
                onClick={() => toggleGroup(group.title)}
                aria-expanded={!shut}
                aria-hidden={rail}
                tabIndex={rail ? -1 : 0}
                title={`${group.title}: ${group.blurb}`}
              >
                <span className="nav-label-text"><span>{group.title}</span></span>
                {/* Kapalıyken kaç sayfa saklandığı rozetle belli olsun. */}
                {shut && !rail ? <em className="nav-count">{group.items.length + group.externals.length}</em> : null}
                <span className={`nav-caret${shut ? ' shut' : ''}`} aria-hidden="true"><Icon name="chevronDown" size={12} /></span>
              </button>
              {!shut && group.items.map((item) => {
                const isActive = view === item.view || (item.view === 'notes' && view === 'plans')
                return (
                <button
                  key={item.view}
                  className={isActive ? 'active nav-item' : 'nav-item'}
                  onClick={() => go(item.view)}
                  aria-current={isActive ? 'page' : undefined}
                  // Açıklama artık tooltip: menü taranırken her satırda ikinci
                  // bir metin satırı göz yoruyordu.
                  title={rail ? `${item.label} — ${item.hint}` : item.hint}
                >
                  <span className="nav-icon"><Icon name={item.icon} /></span>
                  <span className="nav-text">
                    <strong>{item.label}</strong>
                    <small>{item.hint}</small>
                  </span>
                  {item.view === 'inventory' && lowStockCount > 0 && (
                    <em className="nav-badge warn" title={`${lowStockCount} ürün minimum stok altında`}>
                      {lowStockCount}
                    </em>
                  )}
                </button>
                )
              })}
              {!shut && group.externals.map((ext) => (
                <a
                  key={ext.id}
                  href={ext.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="nav-item nav-external"
                  onClick={onClose}
                  title={rail ? `${ext.label} — ${ext.hint}` : ext.hint}
                >
                  <span className="nav-icon" aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="4 17 10 11 4 5" />
                      <line x1="12" y1="19" x2="20" y2="19" />
                    </svg>
                  </span>
                  <span className="nav-text">
                    <strong>{ext.label}</strong>
                    <small>{ext.hint}</small>
                  </span>
                  <span className="nav-ext" aria-hidden="true">↗</span>
                </a>
              ))}
            </div>
          )
        })}

        {/* Hesap işlemleri artık sabit alt blokta değil, Ayarlar grubunun
            hemen altında kaydırılabilir menü akışında yer alır. */}
        {(() => {
          const shut = rail ? false : isCollapsed('Hesap')
          return (
            <div className={`nav-group${rail ? ' rail-group' : ''}`}>
              <button
                type="button"
                className="nav-label nav-label-toggle"
                onClick={() => toggleGroup('Hesap')}
                aria-expanded={!shut}
                aria-hidden={rail}
                tabIndex={rail ? -1 : 0}
                title="Hesap: Görünüm, vitrin ve oturum işlemleri"
              >
                <span className="nav-label-text"><span>Hesap</span></span>
                {shut && !rail ? <em className="nav-count">3</em> : null}
                <span className={`nav-caret${shut ? ' shut' : ''}`} aria-hidden="true"><Icon name="chevronDown" size={12} /></span>
              </button>
              {!shut && (
                <>
                  <button className="nav-item" onClick={onShowPublic} title="Herkese açık vitrine dön">
                    <span className="nav-icon"><Icon name="globe" /></span>
                    <span className="nav-text"><strong>Siteyi gör</strong><small>Herkese açık vitrine dön</small></span>
                  </button>
                  <button className="nav-item" onClick={onToggleTheme} title="Görünümü değiştir">
                    <span className="nav-icon"><Icon name={theme === 'light' ? 'moon' : 'sun'} /></span>
                    <span className="nav-text">
                      <strong>{theme === 'light' ? 'Koyu tema' : 'Açık tema'}</strong>
                      <small>Görünümü değiştir</small>
                    </span>
                  </button>
                  <button className="nav-item" onClick={onLogout} title="Oturumu kapat">
                    <span className="nav-icon"><Icon name="logout" /></span>
                    <span className="nav-text"><strong>Çıkış yap</strong><small>Oturumu kapat</small></span>
                  </button>
                </>
              )}
            </div>
          )
        })()}

        {/* EKSTRA GİRDİ: sohbet bir GÖRÜNÜM değil, yüzen bir eylem. Menüde de
            bulunması telefonda yüzen butonu kaçıranlar için erişim yolu bırakır. */}
        {onOpenChat && (
          <div className="nav-group">
            <button className="nav-item nav-chat" onClick={() => { onOpenChat(); onClose() }} title="Kulüp ve ekip odalarında yazış">
              <span className="nav-icon"><Icon name="chat" /></span>
              <span className="nav-text">
                <strong>Sohbet</strong>
                <small>Kulüp ve ekip odalarında yazış</small>
              </span>
              {chatUnread > 0 && (
                <em className="nav-badge warn" title={`${chatUnread} okunmamış mesaj`}>
                  {chatUnread > 9 ? '9+' : chatUnread}
                </em>
              )}
            </button>
          </div>
        )}
      </div>

      {me && (
        <div className="user-chip">
          {/* Drive bağlantısı thumbnail'a çevrilir; aksi hâlde <img> resim yerine
              HTML sayfası alır ve avatar kaybolur. */}
          {me.avatar_url ? (
            <img className="avatar" src={driveThumbnailUrl(me.avatar_url)} alt="" loading="lazy" />
          ) : (
            <span className="avatar">{initials}</span>
          )}
          <span className="user-chip-text">
            <strong>{fullName}</strong>
            <small className={`role-badge ${role}`}>{roleLabels[role] ?? 'Junior'}</small>
          </span>
        </div>
      )}
    </nav>
  )
}
