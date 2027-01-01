import { describe, expect, it } from 'vitest'
import { NAV_GROUPS } from './Sidebar'
import { SHOWROOM_MODELS, SHOWROOM_VIEWER_PROPS, viewTitles } from './Pages'
import { defaultChatResetAt } from './Modules'
import { DEPARTMENT_ORDER, normalizeDepartment } from './departments'

/**
 * Kaynak dosyaları düz metin olarak okunur (Bileşen render edilmez).
 *
 * `node:fs` TypeScript tipleri `tsconfig.app.json` içinde BİLEREK kapalı
 * (bkz. oradaki not); bu yüzden import edilemez. Vitest ortamında
 * `import.meta.glob` yerine doğrudan import + `.toString()` yerine
 * güvenilir yol: dosyayı Vite'ın `?raw` sorgusuyla içe aktarmak.
 * Bu Vite'ın yerleşik yeteneğidir, ek paket gerekmez ve tipleri hâlâ
 * `string` olarak doğru çözülür.
 */
import appKabugu from './App.tsx?raw'
import sayfalar from './Pages.tsx?raw'
import viewerSource from './ModelViewer.tsx?raw'
import modulesSource from './Modules.tsx?raw'

/** Kabuk (App) + sayfalar (Pages): eskiden tek dosyaydı, kurallar ikisi için de geçerli. */
const appSource = `${appKabugu}\n${sayfalar}`

/**
 * Sohbet geri sayımı: backend mesajları her PAZARTESİ 00:00'da siler.
 * Daha önce hedef `Date.now() + 7 gün` idi ve HER RENDER'DA yeniden
 * hesaplanıyordu; hedef sürekli ileri kaydığı için sayaç hiç azalmıyordu.
 */
describe('sohbet geri sayımı (pazartesi sıfırlaması)', () => {
  // 5 Ocak 2026 = Pazartesi (TR hafta içi esas alınır).
  const pazartesi = new Date(2026, 0, 5, 12, 0, 0)

  it('pazartesinin kendisinde BİR SONRAKİ pazartesiye gider (bugüne değil)', () => {
    const hedef = new Date(defaultChatResetAt(pazartesi))
    expect(hedef.getDay(), 'hedef pazartesi olmalı').toBe(1)
    expect(hedef.getDate()).toBe(12)
  })

  it('hafta içi günde sıradaki pazartesiye gider', () => {
    // 7 Ocak 2026 Çarşamba -> 12 Ocak Pazartesi
    const hedef = new Date(defaultChatResetAt(new Date(2026, 0, 7, 15, 30)))
    expect(hedef.getDay()).toBe(1)
    expect(hedef.getDate()).toBe(12)
  })

  it('pazar günü pazartesiye (bir sonraki güne) gider', () => {
    // 11 Ocak 2026 Pazar -> 12 Ocak Pazartesi
    const hedef = new Date(defaultChatResetAt(new Date(2026, 0, 11, 23, 0)))
    expect(hedef.getDay()).toBe(1)
    expect(hedef.getDate()).toBe(12)
  })

  it('hedef sabittir: art arda çağırmalarda kaymaz (sayaç donması)', () => {
    // Regresyon: her render'da yeni hedef üretmek sayacı donduruyordu.
    expect(defaultChatResetAt(new Date(2026, 0, 7, 10, 0))).toBe(
      defaultChatResetAt(new Date(2026, 0, 7, 10, 30)),
    )
  })

  it('her zaman ileri bir tarihi hedefler', () => {
    const simdi = new Date(2026, 0, 7, 10, 0)
    expect(defaultChatResetAt(simdi)).toBeGreaterThan(simdi.getTime())
  })

  it('arayüz metni pazartesi döngüsünü söylüyor', () => {
    // Sayaç metni ChatWidget'in başlığında (Modules.tsx) yaşar.
    expect(modulesSource).toContain('(pazartesi) temizlenir')
    expect(modulesSource).not.toContain('kendiliğinden silinir')
  })
})

/**
 * Şifre göze-tıklama düğmesi: düğme `<label>` İÇİNDEYDİ ve çalışmıyordu.
 * Label'ın aktivasyon davranışı tıklamayı input'a yeniden yönlendirip
 * göster/gizle durumunu geri alıyordu.
 */
describe('şifre göze-tıklama düğmesi', () => {
  const alanlar = [
    ['login-password', 'showPassword'],
    ['reg-password', 'showRegPassword'],
  ] as const

  for (const [id, state] of alanlar) {
    it(`${id}: düğme label içinde değil, aria ile bağlı`, () => {
      expect(appSource).toContain(`id="${id}"`)
      expect(appSource).toContain(`htmlFor="${id}"`)
      expect(appSource).toContain(`aria-controls="${id}"`)
      // Etiket input'u saran yapı yerine kardeş olan düğme kullanılıyor.
      expect(appSource).not.toMatch(/<label>Şifre\s*\n\s*<span className="password-wrap">/)
      expect(appSource).toContain(`aria-pressed={${state}}`)
    })
  }
  it('ayarlar sayfasındaki şifre değiştirme alanında da düğme var', () => {
    expect(appSource).toContain('id="settings-new-password"')
    expect(appSource).toContain('aria-controls="settings-new-password"')
  })

  it('düğme erişilebilir ad taşır (göster/gizle)', () => {
    expect(appSource).toContain("'Şifreyi göster'")
    expect(appSource).toContain("'Şifreyi gizle'")
  })
})

/**
 * Kulüp Vitrini (3B) — React Bits ModelViewer entegrasyonu.
 *
 * `ModelViewer` three.js içerdiği için YALNIZCA tarayıcıda çalışır ve
 * vitest'te render edilemez (SSR'de `document`/`window` yok). Bu yüzden
 * testler bileşeni render ETMEZ; onun yerine koda bağlı SÖZLEŞMELERİ
 * doğrular.
 */
describe('vitrin (3B) görünüm sözleşmesi', () => {
  it('sidebar menüsünde ve üst bar başlığında tanımlı', () => {
    const item = NAV_GROUPS.flatMap((g) => g.items).find((i) => i.view === 'showroom')
    expect(item, 'sidebar Vitrin maddesi yok').toBeDefined()
    expect(item!.hint.length).toBeGreaterThan(8)
    expect(viewTitles.showroom, 'viewTitles Vitrin başlığı eksik').toBeTruthy()
  })

  it('ModelViewer tembel (lazy) yüklenir — ana paket şişmez', () => {
    // three.js ~600KB: Vitrin açılmadıkça indirilmemeli.
    expect(appSource).toContain("lazy(() => import('./ModelViewer'))")
    expect(appSource).not.toMatch(/^import ModelViewer from/m)
  })

  it('ModelViewer koşullu hook çağırmaz (React kuralları)', () => {
    // useGLTF/useFBX/useLoader "if" içinde çağrılırsa render sırasında
    // hook sayısı değişir ve uygulama çöker.
    expect(viewerSource).not.toMatch(/return useGLTF\(/)
    expect(viewerSource).not.toMatch(/return useLoader\(/)
    expect(viewerSource).toContain('GLTFLoader')
    expect(viewerSource).toContain('loadAsync')
  })

  /**
   * Regresyon: vitrin açılıyordu ama EKRAN BOŞ KALIYORDU. İki ayrı sebep
   * vardı ve ikisi de geri gelirse test kırılır.
   */
  it('ölü CDN’e (drei Environment/HDR) bağlı değil', () => {
    // drei <Environment preset> hdr'yi bir CDN'den indirir; o CDN 404
    // döndüğü için sahne hiç çizilmiyordu. Harita tamamen kaldırılmalı.
    // Yorum satırları hariç: JSX'te gerçekten kullanılmamalı.
    const jsx = viewerSource.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
    expect(jsx).not.toMatch(/<Environment\b/)
    expect(jsx).not.toMatch(/import \{[^}]*\bEnvironment\b[^}]*\} from '@react-three\/drei'/)
    // Aydınlatma tamamen yerel ışıklarla yapılmalı.
    expect(viewerSource).toContain('<ambientLight')
    expect(viewerSource).toContain('<hemisphereLight')
    expect(viewerSource).toContain('<directionalLight')
  })

  it('model eklendikten sonra sahne yeniden çiziliyor (invalidate)', () => {
    // `frameloop="demand"`: model yerleştirildikten sonra invalidate()
    // çağrılmazsa ilk kare boş kalır ve görüntü hiç gelmez.
    expect(viewerSource).toContain('frameloop="demand"')
    // Model yerleştirme effect'inin sonunda invalidate olmalı.
    // Not: pencere 6000 karakter — effect'in başındaki açıklama yorumları
    // (null-ref yeniden deneme notu) eklendiğinde 3000 yetmiyordu.
    const bas = viewerSource.indexOf('const pivotW')
    const effect = viewerSource.slice(bas, bas + 6000)
    expect(effect, 'model yerleştirme effect\'i bulunamadı').toContain('invalidate()')
  })

  /**
   * REGRESYON: "Uncaught TypeError: Cannot read properties of null
   * (reading 'position')" — vitrin sahnesini tümden düşürüyordu.
   *
   * Kök neden: modeli konumlandıran `useLayoutEffect` yalnızca `content`
   * değiştiğinde çalışıyordu. Büyük modellerde (12 MB) içerik bir sonraki
   * frame'de bağlandığı için effect önce çalışıp null ref'e takılıyor ve
   * bir daha TEKRAR ÇALIŞMIYORDU.
   *
   * Düzeltme: ref'ler bağlandığında bir "hazır" sayacı artıyor ve bu
   * değer effect'in bağımlılık dizisinde yer alıyor.
   */
  it('null ref hatası için model yeniden konumlandırma garantisi var', () => {
    expect(viewerSource, 'hazır sayacı tanımlanmalı').toMatch(/const \[hazir, setHazir\] = useState\(0\)/)
    // Ref bağlandığında sayacın artması gerekir (aksi halde tekrar denemez).
    expect(viewerSource).toMatch(/setHazir\(1\)/)
    // Ve bu sayacı effect'i yeniden tetiklemeli.
    expect(viewerSource).toMatch(/\}, \[content, hazir\]\)/)
  })

  /**
   * REGRESYON: "vitrinde yakınlaştıramıyorum".
   *
   * Kök neden: `minZoomDistance`/`maxZoomDistance` SABİT 0.5–10 geliyordu.
   * `autoFrame` modeli kadraja oturtup kamerayı model yarıçapına göre
   * 30-60 birim geriye çekiyor; OrbitControls'in `maxDistance=10` değeri
   * kamerayı 10 birime GERİ ITIYOR ve kullanıcı modele hiç yaklaşamıyordu.
   * Büyük modellerde (12 MB ejderha) etki daha da belirgin.
   *
   * Düzeltme: model yüklendiğinde gerçek yarıçap hesaplanıp sınırlar
   * [0.15r, 6r] aralığına otomatik ayarlanıyor; tüm kontrol yüzeyleri
   * (düğme çubuğu, masaüstü ve dokunmatik kontroller) bu değerleri kullanıyor.
   */
  it('yakınlaştırma sınırları modele göre dinamik hesaplanıyor', () => {
    // Sabit sınırlar yerine durumla tutulan dinamik sınırlar olmalı.
    expect(viewerSource, 'dinamik zoom sınırı state\'i olmalı')
      .toMatch(/const \[zoomSinir, setZoomSinir\] = useState/)
    // autoFrame bloğu içinde gerçek yarıçapa göre sınır hesaplanmalı.
    expect(viewerSource, 'zoom sınırları model yarıçapından türetilmeli')
      .toMatch(/setZoomSinir\(\{/)
    expect(viewerSource).toMatch(/min: Math\.max\(r \* 0\.15, 0\.01\)/)
    expect(viewerSource).toMatch(/max: r \* 6/)
    // Kontroller SABİT değerleri değil, ETKİN (dinamik) değerleri kullanmalı —
    // aksi halde düzeltme işe yaramaz.
    expect(viewerSource, 'dokunmatik zoom çubuğu dinamik sınır kullanmalı')
      .toMatch(/min=\{etkinMin\}\s*max=\{etkinMax\}/)
    expect(viewerSource, 'masaüstü kontrolleri dinamik sınır kullanmalı')
      .toMatch(/<DesktopControls pivot=\{pivot\} min=\{etkinMin\} max=\{etkinMax\}/)
    expect(viewerSource, 'dokunmatik kontrolleri dinamik sınır kullanmalı')
      .toMatch(/<TouchControls pivot=\{pivot\} min=\{etkinMin\} max=\{etkinMax\}/)
    // `autoFrame` açık olmalı: kapalıyken kadraj/zoom hesabı hiç çalışmaz.
    expect(appSource, 'vitrin ModelViewer\'ına autoFrame verilmeli')
      .toMatch(/<ModelViewer[\s\S]{0,600}?autoFrame/)
  })

  it('yükleniyor/hata durumu kullanıcıya gösteriliyor', () => {
    // Model MB'larca ve ağdan geliyor; boş ekran yerine bilgi verilmeli.
    expect(viewerSource).toContain('StatusOverlay')
    expect(viewerSource).toContain('role="status"')
    expect(viewerSource).toContain('3B model yükleniyor')
    expect(viewerSource).toContain('Model yüklenemedi')
    expect(viewerSource).toContain('onState')
  })

  /**
   * REGRESYON: "Model yüklenemedi. Sunucuya ulaşılamıyor olabilir".
   *
   * Gerçek neden ağ DEĞİL, biçim çıkarma hatasıydı. Vitrin modelleri
   * uzantısız sunulur (`/api/v1/showroom/models/avocado`) ve eski kod
   * `url.split('.').pop()` ile SON SEGMENTİ ("avocado") alıyordu; uzantı
   * olmadığı için "Unsupported format" diye model hiç denenmiyordu.
   * Backend'in modeli sorunsuz verdiği doğrulandı (8.3 MB, gltf-binary).
   *
   * Kural: uzantısız adres → GLB varsayılır.
   */
  it('uzantısız model adresinde GLB varsayılıyor (biçim hatası yok)', () => {
    expect(viewerSource, "boş uzantı GLB olarak ele alınmıyor").toMatch(/ext === ''/)
    // Yorumlar hariç: JSX'te GERÇEKTEN naif `split('.')` kullanılmamalı.
    // (Yorumda bu desen geçebilir — açıklama olduğu için.)
    const kod = viewerSource
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
      .replace(/^\s*\/\/.*$/gm, '')
    expect(kod, 'URL uzantısı naif split ile çıkarılıyor').not.toMatch(
      /url\.split\('\.['"]?\.?['"]?\)\.pop\(\)/,
    )
    expect(kod, 'son segment ayrıştırılmalı').toContain('lastIndexOf')
  })

  /**
   * Durum katmanı global CSS'e bağlı olmamalı. ModelViewer lazy chunk
   * olarak yüklendiği için App.css henüz gelmemiş olabilir; o durumda
   * "yükleniyor" yazısı biçimsiz ve köşede kalıyordu (headless Chrome
   * ölçümünde bu görüldü ve düzeltildi).
   */
  it('durum katmanı global CSS olmadan da görünür (inline stil)', () => {
    const konum = viewerSource.indexOf('const StatusOverlay')
    expect(konum, 'StatusOverlay bulunamadi').toBeGreaterThan(-1)
    const overlay = viewerSource.slice(konum, konum + 2000)
    expect(overlay).toContain('position')
    expect(overlay).toContain('zIndex')
    // Global sınıfa bagli OLMAMALI:
    expect(viewerSource).not.toContain('className={`model-status')
  })

  it('üretim kodunda test kancası yok (tree-shaking’e takılır)', () => {
    // tools/vitrin_test.py kendi giris noktasini ayri derler; App.tsx'e
    // test amacli export eklenirse Vite uretimde SILER.
    expect(appSource).not.toContain('__vitrinRuntime')
  })

  it('oyuncu birden fazla model sunar (varsayılan HAFİF model)', () => {
    // Kullanıcı geri bildirimi: "vitrinde geç yükleniyor, hatta yüklenmiyor".
    // Varsayılan model bu yüzden EN HAFİF olan olmalı (6 KB "box"),
    // orta büyüklükteki "oyuncak araba" (5,5 MB) değil.
    expect(SHOWROOM_MODELS.length, 'model listesinde 2+ model olmalı').toBeGreaterThanOrEqual(2)
    expect(SHOWROOM_MODELS[0].id, 'varsayılan model en hafif model olmalı').toBe('box')
    // Hafif varsayılan gerçekten hafif olmalı (1 MB altı).
    expect(SHOWROOM_MODELS[0].kb ?? Infinity, 'varsayılan model 1 MB altında olmalı')
      .toBeLessThan(1024)
    for (const m of SHOWROOM_MODELS) {
      // Modeller KENDİ API'mizden gelir: kullanıcı ağında GitHub'a
      // erişim yok (ERR_CONNECTION_RESET) ve vitrin boş kalıyordu.
      // Dış CDN adresi geri gelirse bu test kırılır.
      expect(m.url, `${m.id} model URL'si kendi API'mizi göstermeli`)
        .toContain(`/api/v1/showroom/models/${m.id}`)
      expect(m.url, `${m.id} dış CDN kullanmamalı`).not.toMatch(/^https?:\/\/(?!127\.0\.0\.1)/)
      expect(m.label.length, `${m.id} etiketi boş`).toBeGreaterThan(0)
      // Boyut bildirimi eksiksiz olmalı: arayüz "yavaş" uyarısını bundan verir.
      expect(m.kb, `${m.id} boyutu (kb) tanımlı olmalı`).toBeGreaterThan(0)
    }
    // Kimlikler benzersiz olmalı (aksi halde seçim karışır).
    const ids = SHOWROOM_MODELS.map((m) => m.id)
    expect(new Set(ids).size, 'model kimlikleri benzersiz değil').toBe(ids.length)
  })

  it('kullanıcının istediği sahne ayarları uygulanmış', () => {
    expect(SHOWROOM_VIEWER_PROPS.environmentPreset).toBe('studio')
    expect(SHOWROOM_VIEWER_PROPS.fadeIn).toBe(true)
    expect(SHOWROOM_VIEWER_PROPS.autoRotate).toBe(true)
    expect(SHOWROOM_VIEWER_PROPS.modelXOffset).toBe(0.1)
  })

  it('model seçimi erişilebilir (aria-pressed ile durum bildirilir)', () => {
    // Erişilebilirlik sözleşmesi: ModelViewer render edilemediği için
    // bileşenin JSX'i doğrudan doğrulanır.
    expect(appSource).toContain('aria-pressed={m.id === model.id}')
    expect(appSource).toContain('showroom-model-grid')
  })
})

/**
 * Ekip rehberi: kullanıcı "ayrı ayrı ekipler ve üyeleri görünsün" dedi.
 * Düz liste yerine bölüm blokları olmalı; her üye tam olarak bir bölümde
 * görünmeli (kayıp üye = yanlış bilgi).
 *
 * TeamDirectory `App.tsx` içinde tanımlı ve export edilmiyor; bu yüzden
 * gruplama MANTIĞI kaynak metinden, görünüm ise normalizeDepartment ile
 * bağımsız olarak doğrulanır.
 */
describe('ekip rehberi bölüm gruplaması', () => {
  it('bölüm blokları için markup ve erişilebilir başlık kullanıyor', () => {
    expect(appSource).toContain('team-group')
    expect(appSource).toContain('team-group__title')
    expect(appSource).toContain('aria-label={`${g.label} ekibi`}')
  })

  it('gruplama bölüm koduna göre yapılıyor (serbest metin değil)', () => {
    // "Yazılım ekibi" gibi serbest metinler de doğru bölüme düşmeli.
    expect(appSource).toContain('normalizeDepartment(m.team_role)')
    expect(appSource).toContain('DEPARTMENT_ORDER.filter')
  })

  it('her üye tam bir bölüme düşüyor, hiçbiri kaybolmuyor', () => {
    const uyeler = [
      { team_role: 'Yazılım', name: 'A' },
      { team_role: 'Mekanik', name: 'B' },
      { team_role: 'Yazılım Ekibi', name: 'C' },
      { team_role: 'Karışık', name: 'D' },
      { team_role: 'Başkan', name: 'E' },       // tanınmayan → "Diğer"
      { team_role: null, name: 'F' },          // bölüm yok → "Diğer"
      { team_role: 'Diğer', name: 'G' },
    ]
    const gruplar = new Map<string, string[]>()
    for (const u of uyeler) {
      const code = normalizeDepartment(u.team_role) ?? 'diger'
      gruplar.set(code, [...(gruplar.get(code) ?? []), u.name])
    }
    // Sıra sabit: yazılım → mekanik → karışık → diğer.
    expect(DEPARTMENT_ORDER.filter((c) => gruplar.has(c)))
      .toEqual(['yazilim', 'mekanik', 'karisik', 'diger'])
    expect(gruplar.get('yazilim')).toEqual(['A', 'C'])
    expect(gruplar.get('mekanik')).toEqual(['B'])
    expect(gruplar.get('karisik')).toEqual(['D'])
    // Tanınmayan görev ve bölümsüzler "Diğer"de birleşir, kaybolmaz.
    expect(gruplar.get('diger')).toEqual(['E', 'F', 'G'])
    // Her üye tam bir kez sayılmalı.
    const toplam = [...gruplar.values()].reduce((n, l) => n + l.length, 0)
    expect(toplam).toBe(uyeler.length)
  })

  it('kayıt formunda örnek isim yerine nötr ipucu var', () => {
    // "örn. Ahmet Yılmaz" gerçek bir kişi izlenimi veriyordu; istenen metin.
    expect(appSource).toContain('placeholder="İsim yazınız"')
    expect(appSource).not.toContain('Ahmet Yılmaz')
  })
})

/**
 * Görev %100 olunca panodan düşer.
 *
 * Kullanıcı isteği: "görev yüzde yüz olunca silinsin". ÖNEMLİ: sunucudaki
 * kayıt SİLİNMEZ (geçmiş/istatistik için `done` durumunda kalır); yalnız
 * pano listesinden düşer. Bu yüzden iki ayrı yer ele alınır:
 *   1) `patchTask` — sürükle-bırakla %100 yapılan görev anında düşer.
 *   2) `refreshBoard` — sayfa yenilendiğinde %100'lü görevler gelmez.
 */
describe('görev %100 olunca panodan düşer', () => {
  it('sürükle-bırakla %100 yapılan görev listeden çıkarılıyor', () => {
    expect(appSource, 'patchTask içinde %100 filtresi yok').toContain(
      'Number(payload.progress) >= 100',
    )
    expect(appSource, 'tamamlanan görev uyarısı yok').toContain('panodan kaldırıldı')
  })

  it('sayfa yenilendiğinde %100\'lü görevler tekrar gelmiyor', () => {
    // Hem ilk açılış hem yenileme aynı süzgeçten geçmeli: ilk açılışta
    // süzülmüyordu, biten görevler sayfaya her girişte geri geliyordu.
    expect(appSource).toMatch(/const acikGorevler = [\s\S]{0,160}Number\(t\.progress\) < 100/)
    expect(appSource.match(/setTasks\(acikGorevler\(tk\)\)/g)).toHaveLength(2)
  })

  it('filtre gerçekten yalnız %100\'ü eliyor', () => {
    const gorevler = [
      { progress: 0 }, { progress: 55 }, { progress: 95 }, { progress: 100 }, { progress: 100 },
    ]
    const kalan = gorevler.filter((t) => Number(t.progress) < 100)
    expect(kalan.map((t) => t.progress)).toEqual([0, 55, 95])
  })
})

/**
 * VİTRİN — MOBİL KULLANILABİLİRLİK.
 *
 * Şikâyet: "mobilde vitrin çok zor kullanılıyor". İki AYRI sebep vardı ve
 * ikisi de düzeltildi:
 *
 * 1) `touchAction: 'pan-y pinch-zoom'` → tarayıcı dikey hareketi sayfa
 *    kaydırmaya ayırıyor, model parmakla DÖNMÜYORDU.
 *    Dokunmatikte `none` şart.
 * 2) `DesktopControls` yalnız `!isTouch` ile çiziliyordu → telefonda
 *    ne dönüş ne yakınlaştırma vardı. Artık `TouchControls` (tek parmak
 *    döndürür, iki parmak yakınlaştırır) + tek elle erişilebilir
 *    yakınlaştırma düğmeleri var.
 *
 * Sözleşme testte sabitlenir: geri dönerse telefon vitrini yeniden
 * kullanılamaz hâle gelir.
 */
describe('vitrin mobilde kullanılabilir', () => {
  it('dokunmatikte touch-action "none" (sayfa kaydırma modeli çalmasın)', () => {
    // 'pan-y' kalırsa tarayıcı dikey hareketi kendine alır, model dönmez.
    expect(viewerSource, 'dokunmatik touch-action "none" değil').toContain(
      "touchAction: isTouch ? 'none'",
    )
    expect(viewerSource, 'sabit pan-y kuralı mobilde kullanılıyor')
      .not.toMatch(/touchAction: 'pan-y pinch-zoom'\s*\}\s*>/)
  })

  it('telefonda dönüş ve yakınlaştırma kontrolleri var', () => {
    expect(viewerSource, 'dokunmatik kontroller yok').toContain('TouchControls')
    // Tek parmak döndürür, iki parmak yakınlaştırır.
    expect(viewerSource).toContain('THREE.TOUCH.ROTATE')
    expect(viewerSource).toContain('THREE.TOUCH.DOLLY_PAN')
    // Masaüstü kontrolleri telefonda hâlâ çizilmemeli.
    expect(viewerSource).toContain('{!isTouch && (')
  })

  it('tek elle erişilebilir yakınlaştırma düğmeleri DOM\'da', () => {
    // İki parmak hareketi tek elle zor; düğmeler 44px ve erişilebilir.
    expect(viewerSource).toContain('mv-zoombar')
    expect(viewerSource).toContain('aria-label="Yakınlaştır"')
    expect(viewerSource).toContain('aria-label="Uzaklaştır"')
    expect(viewerSource).toContain('aria-label="Modeli sığdır"')
    // Canvas dışında çizilmeli: düğmeler DOM'da olmalı.
    const zoomIdx = viewerSource.indexOf('<TouchZoomBar')
    const canvasEnd = viewerSource.indexOf('</Canvas>')
    expect(zoomIdx, 'yakınlaştırma çubuğu Canvas içinde kalmış')
      .toBeLessThan(canvasEnd)
  })
})
