import { STOK_SITE_URL } from './site'
import type { Item } from './Pages'

/**
 * Stok etiketi: stok sitesindeki ürünün adresi. Telefonun kendi kamerası da
 * açabilir. Adres yalnız ürünü gösterir, açılması stoğu değiştirmez.
 */
export const urunAdresi = (id: number, site: string = STOK_SITE_URL) => `${site}/#urun/${id}`

export type OkunanKod = { id: number } | { eski: string; ad: string }

const sayfaKoku = () => (typeof window === 'undefined' ? '' : window.location.href.split('#')[0].replace(/\/+$/, ''))

/** `#urun/12` adresindeki ürün numarası. */
export function adrestekiUrun(hash: string): number | null {
  const ad = hash.match(/^#urun\/(\d{1,9})$/)?.[1]
  return ad && Number(ad) > 0 ? Number(ad) : null
}

/** Kameranın okuduğu metin; bizim etiketimiz değilse null. */
export function koduCoz(metin: string, kok: string = sayfaKoku()): OkunanKod | null {
  const temiz = metin.trim()
  // Yeni etiketten önce basılanlar: KLUP|seri-no-ya-da-id|ad
  const eski = temiz.match(/^KLUP\|([^|]+)\|(.*)$/s)
  if (eski) return { eski: eski[1].trim(), ad: eski[2].trim() }
  const yer = temiz.indexOf('#')
  if (yer < 0) return null
  const taban = temiz.slice(0, yer).replace(/\/+$/, '')
  if (taban !== STOK_SITE_URL && taban !== kok) return null
  const id = adrestekiUrun(temiz.slice(yer))
  return id ? { id } : null
}

/** Okunan kodun ürün numarası; eski etikette ürün listesinden bulunur. */
export function kodunUrunu(kod: OkunanKod, items: Item[]): number | null {
  if ('id' in kod) return kod.id
  const seri = items.find((i) => i.serial_number === kod.eski)
  if (seri) return seri.id
  // Seri numarası olmayan ürüne id basılıyordu; ad da tutmalı ki başka ürün açılmasın.
  return items.find((i) => String(i.id) === kod.eski && i.name === kod.ad)?.id ?? null
}

/** Her onaya bir anahtar: aynı onay iki kez giderse sunucu stoğu bir kez düşürür. */
export function islemAnahtari(): string {
  const parca = new Uint8Array(16)
  crypto.getRandomValues(parca)
  return `qr-${Array.from(parca, (b) => b.toString(16).padStart(2, '0')).join('')}`
}
