import { useMemo } from 'react'
import { normalizeDepartment, type DepartmentCode } from '../departments'
import './SectionWatermark.css'
/**
 * BÖLÜME GÖRE ANİMASYONLU FİLİGRAN
 * ────────────────────────────────
 * Kullanıcı isteği: "seçtiği bölüme göre yazılım, mekanik gibi şeylerde ona
 * uygun bir filigran olsun animasyonlu".
 *
 * Yaklaşım: her görünüm (`view`) için konusuna uygun TEK bir çizgisel SVG
 * sembol seçilir. Sembol sayfanın arka planında çok düşük opaklıkta, yavaşça
 * süzülen/dönen bir filigran olarak durur. Metni asla kapatmaz, tıklamayı
 * engellemez (`pointer-events: none`).
 *
 * Neden ayrı bileşen? JSX'in içine gömülseydi 14 farklı `<svg>` bloğu her
 * render'da yeniden çizilirdi; burada tek bir `<svg>` ve `useMemo`'lanmış
 * `path` listesi var.
 */
/** Görünüm → filigran sembolü. Semboller 24x24 kutuda çizgisel olarak yazıldı. */
const GLYPHS: Record<string, { label: string; paths: string[] }> = {
  // Panel özeti: nabız/gösterge — uygulamanın kalbi
  overview: {
    label: 'panel özeti',
    paths: ['M3 12h4l3-8 4 16 3-8h4', 'M2 20h20'],
  },
  // Devam et: saat — nerede kaldığın
  resume: {
    label: 'devam et',
    paths: ['M12 7v5l3 2', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18'],
  },
  // Stok: kutu + raf
  inventory: {
    label: 'stok listesi',
    paths: ['M3 7l9-4 9 4-9 4-9-4z', 'M3 7v10l9 4 9-4V7', 'M12 11v10'],
  },
  // Ödünç: karşılıklı oklar
  loans: {
    label: 'ödünç',
    paths: ['M4 8h13l-3-3', 'M20 16H7l3 3'],
  },
  // Bakım: mekanik dişli — "mekanik" temasının simgesi
  maintenance: {
    label: 'bakım',
    paths: [
      'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
      'M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1',
    ],
  },
  // Yerleşim: konum iğnesi
  map: {
    label: 'yerleşim',
    paths: ['M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z', 'M12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z'],
  },
  // Duyurular: megafon
  club: {
    label: 'duyurular',
    paths: ['M4 10v4h3l7 4V6l-7 4H4z', 'M17 8.5a5 5 0 0 1 0 7', 'M6 14v4'],
  },
  // Görev panosu: kanban sütunları
  board: {
    label: 'görevler',
    paths: ['M4 4h4v16H4z', 'M10 4h4v10h-4z', 'M16 4h4v13h-4z'],
  },
  // Planlar: takvim
  plans: {
    label: 'takvim',
    paths: ['M4 6h16v15H4z', 'M4 10h16', 'M8 3v4M16 3v4', 'M8 14h3M13 14h3'],
  },
  // Notlar: defter + kalem
  notes: {
    label: 'notlar',
    paths: ['M5 3h11l4 4v14H5z', 'M9 8h7M9 12h7M9 16h4', 'M16 3v4h4'],
  },
  // Kod arşivi: açık klasör — "yazılım" bölümünün kendi motifi
  code: {
    label: 'kod arşivi',
    paths: ['M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z', 'M9 13l2.5 2.5L16 11'],
  },
  // Vitrin (3B): küp — three.js sahnesi / model kabı
  showroom: {
    label: 'vitrin',
    paths: ['M12 2 3 7v10l9 5 9-5V7l-9-5z', 'M3 7l9 5 9-5', 'M12 12v10'],
  },
  // Üyeler: rozet
  members: {
    label: 'üyeler',
    paths: ['M12 3l8 3v6c0 4.6-3.3 7.9-8 9-4.7-1.1-8-4.4-8-9V6l8-3z', 'M9 12l2 2 4-4'],
  },
  // Ekip rehberi: insanlar
  team: {
    label: 'ekip rehberi',
    paths: ['M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M3 20a6 6 0 0 1 12 0', 'M16 11a3 3 0 0 0 0-6', 'M17 20h4a5 5 0 0 0-3-4.5'],
  },
  // Yönetim: ayar dişlisi
  admin: {
    label: 'yönetim',
    paths: ['M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4'],
  },
  // Hesabım: kullanıcı + dişli
  settings: {
    label: 'hesabım',
    paths: ['M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', 'M4.5 21a7.5 7.5 0 0 1 15 0'],
  },
}
/** Görünüm bilinmiyorsa (ileride eklenen bir sayfa) genel yazılım sembolü. */
const FALLBACK = {
  label: 'yazılım',
  paths: ['M9 8l-5 4 5 4', 'M15 8l5 4-5 4', 'M13 5l-2 14'],
}
/**
 * BÖLÜM → filigran sembolü.
 *
 * Kullanıcı isteği: "bölüm kısmına yazmalı değil seçmeli yapsana; yazılım,
 * mekanik, karışık ... ona göre olsun filigran". Yani filigran artık yalnızca
 * SAYFAYA göre değil, kişinin KENDİ BÖLÜMÜNE göre de seçilebiliyor:
 * bölüm tanınıyorsa (yazılım/mekanik/karışık/diğer) her sayfada o bölümün
 * motifi görünür; tanınmıyorsa (ör. "Başkan") aşağıdaki sayfa motiflerine düşer.
 */
const DEPARTMENT_GLYPHS: Record<DepartmentCode, { label: string; paths: string[] }> = {
  // Yazılım: kod parantezleri + imleç
  yazilim: { label: 'yazılım bölümü', paths: ['M9 8l-5 4 5 4', 'M15 8l5 4-5 4', 'M13 5l-2 14'] },
  // Mekanik: dişli + çevresel dişler
  mekanik: {
    label: 'mekanik bölümü',
    paths: [
      'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
      'M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1',
    ],
  },
  // Karışık: hem dişli hem kod parantezi — iki işi birlikte yapanın motifi
  karisik: {
    label: 'karışık bölüm',
    paths: [
      'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
      'M12 2v3M12 19v3M2 12h3M19 12h3',
      'M8.5 14.5L6 12l2.5-2.5',
      'M15.5 9.5L18 12l-2.5 2.5',
    ],
  },
  // Diğer: pusula yıldızı (tasarım / organizasyon işleri)
  diger: {
    label: 'diğer bölüm',
    paths: ['M12 3l2.3 6.2L20.5 12l-6.2 2.3L12 21l-2.3-6.7L3.5 12l6.2-2.8z'],
  },
}
export default function SectionWatermark({ view, dept }: { view: string; dept?: string | null }) {
  // Kişinin bölümü tanınıyorsa bölüm motifi, değilse sayfaya özel motif.
  const code = useMemo(() => normalizeDepartment(dept), [dept])
  const glyph = useMemo(
    () => (code ? DEPARTMENT_GLYPHS[code] : GLYPHS[view] ?? FALLBACK),
    [code, view],
  )
  // Motif değişince düğüm yeniden kurulsun (giriş animasyonu tekrar oynar).
  const artKey = `${view}:${code ?? ''}`
  return (
    /* `key={view}` sayfa değiştikçe bu düğümü yeniden kurar; CSS'teki
       `.section-watermark` giriş animasyonu (pageEnter) böyle her sayfada
       yeniden tetiklenir. Ayrı bir sarmalayıcı eklemeye gerek kalmaz. */
    <div className="section-watermark" aria-hidden="true" key={artKey}>
      <svg
        className="section-watermark__art"
        viewBox="0 0 24 24"
        fill="none"
        preserveAspectRatio="xMidYMid meet"
      >
        <title>{glyph.label}</title>
        {/* Kılıf halkası: merkezde yavaş dönen ince çember. */}
        <circle className="section-watermark__ring" cx="12" cy="12" r="11" />
        <circle className="section-watermark__ring section-watermark__ring--2" cx="12" cy="12" r="8.2" />
        {/* Ana sembol: yumuşak süzülme hareketi. */}
        <g className="section-watermark__glyph">
          {glyph.paths.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
      </svg>
    </div>
  )
}
/** Testler/harici kullanım için sembol eşlemesini dışa aç. */
export const watermarkGlyphs = GLYPHS
/** Testler/harici kullanım için bölüm motifleri. */
export const departmentGlyphs = DEPARTMENT_GLYPHS