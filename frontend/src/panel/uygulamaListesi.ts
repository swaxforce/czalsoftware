import type { View } from '../Sidebar'
import { useSiteIcerigi } from '../vitrin/siteIcerigi'
import type { IconName } from '../ui/Icon'

export type Uygulama = {
  id: string
  ad: string
  /** Ne işe yarar? Tek satır. */
  is: string
  simge: IconName
  gorsel?: string
  /** Nasıl açılır: tam ekran simülatör, panel sayfası, yeni sekme, Kuzgun kurulumu ya da henüz hazır değil. */
  ac: { tur: 'simulator' } | { tur: 'indir' } | { tur: 'web'; adres: string } | { tur: 'sayfa'; view: View } | { tur: 'hazirlaniyor' }
}

export const KUZGUN: Uygulama = {
  id: 'kuzgun-windows',
  ad: 'Kuzgun',
  is: 'Kulübün görev takip uygulaması. Windows için indir.',
  simge: 'tasks',
  ac: { tur: 'indir' },
}

export const UYGULAMALAR: Uygulama[] = [
  {
    id: 'sim',
    ad: 'MEB Robot simülatörü',
    is: 'Arduino kodunu sanal sahada dene.',
    simge: 'robot',
    gorsel: 'vitrin/simulator.webp',
    ac: {
      tur: 'simulator',
    },
  },
  {
    id: 'arena',
    ad: 'Kod Arena',
    is: 'Günün bulmacasını çöz, sıralamada yüksel.',
    simge: 'keyboard',
    gorsel: 'vitrin/rover.webp',
    ac: {
      tur: 'sayfa',
      view: 'arena',
    },
  },
  KUZGUN,
  {
    id: 'oda',
    ad: 'Robotik Odası',
    is: 'Odanın planına bak, kapı uygulamasını dene.',
    simge: 'computer',
    gorsel: 'vitrin/circuit.webp',
    ac: {
      tur: 'sayfa',
      view: 'room',
    },
  },
  {
    id: 'vitrin',
    ad: '3B vitrin',
    is: 'Araba modelini döndür ve incele.',
    simge: 'cube',
    gorsel: 'vitrin/arm.webp',
    ac: {
      tur: 'sayfa',
      view: 'showroom',
    },
  },
  {
    id: 'kod',
    ad: 'Kod arşivi',
    is: 'Kulüp depolarını aç, kopyala, geliştir.',
    simge: 'code',
    gorsel: 'vitrin/circuit.webp',
    ac: {
      tur: 'sayfa',
      view: 'code',
    },
  },
  {
    id: 'belgeler',
    ad: 'Belgeler',
    is: 'Kulübün belgelerini bul, oku, indir.',
    simge: 'archive',
    ac: {
      tur: 'hazirlaniyor',
    },
  },
  {
    id: 'kuzgun',
    ad: 'Kuzgun AI',
    is: 'Kulübün sesli asistanına yazarak soru sor.',
    simge: 'chat',
    ac: {
      tur: 'hazirlaniyor',
    },
  },
  {
    id: 'soru-kurulu',
    ad: 'Soru Kurulu',
    is: 'Yapay zekâ ile hazırlanan matematik sorularını incele.',
    simge: 'note',
    ac: {
      tur: 'hazirlaniyor',
    },
  },
]

/** Panelden kapatılan Kuzgun indirmesi listelerde de görünmez. */
/** Kuzgun satırı: web adresi yazılıysa yeni sekmede açılır, yoksa iner. Kapalıysa null. */
export function useKuzgun(): Uygulama | null {
  const { show, web } = useSiteIcerigi().kuzgun
  if (!show) return null
  return web ? { ...KUZGUN, is: 'Kulübün görev takip uygulaması. Yeni sekmede açılır.', ac: { tur: 'web', adres: web } } : KUZGUN
}

export function useUygulamalar(): Uygulama[] {
  const kuzgun = useKuzgun()
  return UYGULAMALAR.flatMap((u) => (u.id === KUZGUN.id ? (kuzgun ?? []) : u))
}

export const SON_UYGULAMA_ANAHTARI = 'czal-son-uygulamalar'

export const uygulamaBul = (id: string): Uygulama | undefined =>
  UYGULAMALAR.find((u) => u.id === id && u.ac.tur !== 'hazirlaniyor')

/** En son açılan uygulamalar, yeniden eskiye (bu tarayıcıda saklanır). */
export function sonUygulamalar(): Uygulama[] {
  try {
    const kayit = JSON.parse(localStorage.getItem(SON_UYGULAMA_ANAHTARI) ?? '[]')
    return Array.isArray(kayit) ? kayit.map(uygulamaBul).filter((u): u is Uygulama => u !== undefined) : []
  } catch {
    return []
  }
}

export function uygulamaAcildi(id: string) {
  try {
    const sira = [id, ...sonUygulamalar().map((u) => u.id).filter((u) => u !== id)].slice(0, 4)
    localStorage.setItem(SON_UYGULAMA_ANAHTARI, JSON.stringify(sira))
  } catch { /* gizli mod: sıra hatırlanmaz */ }
}
