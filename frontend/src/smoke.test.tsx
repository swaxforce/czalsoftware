import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ContentSkeleton, NEW_VALUE_PREFIX, ShortcutHelp, ToastStack, isNewValue, newValueText } from './Dialogs'
import { SPOTLIGHT_TARGET_CLASSES } from './ui/Spotlight'

describe('frontend smoke', () => {
  it('runs', () => expect(true).toBe(true))
})

/**
 * İmleç takipli aydınlatma: istek "her dikdörtgenin üstüne gelince
 * mouse'un olduğu yer parlasın". Yeni yüzey eklendiğinde buraya da
 * eklenmeli, yoksa o kart aydınlanmaz.
 */
describe('imleç aydınlatma kapsamı', () => {
  it('temel kart sınıfları listede', () => {
    for (const cls of ['.code-card', '.feature-card', '.public-card', '.note-card']) {
      expect(SPOTLIGHT_TARGET_CLASSES, `${cls} kapsam dışı`).toContain(cls)
    }
  })

  it('her hedef `.` ile başlar (CSS seçici olarak geçerli)', () => {
    // Bir güncel sınıf noktasız yazılırsa `closest()` sessizce hiçbir şey
    // bulmaz ve aydınlatma sessizce çalışmaz.
    for (const cls of SPOTLIGHT_TARGET_CLASSES) {
      expect(cls.startsWith('.'), `${cls} nokta ile başlamıyor`).toBe(true)
    }
  })

  it('tekrar eden sınıf yok', () => {
    expect(new Set(SPOTLIGHT_TARGET_CLASSES).size).toBe(SPOTLIGHT_TARGET_CLASSES.length)
  })
})

/**
 * Arayüz bileşenleri sunucu tarafında da çizilebilmeli: bu testler
 * "bileşen çöktü / yanlış class" hatalarını derlemeden önce yakalar.
 */
describe('arayüz bileşenleri', () => {
  it('ToastStack başarı ve hata şeritlerini erişilebilir şekilde çizer', () => {
    const html = renderToStaticMarkup(
      <ToastStack
        notice="Ürün güncellendi."
        error="Sunucuya ulaşılamadı."
        onDismissNotice={() => {}}
        onDismissError={() => {}}
      />,
    )
    expect(html).toContain('role="status"')
    expect(html).toContain('role="alert"')
    expect(html).toContain('Ürün güncellendi.')
    expect(html).toContain('Sunucuya ulaşılamadı.')
  })

  it('ToastStack boşken hiçbir şey çizmez', () => {
    const html = renderToStaticMarkup(
      <ToastStack notice="" error="" onDismissNotice={() => {}} onDismissError={() => {}} />,
    )
    expect(html).toBe('')
  })

  it('ContentSkeleton yükleniyor durumunu duyurur ve iskelet kutuları üretir', () => {
    const html = renderToStaticMarkup(<ContentSkeleton slowHint label="Veriler getiriliyor…" />)
    expect(html).toContain('aria-busy="true"')
    expect(html).toContain('skeleton-card')
    expect(html).toContain('sunucu')
  })

  it('ShortcutHelp kısayol listesini gösterir ve kapalıyken çizilmez', () => {
    expect(renderToStaticMarkup(<ShortcutHelp open={false} onClose={() => {}} />)).toBe('')
    const html = renderToStaticMarkup(<ShortcutHelp open onClose={() => {}} />)
    expect(html).toContain('Klavye kısayolları')
    expect(html).toContain('<kbd>')
    expect(html).toContain('role="dialog"')
  })
})

/**
 * "Yaz & seç" combo alani: kullanici listede olmayan bir kategori/konum yazdiginda
 * deger `new:Ad` on ekiyle gelir; App bunu backend'e yazip id ile degistirir.
 */
describe('combo yeni deger kalinbi', () => {
  it('new: on eki varsa yeni deger sayilir, normal secim sayilmaz', () => {
    expect(isNewValue(NEW_VALUE_PREFIX + 'Osciloskop')).toBe(true)
    expect(isNewValue('42')).toBe(false)
    expect(isNewValue(undefined)).toBe(false)
    expect(isNewValue('')).toBe(false)
  })

  it('deger metni on ektirilmis olarak geri gelir', () => {
    expect(newValueText(NEW_VALUE_PREFIX + 'Osciloskop')).toBe('Osciloskop')
    expect(newValueText('7')).toBe('7')
    expect(newValueText(undefined)).toBe('')
  })
})

