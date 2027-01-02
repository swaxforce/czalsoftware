import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { NAV_GROUPS, type View } from './Sidebar'
import { Icon, type IconName } from './ui/Icon'
import { yeniSekmedeAc } from './gecis'
import { ANA_SITE_URL, KOD_ARENA_URL, STOK_SITESI, stokAdresi } from './site'
import { UYGULAMALAR, useUygulamalar, type Uygulama } from './panel/uygulamaListesi'

export type CommandItemLike = {
  id: number
  name: string
  serial_number?: string | null
  quantity?: number
  location_id?: number | null
}

export type CommandLocationLike = {
  id: number
  name: string
  kind?: string | null
}

export type CommandGroupName = 'Sayfalar' | 'Envanter' | 'Hızlı işlemler'

export type CommandEntry = {
  id: string
  group: CommandGroupName
  icon: IconName
  title: string
  subtitle: string
  keywords: string
  badge?: string
  onSelect: () => void
}

export type BuildCommandParams = {
  staff: boolean
  theme: 'light' | 'dark'
  items: CommandItemLike[]
  locations: CommandLocationLike[]
  currentView?: View
  onNavigate: (view: View) => void
  onSelectInventoryItem: (searchTerm: string) => void
  onToggleTheme: () => void
  /** Aşağıdaki üçü stok sitesinde yoktur; verilmezse listede de görünmez. */
  onOpenApp?: (app: Uygulama) => void
  uygulamalar?: Uygulama[]
  onOpenChat?: () => void
  onNewNote?: () => void
  onOpenHelp: () => void
}

/** Türkçe harf yazmadan da bulunsun: "gorev" → "görev", "uyeler" → "üyeler". */
const foldTr = (text: string) => text.trim().toLocaleLowerCase('tr-TR')
  .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g')
  .replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')

/**
 * Komut paletindeki tüm arama hedeflerini (yetkiye duyarlı sayfalar,
 * uygulamalar, diğer site ve Kod Arena bağlantısı, envanter ürünleri + raf
 * kodu, hızlı işlemler)
 * tek listede toplar.
 */
export function buildCommandEntries({
  staff,
  theme,
  items,
  locations,
  currentView,
  onNavigate,
  onOpenApp,
  uygulamalar = UYGULAMALAR,
  onSelectInventoryItem,
  onToggleTheme,
  onOpenChat,
  onOpenHelp,
  onNewNote,
}: BuildCommandParams): CommandEntry[] {
  const locById = new Map<number, string>()
  for (const loc of locations) {
    locById.set(loc.id, loc.name)
  }

  const pageEntries: CommandEntry[] = NAV_GROUPS.flatMap((group) =>
    group.items
      .filter((item) => !item.staffOnly || staff)
      .map((item) => ({
        id: `page:${item.view}`,
        group: 'Sayfalar' as const,
        icon: item.icon,
        title: item.label,
        subtitle: item.hint,
        keywords: `${group.title} ${group.blurb} ${item.view}`,
        badge: currentView === item.view ? 'Açık' : group.title,
        onSelect: () => onNavigate(item.view),
      })),
  )

  const appEntries: CommandEntry[] = !onOpenApp ? [] : uygulamalar
    .filter((app) => app.ac.tur === 'simulator' || app.ac.tur === 'indir' || app.ac.tur === 'web')
    .map((app) => ({
      id: `app:${app.id}`,
      group: 'Sayfalar',
      icon: app.simge,
      title: app.ad,
      subtitle: app.is,
      keywords: 'uygulama',
      badge: 'Uygulamalar',
      onSelect: () => onOpenApp(app),
    }))

  const open = (url: string) => () => { void yeniSekmedeAc(url) }
  const externalEntries: CommandEntry[] = STOK_SITESI ? [{
    id: 'ext:kulup',
    group: 'Hızlı işlemler',
    icon: 'globe',
    title: 'Kulüp sitesi',
    subtitle: 'Duyurular, görevler ve defter; yeni sekmede açılır',
    keywords: 'kulüp ana site duyuru görev defter',
    badge: 'Diğer site',
    onSelect: open(`${ANA_SITE_URL}/#panel/overview`),
  }] : [{
    id: 'ext:stok',
    group: 'Hızlı işlemler',
    icon: 'package',
    title: 'Stok takip',
    subtitle: 'Parça bul, ödünç al, arıza yaz; yeni sekmede açılır',
    keywords: 'stok envanter depo ürün parça raf ödünç zimmet bakım arıza yerleşim',
    badge: 'Diğer site',
    onSelect: open(stokAdresi()),
  }, {
    id: 'ext:kod-arena',
    group: 'Hızlı işlemler',
    icon: 'code',
    title: 'Kod Arena sitesi',
    subtitle: 'Yeni sekmede açılır',
    keywords: 'kodlama yarışma arena oyun harici',
    badge: 'Harici',
    onSelect: open(KOD_ARENA_URL),
  }]

  const quickEntries: CommandEntry[] = [
    {
      id: 'action:theme',
      group: 'Hızlı işlemler',
      icon: theme === 'light' ? 'moon' : 'sun',
      title: 'Tema değiştir',
      subtitle: theme === 'light' ? 'Koyu temaya geç' : 'Açık temaya geç',
      keywords: 'tema koyu açık görünüm karanlık aydınlık mode theme',
      onSelect: onToggleTheme,
    },
    ...(onOpenChat ? [{
      id: 'action:chat',
      group: 'Hızlı işlemler',
      icon: 'chat',
      title: 'Sohbeti aç',
      subtitle: 'Kulüp ve ekip odalarında yazış',
      keywords: 'sohbet mesaj chat yazışma oda',
      onSelect: onOpenChat,
    } satisfies CommandEntry] : []),
    {
      id: 'action:shortcuts',
      group: 'Hızlı işlemler',
      icon: 'keyboard',
      title: 'Klavye kısayolları',
      subtitle: 'Tüm kısayol listesini göster',
      keywords: 'klavye kısayol yardım shortcut help ?',
      onSelect: onOpenHelp,
    },
    ...(onNewNote ? [{
      id: 'action:new-note',
      group: 'Hızlı işlemler',
      icon: 'note',
      title: 'CZAL Defter · Yeni sayfa',
      subtitle: 'Notlar ve takvim çalışma alanını aç',
      keywords: 'not defter yeni plan yapılacak ekle note takvim',
      onSelect: onNewNote,
    } satisfies CommandEntry] : []),
    ...externalEntries,
  ]

  const itemEntries: CommandEntry[] = items.map((item) => {
    const shelfName = item.location_id != null ? (locById.get(item.location_id) ?? '') : ''
    const parts: string[] = []
    if (item.serial_number) parts.push(`Seri: ${item.serial_number}`)
    if (shelfName) parts.push(`Raf: ${shelfName}`)
    if (typeof item.quantity === 'number') parts.push(`${item.quantity} adet`)
    return {
      id: `item:${item.id}`,
      group: 'Envanter',
      icon: 'package',
      title: item.name,
      subtitle: parts.length > 0 ? parts.join(' · ') : 'Envanterde görüntüle',
      keywords: `${item.name} ${item.serial_number ?? ''} ${shelfName} envanter stok raf`,
      badge: shelfName || undefined,
      onSelect: () => onSelectInventoryItem(item.name),
    }
  })

  return [...quickEntries, ...appEntries, ...pageEntries, ...itemEntries]
}

/** Türkçe küçük harf duyarlı arama ve grup başına okunaklı sınır. */
export function filterCommandEntries(entries: CommandEntry[], query: string): CommandEntry[] {
  const q = foldTr(query)
  if (!q) {
    const quick = entries.filter((e) => e.group === 'Hızlı işlemler')
    const pages = entries.filter((e) => e.group === 'Sayfalar')
    const topItems = entries.filter((e) => e.group === 'Envanter').slice(0, 4)
    return [...quick, ...pages, ...topItems]
  }
  const tokens = q.split(/\s+/).filter(Boolean)
  const matched = entries.filter((entry) => {
    const haystack = foldTr(`${entry.title} ${entry.subtitle} ${entry.group} ${entry.keywords}`)
    return tokens.every((tok) => haystack.includes(tok))
  })
  matched.sort((a, b) => {
    const at = foldTr(a.title)
    const bt = foldTr(b.title)
    const score = (title: string) => (title.startsWith(q) ? 0 : title.includes(q) ? 1 : 2)
    return score(at) - score(bt)
  })
  const pagesAndQuick = matched.filter((e) => e.group !== 'Envanter')
  const matchedItems = matched.filter((e) => e.group === 'Envanter').slice(0, 8)
  return [...pagesAndQuick, ...matchedItems]
}

export type CommandPaletteProps = {
  open: boolean
  onClose: () => void
  staff: boolean
  theme: 'light' | 'dark'
  items: CommandItemLike[]
  locations: CommandLocationLike[]
  currentView?: View
  onNavigate: (view: View) => void
  onSelectInventoryItem: (searchTerm: string) => void
  onToggleTheme: () => void
  /** Aşağıdaki üçü stok sitesinde yoktur; verilmezse listede de görünmez. */
  onOpenApp?: (app: Uygulama) => void
  onOpenChat?: () => void
  onNewNote?: () => void
  onOpenHelp: () => void
}

const ARAMA = STOK_SITESI ? 'Sayfa, ürün veya raf ara' : 'Sayfa ya da uygulama ara'

const GROUP_ORDER: CommandGroupName[] = ['Hızlı işlemler', 'Sayfalar', 'Envanter']

export function CommandPalette(props: CommandPaletteProps) {
  const { open, onClose } = props
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const pressedOutsideRef = useRef(false)
  const titleId = useId()
  const listId = useId()

  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  const uygulamalar = useUygulamalar()
  const allEntries = useMemo(
    () => buildCommandEntries({
      staff: props.staff,
      theme: props.theme,
      items: props.items,
      locations: props.locations,
      currentView: props.currentView,
      onNavigate: props.onNavigate,
      onOpenApp: props.onOpenApp,
      uygulamalar,
      onSelectInventoryItem: props.onSelectInventoryItem,
      onToggleTheme: props.onToggleTheme,
      onOpenChat: props.onOpenChat,
      onOpenHelp: props.onOpenHelp,
      onNewNote: props.onNewNote,
    }),
    [
      props.staff,
      props.theme,
      props.items,
      props.locations,
      props.currentView,
      props.onNavigate,
      props.onOpenApp,
      uygulamalar,
      props.onSelectInventoryItem,
      props.onToggleTheme,
      props.onOpenChat,
      props.onOpenHelp,
      props.onNewNote,
    ],
  )

  const results = useMemo(
    () => filterCommandEntries(allEntries, query),
    [allEntries, query],
  )

  const { groupedResults, flatOrdered } = useMemo(() => {
    const groups: Array<{ name: CommandGroupName; rows: Array<{ entry: CommandEntry; index: number }> }> = []
    const flat: CommandEntry[] = []
    for (const groupName of GROUP_ORDER) {
      const itemsInGroup = results.filter((e) => e.group === groupName)
      if (itemsInGroup.length === 0) continue
      const rows = itemsInGroup.map((entry) => {
        const index = flat.length
        flat.push(entry)
        return { entry, index }
      })
      groups.push({ name: groupName, rows })
    }
    return { groupedResults: groups, flatOrdered: flat }
  }, [results])

  useEffect(() => {
    const dlg = dialogRef.current
    if (!dlg) return
    if (open) {
      setQuery('')
      setActiveIndex(0)
      if (!dlg.open) {
        dlg.showModal()
      }
      window.setTimeout(() => inputRef.current?.focus(), 0)
    } else if (dlg.open) {
      dlg.close()
    }
  }, [open])

  useEffect(() => {
    setActiveIndex(0)
  }, [query])

  useEffect(() => {
    if (!open) return
    const activeBtn = dialogRef.current?.querySelector<HTMLElement>(`[data-cmdk-idx="${activeIndex}"]`)
    activeBtn?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, open])

  function runEntry(entry: CommandEntry) {
    entry.onSelect()
    dialogRef.current?.close()
    onClose()
  }

  function isPointerOutside(clientX: number, clientY: number): boolean {
    const dlg = dialogRef.current
    if (!dlg) return false
    const rect = dlg.getBoundingClientRect()
    return clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom
  }

  function handleKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (flatOrdered.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (prev + 1) % flatOrdered.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) => (prev - 1 + flatOrdered.length) % flatOrdered.length)
    } else if (e.key === 'Home') {
      e.preventDefault()
      setActiveIndex(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      setActiveIndex(flatOrdered.length - 1)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const chosen = flatOrdered[activeIndex]
      if (chosen) runEntry(chosen)
    }
  }

  const activeEntry = flatOrdered[activeIndex]

  return (
    <dialog
      ref={dialogRef}
      className="cmdk-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = ''
        onClose()
      }}
      onPointerDown={(e) => {
        if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return
        pressedOutsideRef.current = isPointerOutside(e.clientX, e.clientY)
      }}
      onPointerUp={(e) => {
        if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return
        if (pressedOutsideRef.current && isPointerOutside(e.clientX, e.clientY)) {
          dialogRef.current?.close()
        }
        pressedOutsideRef.current = false
      }}
    >
      <div className="cmdk-shell">
        <h2 id={titleId} className="sr-only">Hızlı komut paleti</h2>
        <div className="cmdk-search-row">
          <span className="cmdk-search-icon" aria-hidden="true"><Icon name="search" size={16} /></span>
          <input
            ref={inputRef}
            type="search"
            className="cmdk-input"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={activeEntry ? `${listId}-${activeIndex}` : undefined}
            aria-label={ARAMA}
            placeholder={ARAMA}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            autoFocus
          />
          <button
            type="button"
            className="cmdk-close"
            onClick={() => dialogRef.current?.close()}
            aria-label="Komut paletini kapat"
          >
            Kapat
          </button>
        </div>

        <div id={listId} className="cmdk-list" role="listbox" aria-label="Arama sonuçları">
          {groupedResults.length === 0 ? (
            <p className="cmdk-empty">
              “{query}” için sonuç bulunamadı. {STOK_SITESI ? 'Başka bir ürün, raf kodu veya sayfa adı dene.' : 'Başka bir sayfa adı dene.'}
            </p>
          ) : (
            groupedResults.map((group) => (
              <div className="cmdk-group" key={group.name} role="group" aria-label={group.name}>
                <p className="cmdk-group-label">{group.name}</p>
                {group.rows.map(({ entry, index }) => {
                  const selected = index === activeIndex
                  return (
                    <button
                      key={entry.id}
                      id={`${listId}-${index}`}
                      data-cmdk-idx={index}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`cmdk-item${selected ? ' is-active' : ''}`}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => runEntry(entry)}
                    >
                      <span className="cmdk-item-icon" aria-hidden="true"><Icon name={entry.icon} size={16} /></span>
                      <span className="cmdk-item-text">
                        <strong>{entry.title}</strong>
                        <small>{entry.subtitle}</small>
                      </span>
                      {entry.badge && <em className="cmdk-item-badge">{entry.badge}</em>}
                    </button>
                  )
                })}
              </div>
            ))
          )}
        </div>

        <footer className="cmdk-footer" aria-hidden="true">
          <span><kbd>↑↓</kbd> Gezin</span>
          <span><kbd>↵</kbd> Aç</span>
          <span><kbd>Esc</kbd> Kapat</span>
        </footer>
      </div>
    </dialog>
  )
}
