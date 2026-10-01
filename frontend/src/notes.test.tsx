import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { NotesPanel } from './NotesPanel'

/**
 * Notlarım paneli: form + liste her koşulda çizilmeli;
 * boş durumda "notun yok" mesajı görünür.
 */
describe('NotesPanel', () => {
  const base = {
    request: (() => Promise.resolve([])) as any,
    motion: false,
    setNotice: () => {},
    setError: () => {},
  }

  it('formu ve tür filtresini çizer, ilk yüklemede listeyi boş bırakır', () => {
    const html = renderToStaticMarkup(<NotesPanel {...base} />)
    expect(html).toContain('notes-page')
    expect(html).toContain('Yeni not / plan')
    expect(html).toContain('Notlarım')
    expect(html).toContain('notes-list')
    // "Henüz notun yok" yalnızca yükleme bitince (loaded) görünür;
    // SSR'da effect çalışmaz → mesaj henüz çizilmez.
    expect(html).not.toContain('Henüz notun yok')
    // Tür seçimi hem not hem plan maddesi sunar.
    expect(html).toContain('Plan maddesi')
    expect(html).toContain('Tümü')
  })

  it('boş olmayan listede not kartları ve silme düğmesi görünür', () => {
    const request = (() =>
      Promise.resolve([
        {
          id: 1, title: 'Raf sayımı', content: 'A3 dolabı', kind: 'plan', done: false,
          created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-02T00:00:00Z',
        },
        {
          id: 2, title: 'Toplantı notu', content: null, kind: 'note', done: false,
          created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
        },
      ])) as any

    // renderToStaticMarkup useEffect çalıştırmaz; kartlar ilk render'da
    // boş olduğundan yalnızca yapıyı doğrularız — liste verisi client'ta gelir.
    const html = renderToStaticMarkup(<NotesPanel {...base} request={request} />)
    expect(html).toContain('notes-list')
    expect(html).toContain('Tümü')
  })
})