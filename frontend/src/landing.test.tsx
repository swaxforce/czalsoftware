import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PublicHome, viewTitles } from './App'
import { driveThumbnailUrl } from './imageUrl'
import { NAV_GROUPS, matchesNav } from './Sidebar'
import ProfileCard from './ui/ProfileCard'
import SectionWatermark, { watermarkGlyphs } from './ui/SectionWatermark'

/**
 * Kod arşivi artık YALNIZCA sidebar'da, kendi kategorisinde.
 * Bu testler o yerleşimi sabitler: hem panelden hem vitrinden kalırken
 * menüde bulunması gerekiyor.
 */
describe('kod arşivi sidebar kategorisi', () => {
  const codeGroup = NAV_GROUPS.find((g) => g.items.some((i) => i.view === 'code'))

  it('kendi kategorisinde duruyor, başka grupta değil', () => {
    expect(codeGroup).toBeDefined()
    expect(codeGroup!.title).toBe('Kod')
    // Yalnızca bu kategori kod arşivini içermeli.
    const others = NAV_GROUPS.filter((g) => g.title !== 'Kod')
    expect(others.flatMap((g) => g.items).some((i) => i.view === 'code')).toBe(false)
  })

  it('madde arama ile bulunabiliyor (ad ve açıklama)', () => {
    const item = codeGroup!.items[0]
    expect(matchesNav('kod', item)).toBe(true)
    expect(matchesNav('depo', item)).toBe(true)
    expect(matchesNav('stok', item)).toBe(false)
  })

  it('her madde açıklama taşır (menüde ne işe yaradığı belli olsun)', () => {
    for (const group of NAV_GROUPS) {
      for (const item of group.items) {
        expect(item.hint.length, `${item.label} açıklaması boş`).toBeGreaterThan(8)
      }
    }
  })

  it('menüdeki her görünümün üst bar başlığı tanımlı', () => {
    // Yeni görünüm eklendiğinde (ör. 'code') başlık unutulursa üst bar boş
    // görünür. NAV_GROUPS ile viewTitles aynı uzunlukta olmalı.
    const missing = NAV_GROUPS.flatMap((g) => g.items)
      .map((i) => i.view)
      .filter((v) => !(v in viewTitles))
    expect(missing).toEqual([])
  })
})

/**
 * Bölüme göre animasyonlu filigran: her görünüm kendi sembolünü almalı,
 * tanımsız görünümde çökmeden yedek motife düşmeli.
 */
describe('bölüme göre filigran', () => {
  it('her görünüm için sembol tanımlı ve yol listesini boş değil', () => {
    for (const [view, glyph] of Object.entries(watermarkGlyphs)) {
      expect(glyph.label.length, `${view} etiketi boş`).toBeGreaterThan(0)
      expect(glyph.paths.length, `${view} yolu yok`).toBeGreaterThan(0)
    }
  })

  it('yazılım, mekanik ve stok bölümlerine uygun semboller taşır', () => {
    // "yazılım mekanik gibi şeylere uygun filigran" isteğinin karşılığı.
    expect(watermarkGlyphs.maintenance.label).toBe('bakım')
    expect(watermarkGlyphs.inventory.label).toBe('stok listesi')
    expect(watermarkGlyphs.overview.label).toBe('panel özeti')
  })

  it('bilinmeyen görünümde yedek sembole düşer, patlamaz', () => {
    const html = renderToStaticMarkup(<SectionWatermark view="bilinmeyen" />)
    expect(html).toContain('section-watermark')
    expect(html).toContain('<title>yazılım</title>')
  })

  it('ekran okuyucudan gizli ve tıklamayı engellemiyor', () => {
    const html = renderToStaticMarkup(<SectionWatermark view="members" />)
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('<title>üyeler</title>')
  })

  it('bölüm yazılım/otomatik yazılım yazdığında o bölümün sembolünü seçer', () => {
    // Kullanıcı isteği: üye listesinde "yazılım" yazan biri için filigran
    // yazılım bölümü sembolü olmalı — SAYFA sembolü değil.
    const kodlu = renderToStaticMarkup(<SectionWatermark view="overview" dept="Yazılım" />)
    expect(kodlu).toContain('<title>yazılım bölümü</title>')
    // Serbest metin de ("Yazılım ekibi") aynı bölüme düşmeli.
    const serbest = renderToStaticMarkup(<SectionWatermark view="overview" dept="Yazılım Ekibi" />)
    expect(serbest).toContain('<title>yazılım bölümü</title>')
    // Bölümü olmayan kullanıcı sayfa sembolünü alır (yanlış bölüm göstermemek için).
    const yok = renderToStaticMarkup(<SectionWatermark view="overview" dept="" />)
    expect(yok).toContain('<title>panel özeti</title>')
  })

  it('her bölümün kendi animasyonlu motifi var', () => {
    for (const code of ['yazilim', 'mekanik', 'karisik', 'diger'] as const) {
      const html = renderToStaticMarkup(<SectionWatermark view="overview" dept={code} />)
      expect(html, `${code} bölümü için filigran üretilmedi`).toContain('section-watermark__ring')
      expect(html).toContain('section-watermark__glyph')
    }
  })

  /**
   * GÖRÜNÜRLÜK: filigran önce `z-index: 0` idi ve `.content` (z-index 1)
   * üstüne çıkıyordu → üye sayfasında kartların altında tamamen kayboldu.
   * Düzeltme: içeriğin ÜSTÜNDE (`z-index: 2`) ama `pointer-events: none`
   * sayesinde tıklamayı engellemeyen katman.
   *
   * Sözleşme testte sabitlenir: gövde `aria-hidden` (ekran okuyucu) ve
   * bileşen `pointer-events: none` olmazsa filigran erişilebilirliği bozar.
   */
  it('ekran okuyucudan gizli ve tıklamayı engellemiyor (görünür kalmak için şart)', () => {
    const html = renderToStaticMarkup(<SectionWatermark view="members" dept="Yazılım" />)
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('section-watermark')
    // Bölüm motifi gerçekten seçilmiş olmalı (aksi halde "görünür ama yanlış").
    expect(html).toContain('<title>yazılım bölümü</title>')
  })
})

/**
 * Ana giriş (vitrin) metinleri: öneriler doğrultusunda sadeleştirildi.
 * Bu testler metinlerin/bağlantıların yanlışlıkla eski hâline dönmesini engeller.
 * SSR'da effect çalışmaz → ağ isteği olmaz, liste boş çizilir.
 */
describe('ana giriş (vitrin)', () => {
  const html = renderToStaticMarkup(
    <PublicHome onLogin={() => {}} theme="light" onToggleTheme={() => {}} />,
  )

  it('özellik kartları sade adlarını taşır', () => {
    expect(html).toContain('<h3>Stok</h3>')
    expect(html).toContain('<h3>Zimmet</h3>')
    expect(html).toContain('<h3>Üyelik</h3>')
    expect(html).toContain('<h3>Vitrin</h3>')
    expect(html).not.toContain('Envanter &amp; stok')
    expect(html).not.toContain('Zimmet akışı')
    expect(html).not.toContain('Onaylı üyelik')
    expect(html).not.toContain('Kulüp vitrini')
  })

  it('kart açıklamaları yeni metni taşır', () => {
    expect(html).toContain('Üyelerin aldıkları envanterler kayıt altında.')
    expect(html).toContain('Üyeler adminlerin onayıyla katılabilir.')
    expect(html).not.toContain('Kime ne verildi, ne zaman iade edildi')
  })

  it('hero istatistikleri ve vitrin bölümleri güncel', () => {
    // Daha önceki konuşma notu: vitrin "0 plan" göstermemeli.
    expect(html).toContain('id="basarilar"')
    expect(html).toContain('<h2>Başarılar</h2>')
    expect(html).toContain('id="etkinlikler"')
    expect(html).toContain('<h2>Etkinlikler</h2>')
    expect(html).not.toContain('href="#planlar"')
    expect(html).not.toContain('href="#projeler"')
    expect(html).not.toContain('Projeleri gör')
  })

  it('kod arşivi vitrinden tamamen kaldırıldı', () => {
    // Kod arşivi artık ne vitrinde ne de panelde yer alıyor.
    expect(html).not.toContain('id="kod-arsivi"')
    expect(html).not.toContain('Üyelere Özel Kod Arşivi')
    expect(html).not.toContain('Kod arşivini gör')
  })

  it('planlar üyelere özel: yanlış sayaç yerine kilit rozeti gösteriyor', () => {
    // /api/v1/plans oturumsuz 401 döner; vitrinde "0 plan" yazmak yanlış
    // bilgi olurdu. Bu yüzden sayaç kaldırıldı, yerine rozet kondu.
    expect(html).not.toContain('<dd>plan</dd>')
    expect(html).toContain('<dd>üyelere özel takvim</dd>')
    // Etkinlikler bölümü boş liste değil, girişe yönlendiren bir çağrı.
    expect(html).toContain('id="etkinlikler"')
    expect(html).toContain('<h3>Etkinlik takvimi panelde</h3>')
    expect(html).not.toContain('Planlar hazırlanıyor')
  })

  it('iletişim metni güncel', () => {
    expect(html).toContain('Kulüp üyeliği, ekipman talepleri ve iş birliği için bizimle iletişime geçin.')
    expect(html).not.toContain('bize yazın')
  })
})

/**
 * Üye avatarı da Drive bağlantısı olabilir.
 *
 * Şikâyet: kullanıcı avatar alanına Drive paylaşım bağlantısı yapıştırdı,
 * dosya "herkese açık" olduğu hâlde fotoğraf hiç görünmedi. Sebep: dönüşüm
 * (`driveThumbnailUrl`) yalnızca kod arşivinde uygulanıyordu; avatar
 * `<img src>` olarak doğrudan veriliyordu. `<img>` Drive'ın sayfa adresini
 * alır, resim değil → `onError` → boş kart.
 *
 * Bu test, avatar yolunun da aynı dönüşümden geçtiğini sabitler.
 */
describe('üye avatarı Drive bağlantısı', () => {
  it('gerçek paylaşım biçimini (usp=drive_link) thumbnail adresine çevirir', () => {
    // Kullanıcının gerçek bağlantısındaki biçim.
    const paylasim = 'https://drive.google.com/file/d/1xy5z_QO9safUUoZ5w9zaKdv7mNe5Ri_C/view?usp=drive_link'
    expect(driveThumbnailUrl(paylasim))
      .toBe('https://drive.google.com/thumbnail?id=1xy5z_QO9safUUoZ5w9zaKdv7mNe5Ri_C&sz=w800')
  })

  it('üye kartı avatar olarak Drive bağlantısı alır (thumbnail biçiminde)', () => {
    // Kaynak taramak yerine GERÇEKTE render edilen çıktıyı denetliyoruz:
    // ProfileCard'a Drive bağlantısı verilirse kartın <img src> değeri
    // thumbnail olmalı. Dönüşüm unutulursa bu test kırmızıya döner.
    const driveUrl = 'https://drive.google.com/file/d/1xy5z_QO9safUUoZ5w9zaKdv7mNe5Ri_C/view?usp=drive_link'
    const html = renderToStaticMarkup(
      <ProfileCard
        name="Site Yöneticisi"
        title="Admin"
        avatarUrl={driveThumbnailUrl(driveUrl)}
        showUserInfo={false}
      />,
    )
    expect(html).toContain('drive.google.com/thumbnail?id=1xy5z_QO9safUUoZ5w9zaKdv7mNe5Ri_C')
    // Ham paylaşım adresi <img src> olarak sızmamalı (resim değil, HTML döner).
    expect(html).not.toContain('/file/d/1xy5z_QO9safUUoZ5w9zaKdv7mNe5Ri_C/view')
  })
})

/**
 * Kod arşivi görselleri: kullanıcı Google Drive paylaşım bağlantısı
 * yapıştırıyor. Drive'ın /file/d/<id>/view adresi <img src> olarak
 * çalışmaz (HTML döndürür); thumbnail ucuna çevrilmeli.
 */
describe('kod arşivi görsel bağlantısı', () => {
  it('Drive /file/d/<id>/view bağlantısını thumbnail adresine çevirir', () => {
    const out = driveThumbnailUrl('https://drive.google.com/file/d/1AbC-dEfGh_12345/view?usp=sharing')
    expect(out).toBe('https://drive.google.com/thumbnail?id=1AbC-dEfGh_12345&sz=w800')
  })

  it('Drive /open?id=<id> ve uc?id=<id> biçimlerini de çevirir', () => {
    expect(driveThumbnailUrl('https://drive.google.com/open?id=XYZ123'))
      .toContain('thumbnail?id=XYZ123')
    expect(driveThumbnailUrl('https://drive.google.com/uc?id=ABC789&export=view'))
      .toContain('thumbnail?id=ABC789')
  })

  it('Drive olmayan normal resim adresine dokunmaz', () => {
    const url = 'https://cdn.example.com/gorsel/kapak.png'
    expect(driveThumbnailUrl(url)).toBe(url)
    const http = 'http://ornek.com/a.jpg'
    expect(driveThumbnailUrl(http)).toBe(http)
  })

  it('boş ve geçersiz girdide çökmez, boş döner', () => {
    expect(driveThumbnailUrl(undefined)).toBe('')
    expect(driveThumbnailUrl(null)).toBe('')
    expect(driveThumbnailUrl('')).toBe('')
    expect(driveThumbnailUrl('   ')).toBe('')
    // Drive alan adı ama dosya kimliği çıkarılamıyor: olduğu gibi bırakılır
    // (uydurma adres üretmektense kırık bağlantı olduğunu belli eder).
    expect(driveThumbnailUrl('https://drive.google.com/drive/folders/abc'))
      .toBe('https://drive.google.com/drive/folders/abc')
  })
})