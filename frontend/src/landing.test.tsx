import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PublicHome } from './App'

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

  it('kod arşivi bilgilendirir, giriş düğmesi istemez', () => {
    expect(html).toContain('id="kod-arsivi"')
    expect(html).toContain('Üyelere Özel Kod Arşivi')
    expect(html).not.toContain('Giriş yap ve projeleri gör')
    expect(html).not.toContain('Panele dön ve projeleri gör')
  })

  it('iletişim metni güncel', () => {
    expect(html).toContain('Kulüp üyeliği, ekipman talepleri ve iş birliği için bizimle iletişime geçin.')
    expect(html).not.toContain('bize yazın')
  })
})