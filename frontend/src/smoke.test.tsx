import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ContentSkeleton, ShortcutHelp, ToastStack } from './Dialogs'

describe('frontend smoke', () => {
  it('runs', () => expect(true).toBe(true))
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

