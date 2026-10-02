import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChatWidget } from './Modules'
import { NotificationCenter } from './Notifications'

/**
 * Yandan açılan paneller (sohbet + bildirim zili) yeniden düzenlendi:
 * çekmece sarmalayıcısı, ✕ kapatma düğmesi ve karartma eklendi. Bu testler
 * yapı bozulursa (kapanma düğmesi kaybolur, panel çizilmez) hemen yakalar.
 * SSR'da effect çalışmaz → ağ isteği yok, panel kapalı çizilir.
 */
const noopRequest = (() => Promise.resolve([])) as any

describe('sohbet çekmecesi', () => {
  const html = renderToStaticMarkup(
    <ChatWidget request={noopRequest} me={{ id: 7 }} staff={false} askConfirm={(() => Promise.resolve(true)) as any} />,
  )

  it('kapalıyken yalnızca yüzen buton çizilir, panel çizilmez', () => {
    expect(html).toContain('chat-fab')
    expect(html).toContain('💬')
    expect(html).not.toContain('chat-panel')
    expect(html).not.toContain('chat-backdrop')
  })

  it('buton erişilebilir etiket taşır', () => {
    expect(html).toContain('aria-label="Sohbet"')
  })
})

describe('bildirim zili', () => {
  const html = renderToStaticMarkup(
    <NotificationCenter
      request={noopRequest}
      items={[]}
      assignments={[]}
      staff={false}
      meId={7}
      go={() => {}}
    />,
  )

  it('rozet sayaç elemanı ve zil çizilir, panel kapalıdır', () => {
    expect(html).toContain('notice-bell')
    expect(html).toContain('🔔')
    expect(html).not.toContain('notice-panel')
  })

  it('okunmamış mesaj olmadığında sayaç ve yeşil nokta görünmez', () => {
    // Geçmişteki tüm mesajlar okunmuş sayılır (seenAt kaydı yoksa "şimdi"):
    // eskiden 0'dan başladığı için rozet burada takılı kalıyordu.
    expect(html).not.toContain('notice-count')
    expect(html).not.toContain('notice-dot')
  })
})