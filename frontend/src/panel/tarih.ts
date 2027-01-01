/** Ekranlarda ortak tarih yardımcıları (yerel saatle, gün bazında). */

export const gunAnahtari = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** "2026-05-04" yerel gece yarısı sayılır; `new Date` onu UTC sayıp günü kaydırırdı. */
export const tariheCevir = (s: string) => new Date(s.length === 10 ? `${s}T00:00` : s)

/** İki tarih arasında kaç takvim günü var (saat farkı sonucu değiştirmez). */
export const gunFarki = (hedef: Date, simdi: Date) =>
  Math.round((tariheCevir(gunAnahtari(hedef)).getTime() - tariheCevir(gunAnahtari(simdi)).getTime()) / 864e5)

/** "Bugün", "Yarın", "Dün" ya da "14 Mayıs". */
export function gunEtiketi(s: string, simdi: Date): string {
  const d = tariheCevir(s)
  if (Number.isNaN(d.getTime())) return s
  const fark = gunFarki(d, simdi)
  if (fark === 0) return 'Bugün'
  if (fark === 1) return 'Yarın'
  if (fark === -1) return 'Dün'
  return d.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    ...(d.getFullYear() === simdi.getFullYear() ? {} : { year: 'numeric' }),
  })
}

export function selamla(saat: number): string {
  if (saat >= 5 && saat < 11) return 'Günaydın'
  return saat >= 11 && saat < 18 ? 'İyi günler' : 'İyi akşamlar'
}

export const uzunGun = (d: Date) =>
  d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })
