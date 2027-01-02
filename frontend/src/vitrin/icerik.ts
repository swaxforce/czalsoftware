// Ziyaretçi sitesinin BAŞLANGIÇ içeriği. Panelde Yönetim > Site içeriği bölümünden kaydedilen
// bir bölüm, buradaki karşılığının yerine geçer (bkz. siteIcerigi.ts).
// Kaynak: CZAL Software Takım Tanıtım Raporu 2026–2027 (v37) ve sitenin önceki içeriği.
// Görseller `vitrin/` klasöründe. Listede küçük resmi çıkan her görselin bir de `-k.webp` hâli olmalı.
const INSTAGRAM = 'https://www.instagram.com/czal_software';
const ROBOT = { src: 'vitrin/robot.webp', alt: 'Yarışma robotumuz: sarı ön tampon, mesafe sensörleri ve kablolar', real: true };
const ARENA = {
  src: 'vitrin/arena.webp',
  alt: 'Yarışma salonu; önde otonom araç pisti',
  caption: 'Yarışma salonu. Önde görünen pist otonom araç kategorisinin.',
  real: true,
};
const YARISMA_VIDEOSU = { label: 'Yarışma videosunu izle', href: 'https://drive.google.com/file/d/19HvSqRmcmn0VGgGxFlZEG7kKKHuDVV-V/view' };

export const durumlar: any = {
  aktif: 'Kullanımda',
  gelistirme: 'Geliştiriliyor',
  tasarim: 'Tasarımda',
  proje: 'Proje',
  deneme: 'Denendi',
  tamam: 'Tamamlandı',
};

// Ana sayfada bu sırayla görünür. İlk beşi açık, kalanı “Diğer projeler” altında.
const projeler: any = [
  {
    id: 'dijital-yoklama',
    name: 'Dijital Yoklama',
    tagline: 'Öğrenci kartını okutuyor, yoklama kendiliğinden kaydediliyor. Faydalı model belgeli.',
    visitorDetail:
      'Yoklama her dersin başında isim okunarak alınıyor, kâğıda yazılıyor ve sonradan sisteme giriliyor. Proje raporumuzdaki tahmine göre bu iş ders başında 5-10 dakika sürüyor. Öğretmen masasında duran bu kutu, yoklamayı öğrencilerin NFC kartlarından alıyor.',
    image: { src: 'vitrin/yoklama.webp', alt: 'Dijital Yoklama cihazının 3D modeli: ekran, tuş takımı, okuyucu ve anten', caption: 'Cihazın 3D modeli.', real: true, full: true },
    how: [
      'Öğretmen kartıyla ya da şifresiyle sistemi açıyor.',
      'Öğrenci kartını okutuyor, ekranda adı ve numarası görünüyor.',
      'Sistem 10 dakika sonra kapanıyor. Kartı okunmayan öğrenci “yok” sayılıyor.',
      'SD karttaki kayıtlar idareye veriliyor ve e-Okul’a giriliyor.',
    ],
    sections: [
      {
        title: 'Elektrik kesilse de çalışıyor',
        text: ['Kutunun içindeki pil, cihazı elektrik kesintisinde de açık tutuyor. Her kayıt tarih ve saat bilgisiyle SD karta yazılıyor.'],
        image: { src: 'vitrin/yoklama-ic.webp', alt: 'Kapağı açık cihazın 3D modeli: kartlar ve bağlantı kabloları', caption: 'Kapak açıldığında kartlar ve bağlantılar görünüyor.', real: true, full: true },
      },
      {
        title: 'Faydalı model belgesi',
        rows: [
          ['Belge numarası', 'TR 2024 008089 Y'],
          ['Sahibi', 'Fatsa Cahit Zarifoğlu Anadolu Lisesi'],
          ['Başvuru', '26 Haziran 2024'],
          ['Belgenin verilişi', '21 Ekim 2025'],
          ['Yayın', 'Türk Patent ve Marka Kurumu, 2025/10 Resmî Patent Bülteni, s. 1049'],
        ],
      },
    ],
    now: 'Okulumuzda kullanılıyor.',
    kind: 'okul',
    status: 'aktif',
    stack: ['Arduino UNO', 'NFC okuyucu', 'SD kart', 'Gerçek zaman saati', 'Li-Po pil'],
    public: true,
  },
  {
    id: 'ders-programi',
    name: 'Ders Programı Üretici',
    tagline: 'Öğretmen isteklerini ve okul kurallarını haftalık programda bir araya getiriyor.',
    visitorDetail:
      'Okulumuzda 18 sınıfın haftalık 720 ders saatini 38 öğretmene göre planlıyoruz. Bu Windows uygulaması, okul yönetiminin bu işi daha kısa sürede bitirmesine yardımcı olmak için yazılıyor.',
    image: { src: 'vitrin/ders-ekran.webp', alt: 'Uygulamada 9A sınıfının örnek haftalık ders çizelgesi', caption: '9A sınıfının örnek haftalık çizelgesi.', real: true, full: true },
    how: [
      'Öğretmen isteğini, idare okulun kurallarını kendi cümleleriyle yazıyor.',
      'Uygulama metinden çıkardığı koşulları gösteriyor, herkes kendi kaydını onaylıyor.',
      'Onaylardan sonra program oluşturuluyor.',
      'Program Excel ve PDF olarak alınıyor. İmzaya hazır tebliğ belgeleri de çıkıyor.',
    ],
    sections: [
      {
        title: 'Neden zor bir iş?',
        text: ['Bir öğretmen aynı saatte iki sınıfa giremez. Bir dersin yerini değiştirince başka sınıfların programı ve öğretmenlerin uygun saatleri de etkileniyor.'],
        image: { src: 'vitrin/ders-yuk.webp', alt: '38 öğretmenin haftalık ders saatini gösteren çubuk grafik', caption: 'Örnek okul verisinde 38 öğretmenin haftalık ders saati. Her çubuk bir öğretmen.', real: true, full: true },
      },
      {
        title: 'Bir dersin saati değişirse',
        text: ['İdare çizelgeyi elle düzenleyebiliyor. Uygulama, zorunlu bir kuralı bozan değişikliği kaydetmiyor. Hangi öğretmenin isteğinin karşılandığı da tek tek görülebiliyor.'],
      },
    ],
    now: 'Geliştiriliyor. İlk hedef, kendi okulumuzda kullanılması.',
    kind: 'okul',
    status: 'gelistirme',
    stack: ['Python', 'OR-Tools', 'React', 'Gemini'],
    public: true,
  },
  {
    id: 'soler',
    name: 'SOLER',
    tagline: 'Hastanede gideceğiniz odayı telefondaki oklarla bulduran rehber.',
    visitorDetail:
      'Adı “Sağlıkta Oklu Lokasyon ve Engelsiz Rehberlik” sözlerinden geliyor. Yakınlarımızın büyük hastanelerde poliklinik ararken yaşadığı güçlüklerden yola çıktık. Hedefimiz, hastanın girişten muayene odasına kadar telefonundan yol tarifi alması.',
    image: { src: 'vitrin/soler-donus.webp', alt: 'SOLER ekranları: kamera görüntüsünde sarı yol şeridi ve aynı rotanın haritası', caption: 'Tasarım aşamasındaki temsilî ekranlar.', real: true, full: true },
    how: [
      'Hasta polikliniği ya da doktoru seçiyor ve telefonunu çevresine tutuyor.',
      'Uygulama konumu buluyor, kameradaki oklarla kapıya kadar yönlendiriyor.',
      'Merdivensiz rota, sesli tarif ve titreşimli uyarı da tasarımda var.',
    ],
    sections: [
      {
        title: 'Neden gerekli?',
        text: ['Ünye Kent’in 24 Eylül 2026 tarihli haberine göre eski hastanede 80 poliklinik vardı, Ordu Şehir Hastanesi’nde 263 tane var. Yeni binada yön ararken hem hastalar hem de tarif veren çalışanlar zaman kaybediyor.'],
      },
      {
        title: 'Önce konumunu buluyor',
        text: ['Telefon koridora tutulunca uygulama bulunulan yeri haritada gösteriyor ve tahmini yürüyüş süresini söylüyor.'],
        image: { src: 'vitrin/soler-konum.webp', alt: 'SOLER ekranları: konum bulma ve dört dakikalık yol özeti', caption: 'Tasarım aşamasındaki temsilî ekranlar.', real: true, full: true },
      },
    ],
    now: 'Tasarım aşamasında. Henüz bir hastanede kullanılmıyor.',
    kind: 'yazilim',
    status: 'tasarim',
    stack: ['Artırılmış gerçeklik', 'Mobil'],
    public: true,
  },
  {
    id: 'czal-software',
    name: 'Kulüp Envanter Sistemi',
    tagline: 'Ortak ekipmanların ve kulüp üyelerinin kayıtlarını tek yerde topluyor.',
    visitorDetail:
      'Robot yaparken aynı ekipmanı farklı ekipler kullanabiliyor. Ortak malzemelerin kaydını tutmak ve ekipmanları takip etmek için kendi web uygulamamızı yazdık. Şu an gezdiğiniz site de bu platformun parçası.',
    image: { src: 'vitrin/oda.webp', alt: 'Kulüp odası: ortada robot deneme sahası, arkada bilgisayarlar', caption: 'Kulüp odamızdaki ortak çalışma alanı ve robot deneme sahası.', real: true },
    sections: [
      {
        title: 'Dört bölümü var',
        rows: [
          ['Kullanıcı girişi', 'Üyeler kendi hesaplarıyla giriş yapıyor.'],
          ['Envanter', 'Kulübün ekipman ve ortak malzeme kayıtları burada.'],
          ['QR kod', 'Malzemeler QR kodlarla takip ediliyor.'],
          ['Üye yönetimi', 'Üye kayıtları aynı platformdan yönetiliyor.'],
        ],
      },
    ],
    now: 'Tanıtım sayfası açık, üye panelini geliştirmeye devam ediyoruz.',
    kind: 'yazilim',
    status: 'aktif',
    stack: ['React', 'TypeScript', 'FastAPI', 'PostgreSQL'],
    public: true,
    view: 'inventory',
    link: { label: 'GitHub', href: 'https://github.com/swaxforce/czalsoftware' },
  },
  {
    id: 'robotik-oda',
    name: 'Robotik Odası',
    tagline: 'Soru çözerek açılan kapı ve alkışla yanan ışık.',
    visitorDetail:
      'Kulüp odamızda geliştirdiğimiz sistemleri her gün kullandığımız alana yerleştirdik. Kapıyı açmak için paneldeki soruyu çözüyor, ışığı yakmak için alkışlıyoruz.',
    image: { src: 'vitrin/kapi.webp', alt: 'Robotik odasının kapısı ve solundaki mavi giriş paneli', caption: 'Robotik odamızın girişi.', real: true },
    how: [
      'Girişteki ekranda bir soru beliriyor.',
      'Cevap ekranın altındaki tuş takımına yazılıyor. Doğruysa kapı açılıyor.',
      'Işık, alkış sesini algılayınca yanıyor.',
    ],
    sections: [
      {
        title: 'Duvarın arkasında ne var?',
        text: ['Kapı panelinin arkasındaki devre, tuş takımından girilen yanıtı kontrol ediyor ve kilidi açıyor.'],
        image: { src: 'vitrin/panel.webp', alt: 'Kapı devresinin beyaz kapağı: CZAL Software yazısı ve kabartma devre deseni', caption: 'Kapı devresinin kapağı.', real: true },
      },
      {
        title: 'Parmak izi ve kartla giriş',
        text: ['Atölyenin girişindeki okuyucu, kayıtlı parmak izini ya da kartı tanıyınca kapıyı açıyor. Yetkili üyeler anahtar kullanmadan giriyor.'],
        image: { src: 'vitrin/okuyucu.webp', alt: 'Parmak izi ve kart okuyucusu', caption: 'Atölye girişindeki okuyucu.', real: true },
      },
    ],
    now: 'Kulüp odamızda kullanılıyor.',
    kind: 'robotik',
    status: 'aktif',
    stack: ['Arduino', 'LCD ekran', 'Tuş takımı', 'Ses sensörü'],
    public: true,
    view: 'room',
  },
  {
    id: 'meb-robot',
    name: 'Yarışma Robotu ve Mevrobot Simülasyonu',
    tagline: 'Yumurta toplayan robotumuz ve kodunu sanal sahada denemek için yazdığımız simülasyon.',
    visitorDetail: 'MEB Robot Yarışması’nın Yumurta Toplama kategorisi için hazırladığımız robot ve 2027 robotunun kodunu denemek için yazdığımız fizik simülasyonu.',
    image: ROBOT,
    how: [
      'Robotun mekaniğini ve kodunu ayrı ekipler hazırlıyor.',
      'Arduino kodu, gerçek robota yüklenmeden önce 250 x 250 cm’lik sanal sahada denenecek.',
      'Robotun farklı sürümlerini aynı sahada karşılaştırabilmek de hedefimiz.',
    ],
    now: '2027 yarışmasının robotu da simülasyonu da geliştiriliyor.',
    kind: 'robotik',
    status: 'gelistirme',
    stack: ['Arduino', 'Fizik motoru', 'Web'],
    public: true,
    link: { label: 'GitHub', href: 'https://github.com/AArda21/2025-2026-Meb-Robot' },
    watch: YARISMA_VIDEOSU,
  },
  {
    id: 'enerji-papatyasi',
    name: 'Enerji Papatyası',
    tagline: 'Güneşi takip eden, kötü havada içe kapanan güneş paneli.',
    visitorDetail: 'TÜBİTAK 2204 için Enerji, Çevre ve Teknoloji alanında hazırladığımız proje. Papatyadan ilham alıyor: panelleri taç yaprakları gibi açılıp kapanıyor.',
    image: { src: 'vitrin/papatya-acik.webp', alt: 'Enerji Papatyası’nın 3D modeli: açık güneş paneli yaprakları', caption: 'Açık konum: enerji topluyor.', real: true, full: true },
    how: [
      'Işık sensörleri güneşin yönünü buluyor, motorlar paneli 360 derece döndürüyor.',
      'Yağmur sensörü uyarınca yapraklar içe kapanıyor.',
      'Açılıp kapanırken fırçalar panelin üstündeki kar, toz ve kiri temizlemeyi amaçlıyor.',
    ],
    sections: [
      {
        title: 'Ne bekliyoruz?',
        text: ['Sabit panellere göre %30-50 daha yüksek enerji verimi hedefliyoruz. Bu, ölçülmüş bir sonuç değil, proje raporundaki beklentimiz.'],
        image: { src: 'vitrin/papatya-kapali.webp', alt: 'Enerji Papatyası’nın 3D modeli: yapraklar kapalı', caption: 'Kapalı konum: kendini koruyor.', real: true, full: true },
      },
    ],
    kind: 'robotik',
    status: 'proje',
    stack: ['LDR sensörü', 'Yağmur sensörü', 'Servo motor', 'Mikrodenetleyici'],
    public: true,
    watch: { label: '3D animasyonu izle', href: 'https://drive.google.com/file/d/1mNIAp5I6uvMTEF5WkTwnboTSW9aKDHvx/view' },
  },
  {
    id: 'kuzgun',
    name: 'Kuzgun AI',
    tagline: 'Kulübümüzün Türkçe konuşan sesli asistanı.',
    visitorDetail:
      'Robot üzerinde çalışırken ellerimiz çoğu zaman dolu oluyor. Kuzgun’u, çalışmaya ara vermeden sesle komut verip yanıtı dinleyebilmek için geliştiriyoruz. Soruyu klavyeyle yazmak da mümkün.',
    image: { src: 'vitrin/kuzgun.webp', alt: 'Kuzgun AI masaüstü arayüzü: koyu zeminde kuzgun ve yazı kutusu', caption: 'Kuzgun AI masaüstü arayüzü.', real: true, full: true },
    how: [
      'Söyleneni yazıya çeviriyor, cevabı Türkçe seslendiriyor.',
      'Basit işleri kendi bilgisayarımızda çözüyor, zor işlerde internetteki yapay zekâ modellerini kullanıyor.',
      'Sesli yanıt bitince “Son yanıtı göster” ile cevap ekranda yeniden açılıyor.',
    ],
    sections: [
      {
        title: 'Yarışmadan önce ne sorabiliriz?',
        text: [
          '“Kuzgun, yarışma öncesi robot için bir kontrol listesi hazırla.”',
          'Örnek yanıtta Kuzgun önce pili ve bağlantıları, sonra sensörlerin ayarını kontrol etmemizi, son olarak da bir deneme turu yapıp süreyi yazmamızı öneriyor.',
        ],
      },
    ],
    now: 'Geliştirmeye devam ediyoruz.',
    kind: 'yapay-zeka',
    status: 'gelistirme',
    stack: ['Python', 'Ollama', 'Whisper', 'Piper'],
    public: true,
  },
  {
    id: 'kod-arena',
    name: 'Kod Arena',
    tagline: 'Alıştırma, bulmaca ve yarışmalarla yazılım öğrenme sitesi.',
    visitorDetail: 'Kod yazmayı deneyerek öğrenmek için hazırladığımız site. Yeni başlayanlar da burada pratik yapıyor.',
    how: [
      'Python, C# ve Arduino alıştırmaları çözülüyor.',
      'Çalışma odasında altı dilde serbestçe kod yazılabiliyor.',
      'Günlük bulmaca, çok oyunculu yarışmalar ve haftalık bir sıralama var.',
    ],
    now: 'Kulüp üyeleri kullanıyor.',
    kind: 'yazilim',
    status: 'aktif',
    stack: ['React', 'Node.js', 'Socket.IO'],
    public: true,
    view: 'arena',
    link: { label: 'Kod Arena', href: 'https://kodarena-wk2j.onrender.com' },
  },
  {
    id: 'park-robotu',
    name: 'Otonom Park Robotu',
    tagline: 'İki engelin arasındaki boşluğa kendi başına park eden robot.',
    visitorDetail: 'Robot, akrep yürüyüşü denen yana kayma hareketiyle yan yana duran iki engelin arasına yerleşiyor. Denemesini 30 Aralık 2023’te paylaştık.',
    image: { src: 'vitrin/park.webp', alt: 'Park denemesinden üç kare: robot iki kutunun arasına yerleşiyor', caption: 'Park denemesinden kareler, yukarıdan aşağıya.', real: true, full: true },
    kind: 'robotik',
    status: 'deneme',
    stack: ['Otonom sürüş', 'Akrep yürüyüşü'],
    public: true,
    watch: { label: 'Park videosunu izle', href: 'https://drive.google.com/file/d/18pYxiOruLAk1xMt76QTIivNOiDcBAXDS/view' },
  },
  {
    id: 'supurge',
    name: 'Otonom Süpürge Robotu',
    tagline: 'Engellerden kaçarak yerleri temizleyen Arduino tabanlı robot.',
    visitorDetail: 'Zemini kendi başına dolaşarak temizliyor. İstendiğinde telefondan da sürülebiliyor.',
    how: [
      'Önündeki dönen fırça yerleri temizliyor.',
      'Sensörleriyle engelleri fark edip onlardan kaçıyor.',
      'Telefondan komut gelince kendi başına gitmeyi bırakıyor, elle sürülüyor.',
    ],
    now: 'Tamamlandı ve çalışıyor.',
    kind: 'robotik',
    status: 'tamam',
    stack: ['Arduino', 'L298N', 'Bluetooth'],
    public: true,
  },
  {
    id: 'kus-bakisi',
    name: 'Kuş Bakışı',
    tagline: 'Bilgisayarı ve telefonu sesle, eller serbest kullanmayı hedefleyen asistan.',
    visitorDetail: 'Bilgisayara ve telefona dokunmadan, yalnızca konuşarak iş yaptırmayı hedefleyen bir uygulama.',
    how: ['Ekranda ne olduğuna bakıp sıradaki adıma kendisi karar veriyor.', 'Tek cümlede söylenen birden çok işi anlaması hedefleniyor.'],
    now: 'Windows ve Android sürümleri geliştiriliyor. İleride Kuzgun AI ile birlikte çalışması planlanıyor.',
    kind: 'yapay-zeka',
    status: 'gelistirme',
    stack: ['Windows', 'Android'],
    public: true,
    link: { label: 'GitHub', href: 'https://github.com/AArda21/Kus_Bakisi-kuzgun-skydive-' },
  },
  {
    id: 'nasa',
    name: 'NASA Space Apps · Astronot Sağlık İzleme',
    tagline: 'Astronotların sağlık verilerini izleyen yazılım (yarışma projesi).',
    visitorDetail: 'NASA Space Apps Challenge için ekipçe geliştirilen sağlık izleme yazılımı; arka uç Python ile yazıldı.',
    kind: 'yazilim',
    status: 'tamam',
    stack: ['Python'],
    public: false,
  },
];

// İlk haber büyük kartta, sonraki dördü açık listede, kalanı “Diğer haberler” altında.
const haberler: any = [
  {
    id: 'meb-robot-2026',
    tag: 'Yarışma',
    title: 'Yumurta Toplama’da Türkiye 6., 11. ve 15. olduk',
    leadTitle: 'Antalya’dan üç dereceyle döndük',
    leadText: '18. Uluslararası MEB Robot Yarışması, Mayıs 2026',
    projects: ['meb-robot'],
    ranks: ['6.', '11.', '15.'],
    ranksNote: 'Yumurta Toplama kategorisi, Türkiye sıralaması',
    summary: 'Antalya’daki 18. Uluslararası MEB Robot Yarışması’nda üç ayrı derece aldık.',
    source: 'Ünyekent',
    href: 'https://unyekent.com/haber/ordulu-ogrencilerden-uluslararasi-meb-robot-yarismasinda-buyuk-basari-68654',
    when: '6-8 Mayıs 2026',
    image: ROBOT,
    extra: ARENA,
    watch: YARISMA_VIDEOSU,
    body: [
      'Antalya’da düzenlenen 18. Uluslararası MEB Robot Yarışması’nda okulumuz adına, CZAL Software Takımı olarak Yumurta Toplama kategorisinde yarıştık. Türkiye 6., 11. ve 15. olduk.',
      'Bu kategoride robot, 250 x 250 cm’lik sahadaki yumurtaları kendi başına topluyor. Sensörlerin, mekaniğin ve kodun uyumlu çalışması gerekiyor.',
      'Yarışma MEB, TÜBİTAK ve TİKA iş birliğiyle, "Yeşil Vatan, Mavi Gelecek" temasıyla yapıldı. 16 kategori vardı, 23 ülkeden katılım oldu. Ordu’dan 105 takım finale davet edildi.',
      'Robotumuzun kodunu robota yüklemeden önce deneyebilmek için bir fizik simülasyonu da geliştiriyoruz. Bu çalışma Projelerimiz bölümünde.',
    ],
  },
  {
    id: 'faydali-model',
    tag: 'Ürün',
    title: 'Dijital Yoklama için faydalı model belgesi aldık',
    projects: ['dijital-yoklama'],
    summary: 'Okulumuz, geliştirdiğimiz yoklama cihazının faydalı model belgesini aldı.',
    source: 'Türk Patent ve Marka Kurumu',
    when: '21 Ekim 2025',
    image: { src: 'vitrin/yoklama.webp', alt: 'Dijital Yoklama cihazının 3D modeli', real: true, full: true },
    body: [
      'Kulübümüzün geliştirdiği Dijital Yoklama Sistemi, TR 2024 008089 Y numarasıyla faydalı model belgesi aldı. Belgenin sahibi okulumuz.',
      'Başvuruyu 26 Haziran 2024’te yaptık. Belge 21 Ekim 2025’te verildi ve aynı gün 2025/10 sayılı Resmî Patent Bülteni’nin 1049. sayfasında yayımlandı.',
      'Cihaz, öğrencilerin NFC kartlarını okuyarak yoklamayı tarih ve saatiyle kaydediyor.',
    ],
  },
  {
    id: 'teknofest-2019',
    tag: 'Yarışma',
    title: 'TEKNOFEST’te iki robotla Ordu’yu temsil ettik',
    summary: 'YUMYUM ve KURTARIYOO ile İstanbul’daydık, robotlarımızı ulusal kanallara anlattık.',
    source: 'Fatsa Son Dakika Haber',
    href: 'https://www.facebook.com/story.php?story_fbid=412040922849376&id=fatsasondakikahaber',
    when: '17-22 Eylül 2019',
    body: [
      '17-22 Eylül 2019’da İstanbul’da düzenlenen TEKNOFEST’e iki robotla katıldık.',
      'YUMYUM, Caretta Caretta Yumurta Toplama kategorisinde Ordu’dan katılan tek robottu.',
      'İlk müdahale robotumuz KURTARIYOO ile İnsanlık Yararına Teknoloji yarışmasının Afet Yönetimi kategorisinde finale kaldık.',
      'Habertürk, TV 24 ve TRT Haber’e röportaj verdik, KURTARIYOO’nun nasıl çalıştığını Anadolu Ajansı’na da gösterdik.',
    ],
  },
  {
    id: 'nasa-2026',
    tag: 'Yarışma',
    title: 'NASA Space Apps Challenge’a katıldık',
    summary: 'Astronotlar için sağlık izleme yazılımı geliştirdik.',
    source: 'Instagram',
    href: INSTAGRAM,
    when: '17 Kasım 2026',
    image: { src: 'vitrin/nasa.webp', alt: 'Dünya ve uydu (temsilî görsel)' },
    body: [
      'Dünya genelinde düzenlenen NASA Space Apps Challenge’a 2026’da katıldık.',
      'Seçtiğimiz görev, uzay görevindeki astronotların sağlığını izleyen bir yazılım geliştirmekti.',
    ],
  },
  {
    id: 'algorg-2024',
    tag: 'Yarışma',
    title: 'AlgORG’24 algoritma yarışmasında 51. sıradaydık',
    summary: 'Ön elemeye dört takımla kaydolduk.',
    source: 'Algoleague sıralaması',
    when: '22 Mart 2024',
    body: [
      'Algoleague platformunda yapılan AlgORG’24 algoritma yarışmasının ön elemesine kulüpten dört takım kaydoldu.',
      'CZAL SOFTWARE takımımız iki soru çözerek 51. oldu ve bazı üniversite takımlarının önünde yer aldı. Diğer takımlarımız 73., 75. ve 83. sıradaydı.',
    ],
  },
  {
    id: 'mezunlar',
    tag: 'Kulüp hayatı',
    title: 'Mezunlarımız şu an nerede, ne yapıyorlar?',
    summary: 'Mezunlarımızla röportaj yaptık.',
    source: 'Instagram',
    href: INSTAGRAM,
    when: '25 Kasım 2026',
    body: [
      '2017’den beri çalışıyoruz ve bu sürede mezunlar verdik. Kulüpten sonra neler yaptıklarını kendilerine sorduk.',
      'Mezunlarımızla yaptığımız röportajları Instagram hesabımızda okuyabilirsiniz.',
    ],
  },
  {
    id: 'ilce-mem-ziyareti',
    tag: 'Ziyaret',
    title: 'Yeni yarışma sezonunu İlçe Millî Eğitim Müdürü’ne anlattık',
    summary: 'Görüşmenin ana konusu 2026-2027 MEB Robot Yarışması hazırlığıydı.',
    source: 'Ünyeden Haber',
    href: 'https://www.unyedenhaber.com/ordu/fatsa/fatsanin-genc-yazilimcilarindan-evine-ziyaret/',
    when: '22 Temmuz 2026',
    image: { src: 'vitrin/robot-yakin.webp', alt: 'Yarışma robotunun sensörleri yakından', real: true },
    projects: ['meb-robot'],
    body: [
      'Okul yönetimimiz ve danışman öğretmenimizle birlikte Fatsa İlçe Millî Eğitim Müdürü’nü makamında ziyaret ettik.',
      'Okulumuzda yürütülen yazılım ve teknoloji çalışmalarını konuştuk. Asıl gündem, 2026-2027 eğitim öğretim yılındaki MEB Robot Yarışması’na hazırlıktı.',
    ],
  },
  {
    id: 'unye-4006',
    tag: 'Etkinlik',
    title: 'Ünye’de TÜBİTAK 4006 fuarındaydık',
    summary: 'Yusuf Bahri Anadolu İmam Hatip Lisesi’nin bilim fuarına katıldık.',
    source: 'Instagram',
    href: INSTAGRAM,
    when: '12 Mayıs 2026',
    image: { src: 'vitrin/fuar.webp', alt: 'Fuarın giriş kapısındaki karşılama pankartı', real: true },
    body: ['Ünye Yusuf Bahri Anadolu İmam Hatip Lisesi’nin düzenlediği TÜBİTAK 4006 fuarına CZAL Software olarak gittik.', 'Fuardan kareler Instagram hesabımızda.'],
  },
  {
    id: 'belediye-ziyareti',
    tag: 'Ziyaret',
    title: 'Fatsa Belediye Başkanı kulübümüzü ziyaret etti',
    image: { src: 'vitrin/oda.webp', alt: 'Kulüp odamız ve robot deneme sahası', caption: 'Kulüp odamız ve robot deneme sahası.', real: true },
    summary: 'Belediye Başkanı ve İlçe Millî Eğitim Şube Müdürü, yazılım, inovasyon ve dijital üretim çalışmalarımızı yerinde inceledi.',
    source: 'Fatsa Gazetesi',
    body: [
      'Fatsa Belediye Başkanı İbrahim Etem Kibar kulübümüzü ziyaret etti, üyelerimizle bir araya geldi.',
      'İlçe Millî Eğitim Şube Müdürü de ziyaretteydi. Yazılım, inovasyon ve dijital üretim alanındaki çalışmalarımızı yerinde incelediler.',
    ],
  },
  {
    id: 'teknofest',
    tag: 'Etkinlik',
    title: 'TEKNOFEST toplantısına katıldık',
    image: { src: 'vitrin/arm.webp', alt: 'Robot kol (temsilî görsel)' },
    summary: 'Okulumuzun resmî sayfası toplantıyı duyurdu. Projelerimizle TEKNOFEST’te yer almak istiyoruz.',
    source: 'Okulun resmî sayfası',
    href: 'https://fatsaczal.meb.k12.tr/icerikler/czal-software-yazilim-ve-robotik-kodlama-teknofest-toplantisi-yapildi_15927871.html',
    when: '8 Şubat 2025',
    body: [
      'Yazılım ve Robotik Kodlama ekibimizle TEKNOFEST toplantısına katıldık. Toplantı, okulumuzun resmî sayfasında duyuruldu.',
      'Duyuruda, projelerimizle TEKNOFEST’te yer almak istediğimiz de yazıyor.',
    ],
  },
  {
    id: 'czal-nedir',
    tag: 'Kulüp',
    title: 'CZAL Software nedir?',
    projects: ['czal-software'],
    summary: 'Fatsa Cahit Zarifoğlu Anadolu Lisesi’nin Yazılım ve Robotik Kulübüyüz.',
    source: 'Takım Tanıtım Raporu 2026-2027',
    image: { src: 'vitrin/oda.webp', alt: 'Kulüp odası: ortada robot deneme sahası, arkada bilgisayarlar', caption: 'Kulüp odamız.', real: true },
    body: [
      'Ordu’nun Fatsa ilçesindeki Cahit Zarifoğlu Anadolu Lisesi’nin Yazılım ve Robotik Kulübüyüz. Yazılım, robotik ve yapay zekâ üzerine çalışıyoruz.',
      'Danışman öğretmenimiz, Bilişim Teknolojileri öğretmeni Yusuf Dinç.',
    ],
    sections: [
      {
        title: 'Nasıl kurulduk?',
        text: [
          'Okulumuzda robotik alanında resmî bir kulüp yoktu. Bu alanda çalışmak isteyen öğrenciler 2017’de bir araya gelip yeni bir kulüp kurmaya karar verdi.',
          'Ardından öğretmenimiz Yusuf Dinç ekibe katıldı, kulübün adı da birlikte CZAL Software olarak belirlendi. Resmî kuruluş tamamlandığında Türkiye’nin üçüncü resmî robotik kulübü olduk.',
        ],
      },
      {
        title: 'Amaçlarımız',
        rows: [
          ['Gerçek ihtiyaçlara çözüm üretmek', 'Yoklama, ders programı ve kurum içinde yol bulma gibi sorunlar için kullanılabilir ürünler geliştiriyoruz.'],
          ['Yazılımı ve donanımı birlikte öğrenmek', 'Kodu yazarken robotun devresini ve gövdesini de kendimiz kuruyoruz.'],
          ['Yarışmalara hazırlanmak', '2027 için Mevrobot Simülasyonu’nu geliştiriyor, TEKNOFEST’te proje sunmayı hedefliyoruz.'],
          ['Bilgiyi kalıcı kılmak', 'Projeleri ve deneyimi kayıt altında tutup yeni ekiplere aktarıyoruz.'],
          ['Çalışmaları paylaşmak', 'Yazılım, robotik ve yapay zekâ çalışmalarını diğer öğrencilere de açıyoruz.'],
        ],
      },
      {
        title: 'Her dönem sıfırdan başlamıyoruz',
        text: ['Kulüpte edinilen bilgi ve projeler kulüpte kalıyor. Yeni ekip, öncekinin bıraktığı yerden devam ediyor.'],
      },
    ],
  },
];

const yillar: any = [
  { year: '2017', result: 'Kulüp kuruldu', text: 'Robotikle uğraşmak isteyen öğrenciler bir araya geldi.', club: true },
  { year: '2018', result: 'Türkiye 13’üncülüğü', text: 'Okulumuzun TEKNOFEST derecesi.' },
  { year: '2019', result: 'TEKNOFEST’te iki robot', text: 'YUMYUM ve KURTARIYOO. KURTARIYOO Afet Yönetimi kategorisinde finale kaldı.', club: true },
  { year: '2021', result: 'Türkiye 17’nciliği', text: 'Okulumuzun TEKNOFEST derecesi.' },
  { year: '2023', result: 'Otonom park robotu', text: 'İki engelin arasına kendi başına park etti.', club: true },
  { year: '2024', result: 'AlgORG’24’te 51. sıra', text: 'Algoritma yarışmasının ön elemesi. Aynı yıl Kayseri’deki MEB Robot Yarışması’na hazırlandık.', club: true },
  { year: '2025', result: 'Faydalı model belgesi', text: 'Dijital Yoklama Sistemi, TR 2024 008089 Y.', club: true },
  { year: '2026', result: 'Türkiye 6., 11. ve 15.', text: 'MEB Robot Yarışması, Yumurta Toplama kategorisi.', club: true },
];

const robotHikayesi: any = [
  {
    title: 'Önce kablolar vardı',
    text: ['Önceki robotumuzun önünde üç sensör yan yana duruyor, bütün bağlantı kabloları aynı platformun üstünden geçiyordu.'],
    image: { src: 'vitrin/robot-ilk.webp', alt: 'Önceki robot: önde üç sarı sensör, üstte renkli bağlantı kabloları', caption: 'Önceki tasarım.', real: true, full: true },
  },
  {
    title: 'Gövde bir ekipten, kod öbüründen',
    text: [
      'Yarışmaya çıkmak için gövdenin de kodun da aynı anda hazır olması gerekiyor.',
      'Mekanik ekibi gövdeyi kurdu, motorları ve sensörleri yerleştirdi; yazılım ekibi Arduino kodunu yazdı. Robotun içinde bir Arduino Mega ile bir Arduino Nano birlikte çalıştı.',
    ],
  },
  {
    title: 'Antalya’da sahaya çıktık',
    when: '6-8 Mayıs 2026',
    text: ['18. Uluslararası MEB Robot Yarışması’nda Yumurta Toplama kategorisinde Türkiye 6., 11. ve 15. olduk.'],
    image: ARENA,
  },
  {
    title: 'Şimdi yeni şasiler',
    when: '2026-2027 sezonu',
    text: ['Yeni tasarımlarda tekerleklerin, motorların ve elektronik kartların şasi üzerindeki yerini baştan ele aldık. Yeni ekipler, kulüpte kalan robotları ve kodları inceleyerek bir sonraki yarışmaya hazırlanıyor.'],
    image: { src: 'vitrin/sasi-beyaz.webp', alt: 'Beyaz şasi üzerinde kırmızı motor ve pil yuvaları', caption: 'Beyaz şaside kırmızı motor ve pil yuvaları.', real: true },
    image2: { src: 'vitrin/sasi-sari.webp', alt: 'Sarı şasi üzerinde siyah motor sürücüleri', caption: 'Sarı şaside motor sürücüleri tekerleklerin yanında.', real: true },
  },
  {
    title: 'Kodu önce sanal sahada denemek için',
    text: ['Her denemede robotu kurup sahaya koymak zaman alıyor. Bu yüzden 250 x 250 cm’lik sahayı bilgisayarda canlandıran Mevrobot Simülasyonu’nu yazıyoruz. Amacımız, 2027 robotunun kodunu robota yüklemeden önce orada denemek.'],
  },
];

/** Panelden düzenlenebilen bölümler; adları ve alanları sunucudaki şemayla aynı. */
export const BASLANGIC_ICERIGI: any = {
  hero: {
    title: 'Robot yapıyor, kod yazıyoruz',
    text: '2017’den beri Fatsa Cahit Zarifoğlu Anadolu Lisesi’nin yazılım ve robotik kulübüyüz.',
    image: {
      src: 'vitrin/ekip.webp',
      alt: 'Kulüp ekibi 18. Uluslararası MEB Robot Yarışması’nda, Antalya, Mayıs 2026',
      real: true,
    },
  },
  sponsors: [
    {
      name: 'ERD Çelik',
      text: 'Fatsa’da çelik yapı, çatı, konteyner ve prefabrik işleri yapan firma.',
      href: 'https://erdcelik.com/',
    },
  ],
  club: {
    text: 'Bir robotun yarışmaya çıkması için kod da gövde de gerekiyor. Bu yüzden iki ekip birlikte çalışıyor, yeni gelenler de onların yanında öğreniyor.',
    teams: [
      { name: 'Yazılım', text: 'Robot kodları, web siteleri, mobil ve masaüstü uygulamalar, yapay zekâ asistanları.' },
      { prefix: 've', name: 'Mekanik', text: 'Şasi tasarımı, montaj, motor ve sensör yerleşimi, kablolama.' },
      { prefix: 'yanlarında', name: 'Çömezler', text: 'Yeni gelen 9 ve 10. sınıflar; kıdemlileri izleyerek öğrenir, yavaş yavaş işe katılır.' },
    ],
  },
  members: [],
  alumni: [],
  projects: projeler,
  news: haberler,
  years: yillar,
  story: robotHikayesi,
  join: {
    text: 'Okulumuzun 9 ve 10. sınıfları gelip bizimle konuşuyor, çömez olarak başlıyor. Ücret yok, kendi bilgisayarını getirmen de gerekmiyor.',
    steps: [
      { title: 'Gel, konuşalım', text: 'Yanımıza gel, tanışalım. Sınav yapmıyoruz.' },
      { title: 'Çömez olarak başla', text: 'Yeni başlayanlara çömez diyoruz. Kıdemlilerin yanında, onları izleyerek öğreniyorsun.' },
      { title: 'İşe katıl', text: 'Yavaş yavaş görev alırsın: yazılımda kod, mekanikte gövde, motor ve sensör.' },
    ],
    parents: ['Kulüp ücretsiz.', 'Öğrencinin bilgisayar getirmesi gerekmiyor.', 'Çalışırken öğretmen her zaman yanımızda.'],
  },
  faq: [
    { q: 'Hiç kod yazmadım, olur mu?', a: 'Olur. Yeni gelenler için ayrı bir çömez ekibi var, öğrenmeye orada başlarsın.' },
    { q: 'Yalnızca kod mu yazılıyor?', a: 'Hayır. Mekanik ekibi robotun gövdesini tasarlıyor, parçaları birleştiriyor, motorları ve sensörleri yerleştiriyor.' },
    { q: 'Danışman öğretmeniniz kim?', a: 'Danışman öğretmenimiz, Bilişim Teknolojileri öğretmeni Yusuf Dinç.' },
  ],
  support: {
    text: 'Fatsa’da bir lise kulübüyüz. 2027 robotumuz için malzeme, bilgi ve yol desteği arıyoruz. 2026 MEB Robot Yarışması’nda Türkiye 6., 11. ve 15. olduk.',
    ways: [
      { title: 'Malzeme', text: 'Motor, sensör, pil, Arduino kartı, kablo ve gövde malzemesi. Robotları denedikçe parçalar eskiyor, yenilemek gerekiyor.' },
      { title: 'Bilgi', text: 'Elektronik, mekanik ya da yazılım alanında çalışıyorsanız kulübe gelip deneyiminizi anlatabilirsiniz.' },
      { title: 'Yarışma yolculuğu', text: 'Yarışmalar başka şehirlerde oluyor. 2026’da ekip ve robotlar Fatsa’dan Antalya’ya gitti.' },
    ],
  },
  arena: {
    show: true,
    title: 'Kod Arena',
    text: 'Kod yazmayı deneyerek öğrenmek için hazırladığımız site. Hiç kod yazmadıysan da başlayabilirsin.',
    features: [
      'Python, C# ve Arduino alıştırmaları',
      'Altı dilde kod yazılan çalışma odası',
      'Günlük bulmaca ve haftalık sıralama',
      'Arkadaşlarınla çok oyunculu yarışmalar',
    ],
    label: 'Kod Arena’yı aç',
    href: 'https://kodarena-wk2j.onrender.com',
    note: 'Yeni sekmede açılır, ilk açılışı biraz sürebilir.',
    question: 'Bu kod ekrana ne yazar?',
    code: 'yumurta = 3\nfor tur in range(4):\n    yumurta += 2\nprint(yumurta)',
    options: ['9', '11', '14'],
    answer: '11',
    why: 'Döngü dört kez döner, her turda 2 eklenir: 3 + 8 = 11.',
  },
  // Dağıtım onaylanana ve dosyanın adresi yazılana kadar kapalı; panelden açılır.
  kuzgun: {
    show: false,
    title: 'Kuzgun ile görevler tek yerde',
    text: 'Kulübün görev takip uygulaması. Görevler, toplantılar, dosyalar ve malzeme listesi takım takım aynı yerde duruyor.',
    label: 'Windows için indir',
    note: 'Yalnız yöneticinin listeye eklediği üyeler girebilir.',
    steps: [
      { title: 'Dosyayı indir ve aç', text: 'İnen kurulum dosyasına çift tıkla. Yönetici izni istemiyor.' },
      { title: 'Windows uyarısını geç', text: 'Dosya dijital imzalı olmadığı için mavi bir uyarı çıkabilir. Dosyayı bu sayfadan indirdiysen “Ek bilgi”ye, sonra “Yine de çalıştır”a bas.' },
      { title: 'E-posta kodunla gir', text: 'Kulübe verdiğin e-postayı yaz, mailine gelen kodu gir.' },
    ],
  },
  contact: {
    instagram: INSTAGRAM,
    school: 'https://fatsaczal.meb.k12.tr',
    developer: 'Ordexa Studios',
    developerEmail: 'ordexastudios@gmail.com',
  },
  // Metin onaylanana kadar kapalı; panelden yazılıp açılabilir.
  privacy: { published: false, sections: [] },
};
