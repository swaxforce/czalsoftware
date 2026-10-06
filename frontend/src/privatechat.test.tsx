import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChatWidget } from './Modules'

import modulesSource from './Modules.tsx?raw'

/**
 * Özel sohbet (kişiler arası DM) sözleşmesi.
 *
 * Kullanıcı talebi: "kişilerin kendi arasında konuşabilmesi veya öğrencilerin
 * kendi içinde konuşabilmesi". Bu testler arayüz parçaları bozulursa
 * (sekme kaybolursa, uç çağrısı unutulursa, okunmamış rozeti hesaplanmazsa
 * hemen yakalar. SSR'da effect çalışmaz → ağ isteği yok, panel kapalı çizilir.
 */
const noopRequest = (() => Promise.resolve([])) as any

describe('özel sohbet — ChatWidget sözleşmesi', () => {
  it('Kulüp ↔ Özel sekme çubuğu kaynakta mevcut', () => {
    expect(modulesSource, 'sekme çubuğu yok').toContain('chat-tabs')
    expect(modulesSource).toContain("setSekme('kulup')")
    expect(modulesSource).toContain("setSekme('ozel')")
    expect(modulesSource).toContain('🔒 Özel')
  })

  it('özel sohbet uçları doğru çağrılıyor', () => {
    // Konuşma listesi (rozet kaynağı).
    expect(modulesSource).toContain('/api/v1/chat/private/conversations')
    // Mesaj gönderme + diyaloğu çekme (yol parametresiyle).
    expect(modulesSource).toMatch(/\/api\/v1\/chat\/private\/\$\{aktif\.id\}/)
    expect(modulesSource).toMatch(/\/api\/v1\/chat\/private\/\$\{userId\}/)
    // Yeni konuşma için üye dizini.
    expect(modulesSource).toContain('/api/v1/auth/directory')
  })

  it('okunmamış hem kulüp hem özel mesajlardan hesaplanır', () => {
    expect(modulesSource, 'özel okunmamış toplamı yok')
      .toContain('ozelOkunmamis')
    expect(modulesSource, 'rozet iki kaynaktan gelmeli')
      .toMatch(/unreadIds\.length \+ ozelOkunmamis/)
    // Konuşma listesi 20 sn'de bir tazelenir (rozet canlı kalsın).
    expect(modulesSource).toMatch(/usePolling\(loadConvs, 20000/)
  })

  it('okundu işareti yalnızca kullanıcı pencereyi açınca atılır', () => {
    // Yoklamada `okunduIsaretle=false`: kullanıcı görmeden rozet düşmez.
    expect(modulesSource).toContain('loadOzelThread(aktif.id, false)')
    expect(modulesSource).toMatch(/loadOzelThread\(userId: number, okunduIsaretle = true\)/)
  })

  it('kapalıyken yalnızca yüzen buton çizilir (SSR)', () => {
    const html = renderToStaticMarkup(
      <ChatWidget request={noopRequest} me={{ id: 7 }} staff={false}
        askConfirm={(() => Promise.resolve(true)) as any} />,
    )
    expect(html).toContain('chat-fab')
    expect(html).not.toContain('chat-panel')
  })
})