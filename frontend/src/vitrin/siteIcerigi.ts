import { useEffect, useSyncExternalStore } from 'react'
import { API_BASE } from '../api'
import { driveThumbnailUrl } from '../imageUrl'
import { BASLANGIC_ICERIGI } from './icerik'

/** Panelden kaydedilmiş bölümler: `{ sponsors: { data, version } }`. */
export type Kayitlar = Record<string, { data: any; version: number }>

const ANAHTAR = 'site-icerigi'
const YUKLENEN = '/api/v1/site-content/images/'

/** Yüklenen görsellerin adresi API sunucusuna tamamlanır, Drive bağlantısı görsele çevrilir. */
export function gorselAdresi(src: string): string {
  return src.startsWith(YUKLENEN) ? `${API_BASE}${src.slice('/api/v1'.length)}` : driveThumbnailUrl(src)
}

function adresleriCoz(deger: any): any {
  if (Array.isArray(deger)) return deger.map(adresleriCoz)
  if (!deger || typeof deger !== 'object') return deger
  return Object.fromEntries(
    Object.entries(deger).map(([ad, v]) => [
      ad,
      typeof v === 'string' && ['src', 'logo', 'photo'].includes(ad) ? gorselAdresi(v) : adresleriCoz(v),
    ]),
  )
}

/** Kaydedilmiş bölüm varsa o, yoksa başlangıç içeriği. */
export function icerikBirlestir(kayitlar: Kayitlar): any {
  return Object.fromEntries(
    Object.entries(BASLANGIC_ICERIGI).map(([ad, baslangic]) => [ad, adresleriCoz(kayitlar[ad]?.data ?? baslangic)]),
  )
}

/** Aydınlatma metni yayında mı? (Kapalıyken hiçbir yerde bağlantısı çıkmaz.) */
export const metinYayinda = (icerik: any) => icerik.privacy.published && icerik.privacy.sections.length > 0

const baslangic = icerikBirlestir({})
let icerik = baslangic
let yuklendi = false
const dinleyenler = new Set<() => void>()

function uygula(kayitlar: Kayitlar) {
  try {
    icerik = icerikBirlestir(kayitlar)
  } catch {
    icerik = baslangic
  }
  dinleyenler.forEach((f) => f())
}

/** Sunucudaki içeriği çeker; erişilemezse ekrandaki içerik olduğu gibi kalır. */
export async function siteIceriginiYenile() {
  try {
    const yanit = await fetch(`${API_BASE}/site-content`)
    if (!yanit.ok) return
    const kayitlar: Kayitlar = await yanit.json()
    uygula(kayitlar)
    localStorage.setItem(ANAHTAR, JSON.stringify(kayitlar))
  } catch {
    // Sunucu uyanıyor olabilir; ziyaretçi son bilinen içeriği görür.
  }
}

/**
 * Sitenin güncel içeriği. Son görülen içerik tarayıcıda saklanır: sonraki
 * ziyarette sayfa sunucuyu beklemeden doğru hâliyle açılır.
 */
export function useSiteIcerigi(): any {
  useEffect(() => {
    if (yuklendi) return
    yuklendi = true
    try {
      const son = localStorage.getItem(ANAHTAR)
      if (son) uygula(JSON.parse(son))
    } catch {
      // Bozuk ya da kapalı depolama: başlangıç içeriği kalır.
    }
    void siteIceriginiYenile()
  }, [])
  return useSyncExternalStore(
    (f) => {
      dinleyenler.add(f)
      return () => dinleyenler.delete(f)
    },
    () => icerik,
    () => baslangic,
  )
}
