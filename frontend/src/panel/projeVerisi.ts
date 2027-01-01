import { projeler } from '../vitrin/icerik'

export const ODA_DEMO_URL = 'oda/index.html'
export const PROJE_AYRINTILARI = {
  'czal-software': {
    detail:
      'Kulübün bütün sistemlerini bir araya getiren platform. Envanter, ödünç ve bakım kayıtları, CZAL Defter, ekip görevleri, sohbet ve herkese açık vitrin burada. Kod Arena ve Robotik Odası da panele eklendi.',
  },
  kuzgun: {
    detail:
      'Odadaki ana bilgisayarda çalışan, sesle ve yazıyla komut alan kulüp asistanı. Dosya bulma, 14 bilgisayarın yönetimi ve yeni üyelere yardım öncelikli işleri. Basit işler yerel modelde, zor işler bulut modellerinde çözülüyor.',
    privateRepo: 'AArda21/Kuzgun-Ai',
  },
  'kus-bakisi': {
    detail:
      'Ekrana yukarıdan bakıp ne yapılacağına karar veren, Kuzgun ile birlikte çalışması planlanan sesli kontrol uygulaması. Windows sürümü ana dalda, Android sürümü ayrı dallarda geliştiriliyor.',
  },
  'robotik-oda': {
    detail:
      'Odanın kapısı tuş takımına yazılan f(x) sorusunun cevabıyla açılıyor, ışık alkışla yanıyor. Telefon uygulaması Bluetooth ile ışık ve kapının durumunu canlı gösteriyor, olay geçmişini tutuyor. Panelde odanın planı ve uygulamanın demosu var.',
    link: {
      label: 'Demo',
      href: ODA_DEMO_URL,
    },
    privateRepo: 'AArda21/Fonksiyonlu_Kapi_Uygulama',
  },
  'kod-arena': {
    detail:
      'Python, C# ve Arduino alıştırmaları, altı dilde serbest editörlü Çalışma Odası, çok oyunculu yarışmalar ve haftalık sıralama. Panelde kulüp sıralaması ve duyurular canlı görünüyor.',
  },
  'meb-robot': {
    detail:
      'Yumurta Toplama kategorisindeki robotumuzun Arduino kodunu robota yüklemeden önce sanal pistte deneyebilmek için fizik motorlu bir simülatör geliştiriyoruz. Robot sürümlerini birbiriyle karşılaştırmak da hedefte.',
  },
  supurge: {
    detail:
      'Arduino Uno, iki MZ80 kızılötesi sensör ve iki motor sürücüsüyle çalışıyor. Kendi başına engellerden kaçarak temizliyor; telefondan bir komut gelince otonom mod durup elle sürüş başlıyor.',
  },
  'ders-programi': {
    detail:
      'Öğretmen isteklerini yapay zekâ ile anlayıp matematiksel olarak en iyi programı arayan Windows uygulaması. Önce kendi okulumuzda gerçek veriyle kullanılması hedefleniyor.',
    privateRepo: 'AArda21/Ders-Program-',
  },
}
export const EK_PROJELER = [
  {
    id: 'nasa',
    name: 'NASA Space Apps · Astronot Sağlık İzleme',
    tagline: 'Astronotların sağlık verilerini izleyen yazılım (yarışma projesi).',
    detail: 'NASA Space Apps Challenge için ekipçe geliştirilen sağlık izleme yazılımı; arka uç Python ile yazıldı.',
    kind: 'yazilim',
    status: 'tamam',
    stack: ['Python'],
    public: false,
  },
]
export const tumProjeler = () => [
  ...projeler.map((e: any) => ({
    ...e,
    ...(PROJE_AYRINTILARI as Record<string, object>)[e.id],
  })),
  ...EK_PROJELER,
]
export const ODALAR = [
  {
    id: 'yazilim',
    name: 'Büyük yazılım odası',
    blurb: '14 bilgisayarlı ana çalışma odası. Kuzgun ve akıllı kapı burada.',
    pcs: 14,
    smartDoor: true,
  },
  {
    id: 'kucuk',
    name: 'Küçük oda',
    blurb: 'Toplantı ve küçük grup çalışmaları.',
    pcs: 0,
    smartDoor: false,
  },
  {
    id: 'mekanik',
    name: 'Mekanik odası',
    blurb: 'Montaj, tamir ve robot gövdesi üretimi.',
    pcs: 0,
    smartDoor: false,
  },
]
export const jsonOku = (e: any, t: any) => {
  try {
    const n = localStorage.getItem(e)
    return n ? JSON.parse(n) : t
  } catch {
    return t
  }
}
export const jsonYaz = (e: any, t: any) => {
  try {
    localStorage.setItem(e, JSON.stringify(t))
  } catch {}
}
