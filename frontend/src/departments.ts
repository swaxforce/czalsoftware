/**
 * Kulüp bölümleri — yazılım / mekanik / karışık / diğer.
 *
 * Neden seçmeli? Kullanıcı "bölüm kısmına yazmalı değil seçmeli yapsana"
 * dedi: serbest metin ("Yazılım ekibi", "yazılım", "YAZILIM") aynı bölümün
 * üç ayrı yazımı oluyordu; filigran ve listeler tutarsız kalıyordu.
 *
 * Depolama: YENİ KOLON AÇILMADI — mevcut `team_role` alanı kullanılır.
 * Böylece migration gerekmez ve eski serbest metinler kaybolmaz
 * (`departmentSelectOptions` onları "(kayıtlı)" etiketiyle korur).
 */
export type DepartmentCode = 'yazilim' | 'mekanik' | 'karisik' | 'diger'
export const DEPARTMENT_OPTIONS: { value: DepartmentCode; label: string; hint: string }[] = [
  { value: 'yazilim', label: '💻 Yazılım', hint: 'Kod, web/uygulama, robotik yazılımı' },
  { value: 'mekanik', label: '🔧 Mekanik', hint: 'Atölye, montaj, tamir, üretim' },
  { value: 'karisik', label: '🧩 Karışık', hint: 'Hem yazılım hem mekanik işlere bakıyorum' },
  { value: 'diger', label: '✳️ Diğer', hint: 'Tasarım, tanıtım, organizasyon vb.' },
]
const LABELS: Record<DepartmentCode, string> = {
  yazilim: 'Yazılım',
  mekanik: 'Mekanik',
  karisik: 'Karışık',
  diger: 'Diğer',
}
/** Eski serbest metni koda çeviren anahtar kelimeler (Türkçe küçük harf). */
const KEYWORDS: Record<Exclude<DepartmentCode, 'diger'>, string[]> = {
  // "karışık" önce kontrol edilir: "hem yazılım hem mekanik" gibi metinler
  // içinde diğer iki anahtar da geçebiliyor.
  karisik: ['karışık', 'karisik', 'hibrit', 'hem yazılım hem mekanik'],
  yazilim: ['yazılım', 'yazilim', 'kod', 'code', 'software', 'web', 'program', 'dev'],
  mekanik: ['mekanik', 'mekan', 'atölye', 'atolye', 'montaj', 'tamir', 'donanım', 'donanim', 'üretim', 'uretim'],
}
/**
 * Serbest metni ya da kodu normalize eder.
 * Tanınmayan metinde (ör. "Başkan") `null` döner: filigran o zaman
 * sayfaya göre seçilir, kullanıcıya yanlış motif gösterilmez.
 */
export function normalizeDepartment(raw?: string | null): DepartmentCode | null {
  const v = (raw ?? '').trim().toLocaleLowerCase('tr-TR')
  if (!v) return null
  if ((LABELS as Record<string, string>)[v]) return v as DepartmentCode
  for (const code of ['karisik', 'yazilim', 'mekanik'] as const) {
    if (KEYWORDS[code].some((k) => v.includes(k))) return code
  }
  if (v === 'diger' || v === 'diğer') return 'diger'
  return null
}
/** Görüntülenecek etiket: tanınan kod → "Yazılım"; serbest metin → olduğu gibi. */
export function departmentLabel(raw?: string | null): string {
  const code = normalizeDepartment(raw)
  if (code) return LABELS[code]
  return (raw ?? '').trim()
}
/** Bölüm listesi sırası (rozet/sayaç gösterimlerinde). */
export const DEPARTMENT_ORDER: DepartmentCode[] = ['yazilim', 'mekanik', 'karisik', 'diger']
/**
 * `<select>` seçenekleri.
 *
 * Eldeki değer tanınmıyorsa (eski serbest metin: "Başkan", "Yazılım ekibi")
 * listenin BAŞINA eklenir; böylece select boş görünmez ve kullanıcı kaydettiğinde
 * mevcut değeri kazara silmez.
 */
export function departmentSelectOptions(current?: string | null): { value: string; label: string }[] {
  const known = DEPARTMENT_OPTIONS.map((o) => ({ value: o.value as string, label: o.label }))
  const cur = (current ?? '').trim()
  if (!cur) return known
  const code = normalizeDepartment(cur)
  if (code === cur) return known
  return [{ value: cur, label: `${departmentLabel(cur)} (kayıtlı)` }, ...known]
}
