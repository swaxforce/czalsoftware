import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PublicHome, viewTitles } from './App'
import { NAV_GROUPS, matchesNav } from './Sidebar'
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

  it('bölüm adları sadeleşti, planlar/projeler bağlantıları kaldırıldı', () => {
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