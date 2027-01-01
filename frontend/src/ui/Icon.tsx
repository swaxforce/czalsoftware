import { HugeiconsIcon } from '@hugeicons/react'
import {
  Add01Icon, Alert02Icon, Archive02Icon, ArrowDataTransferHorizontalIcon, ArrowDown01Icon,
  ArrowRight01Icon, Calendar03Icon, Cancel01Icon, CheckmarkCircle02Icon, Clock01Icon,
  Coffee02Icon, CubeIcon, DashboardSquare01Icon, Download04Icon, Globe02Icon, IdIcon,
  InboxIcon, KeyboardIcon, Location01Icon, LockIcon, Logout03Icon, Megaphone01Icon,
  Menu01Icon, Message01Icon, Moon02Icon, Note01Icon, Notification03Icon, PackageIcon,
  PrinterIcon, QrCodeIcon, RefreshIcon, Search01Icon, Settings02Icon, SidebarLeft01Icon,
  SourceCodeIcon, Sun03Icon, Tag01Icon, TaskDaily01Icon, UserCircleIcon, UserGroupIcon,
  UserMultipleIcon, ViewIcon, ViewOffIcon, Wrench01Icon, Delete02Icon, PencilEdit02Icon, Pin02Icon,
  SentIcon, Attachment01Icon, ComputerIcon, CpuIcon, MinusSignIcon, Robot01Icon, ArrowTurnBackwardIcon,
  AlarmClockIcon, EraserIcon, MoreHorizontalIcon,
} from '@hugeicons/core-free-icons'

/**
 * Tek ikon kaynağı (Hugeicons, zaten bağımlılıkta vardı).
 *
 * Neden? Arayüz eskiden emoji kullanıyordu: her işletim sisteminde farklı
 * çizilir, renkleri temayla uyuşmaz ve satır yüksekliğini bozar. Tüm ikonlar
 * artık aynı çizgi kalınlığında, `currentColor` ile temaya uyar.
 */
const ICONS = {
  add: Add01Icon,
  alert: Alert02Icon,
  archive: Archive02Icon,
  transfer: ArrowDataTransferHorizontalIcon,
  chevronDown: ArrowDown01Icon,
  chevronRight: ArrowRight01Icon,
  calendar: Calendar03Icon,
  close: Cancel01Icon,
  check: CheckmarkCircle02Icon,
  clock: Clock01Icon,
  away: Coffee02Icon,
  cube: CubeIcon,
  dashboard: DashboardSquare01Icon,
  download: Download04Icon,
  globe: Globe02Icon,
  id: IdIcon,
  inbox: InboxIcon,
  keyboard: KeyboardIcon,
  location: Location01Icon,
  lock: LockIcon,
  logout: Logout03Icon,
  megaphone: Megaphone01Icon,
  menu: Menu01Icon,
  chat: Message01Icon,
  moon: Moon02Icon,
  note: Note01Icon,
  bell: Notification03Icon,
  package: PackageIcon,
  printer: PrinterIcon,
  qr: QrCodeIcon,
  refresh: RefreshIcon,
  search: Search01Icon,
  settings: Settings02Icon,
  sidebar: SidebarLeft01Icon,
  code: SourceCodeIcon,
  sun: Sun03Icon,
  tag: Tag01Icon,
  tasks: TaskDaily01Icon,
  user: UserCircleIcon,
  team: UserGroupIcon,
  members: UserMultipleIcon,
  view: ViewIcon,
  viewOff: ViewOffIcon,
  wrench: Wrench01Icon,
  trash: Delete02Icon,
  edit: PencilEdit02Icon,
  pin: Pin02Icon,
  send: SentIcon,
  attach: Attachment01Icon,
  computer: ComputerIcon,
  cpu: CpuIcon,
  minus: MinusSignIcon,
  robot: Robot01Icon,
  undo: ArrowTurnBackwardIcon,
  alarm: AlarmClockIcon,
  eraser: EraserIcon,
  more: MoreHorizontalIcon,
} as const

export type IconName = keyof typeof ICONS

export function Icon({ name, size = 16, className = '' }: { name: IconName; size?: number; className?: string }) {
  return (
    <HugeiconsIcon
      icon={ICONS[name]}
      size={size}
      strokeWidth={1.75}
      className={`icon icon-${name}${className ? ` ${className}` : ''}`}
      aria-hidden="true"
    />
  )
}
