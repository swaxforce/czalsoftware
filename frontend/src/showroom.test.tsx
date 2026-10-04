import { describe, expect, it } from 'vitest'
import { NAV_GROUPS } from './Sidebar'
import { SHOWROOM_MODELS, SHOWROOM_VIEWER_PROPS, viewTitles } from './App'
import { defaultChatResetAt } from './Modules'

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
import appSource from './App.tsx?raw'
import viewerSource from './ModelViewer.tsx?raw'
import modulesSource from './Modules.tsx?raw'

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
    ['reset-new-password', 'showPassword'],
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

  it('oyuncu birden fazla model sunar (varsayılan oyuncak araba)', () => {
    expect(SHOWROOM_MODELS.length, 'model listesinde 2+ model olmalı').toBeGreaterThanOrEqual(2)
    expect(SHOWROOM_MODELS[0].id, 'varsayılan model oyuncak araba olmalı').toBe('toycar')
    // Her model gerçek bir glTF dosyasına işaret etmeli (.glb/.gltf/.fbx/.obj).
    for (const m of SHOWROOM_MODELS) {
      expect(m.url, `${m.id} model URL'si geçersiz`).toMatch(/^https:\/\/\S+\.(glb|gltf|fbx|obj)$/)
      expect(m.label.length, `${m.id} etiketi boş`).toBeGreaterThan(0)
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
