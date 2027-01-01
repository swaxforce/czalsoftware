export type Tema = 'light' | 'dark'

/**
 * Kişinin SEÇTİĞİ tema; seçmediyse null. Ziyaretçi sitesi o zaman açık,
 * panel koyu (kulüp teması) başlar. Eski `theme` kaydına panel her açılışta
 * "dark" yazıyordu, yani yalnız "light" gerçekten bir seçimdi.
 * index.html'deki ilk boyama kodu aynı kuralı uygular.
 */
export function kayitliTema(): Tema | null {
  try {
    const t = localStorage.getItem('tema')
    if (t === 'light' || t === 'dark') return t
    return localStorage.getItem('theme') === 'light' ? 'light' : null
  } catch {
    return null
  }
}

export function temaKaydet(tema: Tema) {
  try {
    localStorage.setItem('tema', tema)
  } catch {
    // Gizli mod: seçim bu ziyaretle sınırlı kalır.
  }
}

export const tersTema = (tema: Tema): Tema => (tema === 'light' ? 'dark' : 'light')
