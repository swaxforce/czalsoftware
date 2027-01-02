/**
 * Girişsiz ziyaretçi "Giriş yap, indir"e bastı: girişten sonra indirme
 * kendiliğinden başlasın diye istek bu sekmede hatırlanır.
 */
const ANAHTAR = 'kuzgun-indir'

export function kuzgunIste() {
  try { sessionStorage.setItem(ANAHTAR, '1') } catch { /* gizli mod: üye düğmeye yeniden basar */ }
}

export function kuzgunVazgec() {
  try { sessionStorage.removeItem(ANAHTAR) } catch { /* saklanan bir şey yok */ }
}

/** İstek var mı? Bir kez okunur: aynı indirme ikinci kez başlamaz. */
export function kuzgunIstendi(): boolean {
  try {
    const var_ = sessionStorage.getItem(ANAHTAR) === '1'
    sessionStorage.removeItem(ANAHTAR)
    return var_
  } catch {
    return false
  }
}
