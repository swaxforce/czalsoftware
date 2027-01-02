import { PROJE_TURLERI } from './projeTurleri'
import { durumlar } from '../vitrin/icerik'

/**
 * Site içeriği düzenleyicisinin alan tanımları. Alan adları ve sınırlar
 * sunucudaki şemayla (backend/app/schemas/site_content.py) aynıdır; asıl
 * denetim sunucudadır, buradaki yalnız hatayı erkenden gösterir.
 */
export type Alan = {
  ad: string
  etiket: string
  tur:
    | 'yazi' // tek satır
    | 'metin' // çok satır
    | 'adres' // https bağlantısı
    | 'resim' // görsel adresi (yalnız src)
    | 'gorsel' // açıklamasıyla görsel
    | 'secim'
    | 'evet'
    | 'satirlar' // her satır bir kayıt
    | 'paragraflar' // boş satırla ayrılan yazılar
    | 'ciftler' // "Ad: değer" satırları
    | 'liste' // iç içe kayıtlar
    | 'grup' // tek iç kayıt
  zorunlu?: boolean
  ipucu?: string
  enCok?: number
  secenekler?: Record<string, string>
  alanlar?: Alan[]
  /** Liste için: "+ Bölüm ekle" düğmesindeki ad. */
  oge?: string
}

export type Bolum = {
  ad: string
  baslik: string
  aciklama: string
  tekil?: boolean
  alanlar: Alan[]
  /** Liste için: satır başlığı olan alan ve ekleme düğmesindeki ad. */
  satir?: string
  altSatir?: string
  oge?: string
  /** Kimliği başlıktan üretilen listeler (sitedeki sayfa adresi olur). */
  kimlik?: boolean
  yeni?: Record<string, any>
}

const yazi = (ad: string, etiket: string, ek: Partial<Alan> = {}): Alan => ({ ad, etiket, tur: 'yazi', enCok: 160, ...ek })
const metin = (ad: string, etiket: string, ek: Partial<Alan> = {}): Alan => ({ ad, etiket, tur: 'metin', enCok: 500, ...ek })
const Z = { zorunlu: true }
const IZIN = 'Kişinin, 18 yaşından küçükse velisinin de izni olmalı.'

const BAGLANTI_GRUBU: Alan[] = [
  yazi('label', 'Düğme yazısı', Z),
  { ad: 'href', etiket: 'Bağlantı', tur: 'adres', zorunlu: true },
]
const BOLUMLER_LISTESI: Alan = {
  ad: 'sections', etiket: 'Başlıklı bölümler', tur: 'liste', oge: 'Bölüm', alanlar: [
    yazi('title', 'Başlık', Z),
    { ad: 'text', etiket: 'Yazı', tur: 'paragraflar', enCok: 3000 },
    { ad: 'rows', etiket: 'Bilgi satırları', tur: 'ciftler', ipucu: 'Her satıra “Ad: değer” yaz.', enCok: 500 },
    { ad: 'image', etiket: 'Görsel', tur: 'gorsel' },
  ],
}

export const SITE_BOLUMLERI: Bolum[] = [
  {
    ad: 'sponsors', baslik: 'Sponsorlar', oge: 'Sponsor', satir: 'name', altSatir: 'text',
    aciklama: 'Ana sayfada, destek sayfasında ve en altta görünür. Liste boşsa sponsor bölümü sitede hiç çıkmaz.',
    alanlar: [
      yazi('name', 'Ad', Z),
      { ad: 'href', etiket: 'Sitesi', tur: 'adres' },
      metin('text', 'Kısa tanıtım'),
      { ad: 'logo', etiket: 'Logo', tur: 'resim', ipucu: 'Logo yoksa adı yazıyla görünür.' },
    ],
  },
  {
    ad: 'hero', baslik: 'Ana sayfa girişi', tekil: true,
    aciklama: 'Sitenin en üstündeki başlık, tanıtım cümlesi ve ekip fotoğrafı.',
    alanlar: [
      yazi('title', 'Başlık', Z),
      metin('text', 'Tanıtım cümlesi', Z),
      { ad: 'image', etiket: 'Ekip fotoğrafı', tur: 'gorsel', zorunlu: true, ipucu: IZIN },
    ],
  },
  {
    ad: 'club', baslik: 'Ekipler', tekil: true,
    aciklama: '“Kulüpte kimler var?” bölümü.',
    alanlar: [
      metin('text', 'Tanıtım yazısı', { ...Z, enCok: 3000 }),
      { ad: 'teams', etiket: 'Ekipler', tur: 'liste', oge: 'Ekip', alanlar: [
        yazi('name', 'Ad', Z),
        yazi('prefix', 'Adın önündeki söz', { enCok: 40, ipucu: 'İsteğe bağlı: “ve”, “yanlarında” gibi.' }),
        metin('text', 'Ne yapıyor?', Z),
      ] },
    ],
  },
  {
    ad: 'members', baslik: 'Üyeler', oge: 'Üye', satir: 'name', altSatir: 'team',
    aciklama: `İlk kişi eklenince sitede “Ekibimiz” sayfası açılır. ${IZIN}`,
    alanlar: [
      yazi('name', 'Sitede görünecek ad', Z), yazi('team', 'Ekibi', Z), metin('does', 'Kulüpte ne yapıyor?'),
      { ad: 'photo', etiket: 'Fotoğraf', tur: 'resim' },
    ],
  },
  {
    ad: 'alumni', baslik: 'Mezunlar', oge: 'Mezun', satir: 'name', altSatir: 'now',
    aciklama: `İlk kişi eklenince sitede “Mezunlarımız” sayfası açılır. ${IZIN}`,
    alanlar: [
      yazi('name', 'Sitede görünecek ad', Z), yazi('year', 'Mezuniyet yılı', { ...Z, enCok: 4 }),
      metin('now', 'Şimdi ne yapıyor?'), metin('quote', 'Kendi sözü'),
      { ad: 'photo', etiket: 'Fotoğraf', tur: 'resim' },
    ],
  },
  {
    ad: 'projects', baslik: 'Projeler', oge: 'Proje', satir: 'name', altSatir: 'tagline', kimlik: true,
    aciklama: 'Ana sayfada bu sırayla görünür; ilk beşi açık, kalanı “Diğer projeler” altında.',
    yeni: { kind: 'yazilim', status: 'gelistirme', stack: [], public: true },
    alanlar: [
      yazi('name', 'Ad', Z), metin('tagline', 'Tek cümlelik tanıtım', Z),
      metin('visitorDetail', 'Anlatım', { ...Z, enCok: 3000 }),
      { ad: 'kind', etiket: 'Tür', tur: 'secim', secenekler: PROJE_TURLERI, zorunlu: true },
      { ad: 'status', etiket: 'Durum', tur: 'secim', secenekler: durumlar, zorunlu: true },
      { ad: 'public', etiket: 'Sitede herkese göster', tur: 'evet', ipucu: 'Kapalıysa yalnız üyeler panelde görür.' },
      { ad: 'image', etiket: 'Görsel', tur: 'gorsel' },
      { ad: 'stack', etiket: 'Kullandıklarımız', tur: 'satirlar', ipucu: 'Her satıra bir tane.', enCok: 160 },
      { ad: 'how', etiket: 'Nasıl çalışıyor?', tur: 'satirlar', ipucu: 'Her satıra bir adım.', enCok: 500 },
      BOLUMLER_LISTESI,
      metin('now', 'Şu an ne durumda?', { enCok: 3000 }),
      { ad: 'link', etiket: 'Proje bağlantısı', tur: 'grup', alanlar: BAGLANTI_GRUBU },
      { ad: 'watch', etiket: 'Video bağlantısı', tur: 'grup', alanlar: BAGLANTI_GRUBU },
    ],
  },
  {
    ad: 'news', baslik: 'Haberler', oge: 'Haber', satir: 'title', altSatir: 'when', kimlik: true,
    aciklama: 'İlk haber büyük kartta, sonraki dördü listede, kalanı “Diğer haberler” altında görünür.',
    yeni: { tag: 'Etkinlik' },
    alanlar: [
      yazi('title', 'Başlık', Z),
      { ad: 'tag', etiket: 'Tür', tur: 'secim', zorunlu: true, secenekler: {
        Yarışma: 'Yarışma', Etkinlik: 'Etkinlik', Ziyaret: 'Ziyaret', Ürün: 'Ürün', 'Kulüp hayatı': 'Kulüp hayatı',
        Kulüp: 'Kulübü tanıtan yazı',
      } },
      yazi('when', 'Tarih', { ipucu: '“6-8 Mayıs 2026” gibi.' }),
      metin('summary', 'Özet', Z),
      { ad: 'body', etiket: 'Yazı', tur: 'paragraflar', zorunlu: true, enCok: 3000 },
      { ad: 'image', etiket: 'Görsel', tur: 'gorsel' },
      { ad: 'extra', etiket: 'İkinci görsel', tur: 'gorsel' },
      yazi('source', 'Kaynak'),
      { ad: 'href', etiket: 'Haberin bağlantısı', tur: 'adres' },
      { ad: 'watch', etiket: 'Video bağlantısı', tur: 'grup', alanlar: BAGLANTI_GRUBU },
      BOLUMLER_LISTESI,
      { ad: 'ranks', etiket: 'Dereceler', tur: 'satirlar', enCok: 12, ipucu: 'Her satıra bir derece: “6.” gibi.' },
      yazi('ranksNote', 'Derece açıklaması'),
      yazi('leadTitle', 'Büyük karttaki başlık', { ipucu: 'Boşsa haberin başlığı görünür.' }),
      metin('leadText', 'Büyük karttaki yazı', { ipucu: 'Boşsa özet görünür.' }),
    ],
  },
  {
    ad: 'years', baslik: 'Yıllar içinde', oge: 'Yıl', satir: 'year', altSatir: 'result',
    aciklama: 'Başarılar bölümündeki yıl listesi.', yeni: { club: true },
    alanlar: [
      yazi('year', 'Yıl', { ...Z, enCok: 4 }), yazi('result', 'Sonuç', Z), metin('text', 'Açıklama', Z),
      { ad: 'club', etiket: 'Kulübün başarısı', tur: 'evet', ipucu: 'Kapalıysa okulun derecesi olarak yazılır.' },
    ],
  },
  {
    ad: 'story', baslik: 'Robotun hikâyesi', oge: 'Bölüm', satir: 'title', altSatir: 'when',
    aciklama: '“Robotumuzun hikâyesi” sayfasındaki bölümler.',
    alanlar: [
      yazi('title', 'Başlık', Z), yazi('when', 'Tarih'),
      { ad: 'text', etiket: 'Yazı', tur: 'paragraflar', zorunlu: true, enCok: 3000 },
      { ad: 'image', etiket: 'Görsel', tur: 'gorsel' }, { ad: 'image2', etiket: 'İkinci görsel', tur: 'gorsel' },
    ],
  },
  {
    ad: 'join', baslik: 'Katılım', tekil: true,
    aciklama: '“Kulübe nasıl katılırım?” bölümü ve velilere notlar.',
    alanlar: [
      metin('text', 'Tanıtım yazısı', Z),
      { ad: 'steps', etiket: 'Adımlar', tur: 'liste', oge: 'Adım', alanlar: [yazi('title', 'Başlık', Z), metin('text', 'Açıklama', Z)] },
      { ad: 'parents', etiket: 'Velilere notlar', tur: 'satirlar', ipucu: 'Her satıra bir not.', enCok: 500 },
    ],
  },
  {
    ad: 'faq', baslik: 'Sık sorulanlar', oge: 'Soru', satir: 'q', altSatir: 'a',
    aciklama: 'Danışman öğretmen bilgisi de burada.',
    alanlar: [yazi('q', 'Soru', Z), metin('a', 'Cevap', { ...Z, enCok: 3000 })],
  },
  {
    ad: 'support', baslik: 'Destek sayfası', tekil: true,
    aciklama: '“Kulübe destek olun” sayfası.',
    alanlar: [
      metin('text', 'Tanıtım yazısı', Z),
      { ad: 'ways', etiket: 'Destek yolları', tur: 'liste', oge: 'Yol', alanlar: [yazi('title', 'Başlık', Z), metin('text', 'Açıklama', Z)] },
    ],
  },
  {
    ad: 'arena', baslik: 'Kod Arena', tekil: true,
    aciklama: 'Ana sayfadaki Kod Arena tanıtımı ve örnek soru.',
    alanlar: [
      { ad: 'show', etiket: 'Sitede göster', tur: 'evet' },
      yazi('title', 'Başlık', Z), metin('text', 'Tanıtım yazısı', Z),
      { ad: 'features', etiket: 'Neler var', tur: 'satirlar', ipucu: 'Her satıra bir madde.', enCok: 160 },
      yazi('label', 'Düğme yazısı', Z), { ad: 'href', etiket: 'Adresi', tur: 'adres', zorunlu: true },
      yazi('note', 'Düğmenin altındaki not'),
      yazi('question', 'Örnek soru'), metin('code', 'Sorudaki kod', { enCok: 600, ipucu: 'Boş bırakırsan soru kutusu çıkmaz.' }),
      { ad: 'options', etiket: 'Şıklar', tur: 'satirlar', ipucu: 'Her satıra bir şık.', enCok: 40 },
      yazi('answer', 'Doğru şık', { ipucu: 'Şıklardan biriyle aynı yazılmalı.' }), yazi('why', 'Doğru cevabın açıklaması'),
    ],
  },
  {
    ad: 'kuzgun', baslik: 'Kuzgun indirme', tekil: true,
    aciklama: 'Görev takip uygulamasının indirme bölümü. Dosyayı yalnız giriş yapan üyeler indirebilir.',
    alanlar: [
      { ad: 'show', etiket: 'Sitede göster', tur: 'evet', ipucu: 'Açmak için önce kurulum dosyasının adresini yaz.' },
      yazi('title', 'Başlık', Z), metin('text', 'Tanıtım yazısı', Z),
      { ad: 'web', etiket: 'Tarayıcıda açılan adres', tur: 'adres', ipucu: 'Yazarsan üyeler Kuzgun’u yeni sekmede açar, indirme ikinci seçenek olur. Boşsa yalnız indirme görünür.' },
      { ad: 'href', etiket: 'Kurulum dosyasının adresi', tur: 'adres' },
      yazi('label', 'Düğme yazısı', Z), yazi('note', 'Düğmenin altındaki not'),
      { ad: 'steps', etiket: 'Kurulum adımları', tur: 'liste', oge: 'Adım', alanlar: [yazi('title', 'Başlık', Z), metin('text', 'Açıklama', Z)] },
    ],
  },
  {
    ad: 'contact', baslik: 'İletişim', tekil: true,
    aciklama: 'Sitedeki Instagram, okul ve e-posta bağlantıları.',
    alanlar: [
      { ad: 'instagram', etiket: 'Instagram adresi', tur: 'adres', zorunlu: true },
      { ad: 'school', etiket: 'Okulun sayfası', tur: 'adres', zorunlu: true },
      yazi('email', 'Kulübün e-posta adresi', { ipucu: 'Yazarsan iletişim bölümünde herkese görünür.' }),
      yazi('developer', 'Siteyi geliştiren', { ipucu: 'Sitenin en altında yazar. Boş bırakırsan çıkmaz.' }),
      yazi('developerEmail', 'Geliştirenin e-postası', { ipucu: 'İletişim bölümünde herkese görünür. Boş bırakırsan o kutu çıkmaz.' }),
    ],
  },
  {
    ad: 'privacy', baslik: 'KVKK metni', tekil: true,
    aciklama: 'Aydınlatma metni. Açınca sitenin altında ve kayıt formunda bağlantısı çıkar.',
    alanlar: [
      { ad: 'published', etiket: 'Sitede göster', tur: 'evet', ipucu: 'Kapalıyken yalnız yöneticiler burada görür.' },
      yazi('updated', 'Güncelleme tarihi', { ipucu: '“1 Ocak 2027” gibi.' }),
      BOLUMLER_LISTESI,
    ],
  },
]

export const GORSEL_ALANLARI: Alan[] = [
  { ad: 'src', etiket: 'Dosya', tur: 'resim', zorunlu: true },
  yazi('alt', 'Görselde ne var?', { enCok: 300, ipucu: 'Görmeyen ziyaretçilere okunur.' }),
  yazi('caption', 'Altındaki yazı', { enCok: 500 }),
  { ad: 'real', etiket: 'Kendi fotoğrafımız', tur: 'evet', ipucu: 'Kapalıysa “Görsel temsilîdir” yazar.' },
  { ad: 'full', etiket: 'Kırpmadan göster', tur: 'evet' },
]

const TR: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' }

/** Başlıktan sayfa adresi: “Çizgi İzleyen Robot” → `cizgi-izleyen-robot`. */
export function kimlikUret(baslik: string, dolu: string[]): string {
  const kok = baslik.toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (h) => TR[h])
    .replace(/[^a-z0-9]+/g, '-').slice(0, 50).replace(/^-+|-+$/g, '') || 'kayit'
  let ad = kok
  for (let n = 2; dolu.includes(ad); n++) ad = `${kok}-${n}`
  return ad
}

const bosMu = (v: any) => v == null || v === '' || (Array.isArray(v) && v.length === 0)

/** Boş alanları atar; isteğe bağlı gruplar tamamen boşsa hiç gönderilmez. */
function kaydiTemizle(alanlar: Alan[], kayit: any, bosListeKalsin = false): any {
  const sonuc: any = { ...kayit }
  for (const a of alanlar) {
    let v = sonuc[a.ad]
    if (typeof v === 'string') {
      v = v.trim()
      // “ornek.com” yazılınca başına https:// eklenir.
      if (a.tur === 'adres' && /^[\w-]+(\.[\w-]+)+(\/|$)/.test(v)) v = `https://${v}`
    } else if (a.tur === 'satirlar' || a.tur === 'paragraflar') v = v?.map((s: string) => s.trim()).filter(Boolean)
    else if (a.tur === 'liste') v = v?.map((k: any) => kaydiTemizle(a.alanlar!, k))
    else if (a.tur === 'gorsel') v = v?.src ? kaydiTemizle(GORSEL_ALANLARI, v) : undefined
    else if (a.tur === 'grup' && v) {
      v = kaydiTemizle(a.alanlar!, v)
      if (Object.values(v).every(bosMu)) v = undefined
    }
    if (bosMu(v) && !(bosListeKalsin && Array.isArray(v))) delete sonuc[a.ad]
    else sonuc[a.ad] = v
  }
  return sonuc
}

export function temizle(bolum: Bolum, veri: any): any {
  if (bolum.tekil) return kaydiTemizle(bolum.alanlar, veri, true)
  const dolu: string[] = veri.map((k: any) => k.id).filter(Boolean)
  return veri.map((k: any) => {
    const kayit = kaydiTemizle(bolum.alanlar, k)
    if (bolum.kimlik && !kayit.id) {
      kayit.id = kimlikUret(kayit[bolum.satir!] ?? '', dolu)
      dolu.push(kayit.id)
    }
    return kayit
  })
}

const adresGecerli = (s: string) => /^https?:\/\/[^\s/@"'<>\\`]+(?:\/[^\s"'<>\\`]*)?$/.test(s)

function kayitHatasi(alanlar: Alan[], kayit: any): string | null {
  for (const a of alanlar) {
    const v = kayit[a.ad]
    if (bosMu(v)) {
      if (a.zorunlu) return `“${a.etiket}” boş bırakılamaz.`
      continue
    }
    if (a.tur === 'adres' && !adresGecerli(v)) return `“${a.etiket}” https:// ile başlayan bir adres olmalı.`
    if (a.ad === 'year' && !/^(19|20)\d\d$/.test(v)) return `“${a.etiket}” dört haneli bir yıl olmalı.`
    const yazilar: string[] = typeof v === 'string' ? [v] : a.tur === 'satirlar' || a.tur === 'paragraflar' ? v : []
    if (a.enCok && yazilar.some((s) => s.length > a.enCok!)) return `“${a.etiket}” en fazla ${a.enCok} karakter olabilir.`
    if (a.tur === 'ciftler' && v.some((c: string[]) => !c[0] || !c[1])) return `“${a.etiket}” satırları “Ad: değer” biçiminde olmalı.`
    const ic = a.tur === 'gorsel' ? [v] : a.tur === 'grup' ? [v] : a.tur === 'liste' ? v : []
    for (const k of ic) {
      const hata = kayitHatasi(a.tur === 'gorsel' ? GORSEL_ALANLARI : a.alanlar!, k)
      if (hata) return `${a.etiket}: ${hata}`
    }
  }
  return null
}

/** İlk hata ve (listede) hangi kayıtta olduğu; `temizle` çıktısına uygulanır. */
export function hataBul(bolum: Bolum, veri: any): { mesaj: string; sira?: number } | null {
  if (bolum.tekil) {
    const mesaj = kayitHatasi(bolum.alanlar, veri)
    return mesaj ? { mesaj } : null
  }
  const adlar = new Set<string>()
  for (const [sira, k] of veri.entries()) {
    const ad = k[bolum.satir!] || `${sira + 1}. ${bolum.oge!.toLocaleLowerCase('tr')}`
    const mesaj = kayitHatasi(bolum.alanlar, k)
    if (mesaj) return { mesaj: `${ad}: ${mesaj}`, sira }
    if (bolum.ad !== 'years' && !bolum.kimlik && adlar.has(ad)) return { mesaj: `“${ad}” listede iki kez var.`, sira }
    adlar.add(ad)
  }
  return null
}
