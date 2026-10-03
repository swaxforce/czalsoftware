import { useState } from 'react'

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
  | 'admin' | 'settings'

export type NavItem = {
  view: View
  icon: string
  label: string
  /** "Ne işe yarar?" — tek satır, sade dille. */
  hint: string
  /** Yalnızca senior/admin görür. */
  staffOnly?: boolean
}

export type NavGroup = { title: string; blurb: string; items: NavItem[] }

export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Hızlı erişim',
    blurb: 'Güne buradan başla',
    items: [
      { view: 'overview', icon: '◈', label: 'Panel özeti', hint: 'Bugünün durumu: stok, bekleyen onay, son hareketler' },
      { view: 'resume', icon: '⏱️', label: 'Devam et', hint: 'Yarım kalan işin ve son açtığın sayfa' },
      { view: 'notes', icon: '🗒️', label: 'Not defteri', hint: 'Kendine not bırak, yapılacakları listele' },
    ],
  },
  {
    title: 'Malzeme işlemleri',
    blurb: 'Stok, zimmet, yerleşim, bakım',
    items: [
      { view: 'inventory', icon: '📦', label: 'Stok listesi', hint: 'Ürün ekle; adet, durum ve raf kodunu düzenle' },
      { view: 'loans', icon: '🎒', label: 'Zimmet talepleri', hint: 'Ödünç al, onayla, iade et — kayıt altında' },
      { view: 'map', icon: '🧭', label: 'Oda ve raf haritası', hint: 'Hangi ürün hangi rafta: görsel yerleşim' },
      { view: 'maintenance', icon: '🔧', label: 'Arıza ve bakım', hint: 'Bozulanı bildir, bakım tarihini takip et' },
    ],
  },
  {
    title: 'Kulüp çalışmaları',
    blurb: 'Duyuru, görev, takvim, kişiler',
    items: [
      { view: 'club', icon: '📣', label: 'Duyuru akışı', hint: 'Duyurular, başarılar, kod arşivi duyuruları' },
      { view: 'board', icon: '🤝', label: 'Görev tahtası', hint: 'Ekip görevleri: sorumlu, durum, ilerleme' },
      { view: 'plans', icon: '📅', label: 'Etkinlik takvimi', hint: 'Yaklaşan etkinlik ve hedef tarihleri' },
      { view: 'team', icon: '👥', label: 'Kişi rehberi', hint: 'Kim hangi ekipte, kiminle iletişim kurulur' },
      { view: 'members', icon: '🪪', label: 'Üye listesi', hint: 'Aktif üyeler ve iletişim bilgileri' },
    ],
  },
  {
    title: 'Yönetim',
    blurb: 'Yalnızca yetkililer görür',
    items: [
      { view: 'admin', icon: '⚙️', label: 'Yönetim paneli', hint: 'Başvuru onayı, içerik, kullanıcı ve ayarlar', staffOnly: true },
    ],
  },
  {
    title: 'Hesap',
    blurb: 'Profil ve görünüm',
    items: [
      { view: 'settings', icon: '👤', label: 'Hesap ayarları', hint: 'Profil, şifre, tema ve bildirim tercihi' },
    ],
  },
]

/** Menü arama: ad veya açıklamada geçiyorsa eşleşir (Türkçe küçük harf duyarlı). */
export function matchesNav(query: string, item: NavItem): boolean {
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
export function Sidebar({ view, go, me, lowStockCount, navOpen, onClose, theme, onToggleTheme, onShowPublic, onLogout }: {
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
}) {
  const [query, setQuery] = useState('')
  // Gruplar açılıp kapatılabilir: kalabalık menü tek bakışta taranır.
  // Arama yapılırken tüm gruplar zorla açılır (sonuç gizlenmesin).
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const searching = query.trim().length > 0
  const isCollapsed = (title: string) => (searching ? false : collapsed[title] === true)
  const toggleGroup = (title: string) => setCollapsed((c) => ({ ...c, [title]: !c[title] }))
  const role = (me?.role ?? 'junior') as 'admin' | 'senior' | 'junior'
  const isStaff = role === 'admin' || role === 'senior'
  const fullName: string = me?.full_name || me?.username || ''
  const initials = fullName.trim().split(/\s+/).slice(0, 2)
    .map((part: string) => part[0]?.toUpperCase() ?? '').join('') || 'OX'

  // Arama + yetki süzgeci: boş kalan gruplar hiç çizilmez.
  const groups = NAV_GROUPS
    .map((group) => ({
      ...group,
      items: group.items.filter((i) => (!i.staffOnly || isStaff) && matchesNav(query, i)),
    }))
    .filter((group) => group.items.length > 0)

  return (
    <nav className={navOpen ? 'sidebar open' : 'sidebar'} aria-label="Ana menü">
      <div className="sidebar-head">
        <span className="brand-badge small"><span className="brand-mark">OX</span></span>
        <button className="nav-close" onClick={onClose} aria-label="Menüyü kapat">×</button>
      </div>

      {/* Menü arama: "zimmet", "bakım", "not" yazınca ilgili sayfa bulunur. */}
      <label className="nav-search">
        <span className="nav-search-icon" aria-hidden="true">⌕</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Menüde ara…"
          aria-label="Menüde ara"
        />
        {query && (
          <button type="button" onClick={() => setQuery('')} aria-label="Aramayı temizle">×</button>
        )}
      </label>

      {groups.length === 0 && <p className="nav-empty">“{query}” ile eşleşen sayfa yok.</p>}

      {groups.map((group) => {
        const shut = isCollapsed(group.title)
        return (
          <div className="nav-group" key={group.title}>
            <button
              type="button"
              className="nav-label nav-label-toggle"
              onClick={() => toggleGroup(group.title)}
              aria-expanded={!shut}
              title={`${group.title}: ${group.blurb}`}
            >
              <span>{group.title}</span>
              <small>{group.blurb}</small>
              <span className="nav-caret" aria-hidden="true">{shut ? '▸' : '▾'}</span>
            </button>
            {!shut && group.items.map((item) => (
              <button
                key={item.view}
                className={view === item.view ? 'active nav-item' : 'nav-item'}
                onClick={() => go(item.view)}
                aria-current={view === item.view ? 'page' : undefined}
              >
                <span className="nav-icon" aria-hidden="true">{item.icon}</span>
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
            ))}
          </div>
        )
      })}

      <div className="nav-group bottom">
        <p className="nav-label">Hesap</p>
        <button className="nav-item" onClick={onShowPublic}>
          <span className="nav-icon" aria-hidden="true">🌐</span>
          <span className="nav-text"><strong>Siteyi gör</strong><small>Herkese açık vitrine dön</small></span>
        </button>
        <button className="nav-item" onClick={onToggleTheme}>
          <span className="nav-icon" aria-hidden="true">{theme === 'light' ? '🌙' : '☀️'}</span>
          <span className="nav-text">
            <strong>{theme === 'light' ? 'Koyu tema' : 'Açık tema'}</strong>
            <small>Görünümü değiştir</small>
          </span>
        </button>
        <button className="nav-item" onClick={onLogout}>
          <span className="nav-icon" aria-hidden="true">↪</span>
          <span className="nav-text"><strong>Çıkış yap</strong><small>Oturumu kapat</small></span>
        </button>
      </div>

      {me && (
        <div className="user-chip">
          <span className="avatar">{initials}</span>
          <span className="user-chip-text">
            <strong>{fullName}</strong>
            <small className={`role-badge ${role}`}>{roleLabels[role] ?? 'Junior'}</small>
          </span>
        </div>
      )}
    </nav>
  )
}