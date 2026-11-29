import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChatWidget, PIN_PRESETS } from './Modules'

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
    // Sekme etiketi: emoji kaldırıldı, metin aynı.
    expect(modulesSource).toMatch(/onClick=\{\(\) => setSekme\('ozel'\)\}\s*>\s*Özel/)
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

  it('mesaj sınırı: üstte uyarı şeridi + şimdi temizle düğmesi', () => {
    // Backend `PRIVATE_DIALOG_LIMIT = 200`; arayüz eşiğin üstünde uyarır.
    expect(modulesSource, 'sınır sabiti yok').toContain('OZEL_SINIR = 200')
    expect(modulesSource, 'uyarı eşiği yok').toContain('OZEL_UYARI_ESIGI = 180')
    expect(modulesSource, 'uyarı şeridi yok').toContain('ozel-uyari')
    // Kullanıcı isterse diyaloğu baştan silebilir (DELETE ucu).
    expect(modulesSource).toContain('diyaloguTemizle')
    expect(modulesSource).toMatch(
      /request\(`\/api\/v1\/chat\/private\/\$\{aktif\.id\}`,\s*\{\s*method: 'DELETE'/,
    )
  })

  it('sabitlemeye "Sınırsız" seçeneği eklenir (9999 tarihli pinned_until)', () => {
    const presets = PIN_PRESETS.map((p) => p.label)
    expect(presets, 'Sınırsız seçeneği olmalı').toContain('Sınırsız')
    const sinirsiz = PIN_PRESETS.find((p) => p.label === 'Sınırsız')!
    expect(sinirsiz.unlimited, 'unlimited işaretli olmalı').toBe(true)
    // days null → backend 422 yemesin diye pinned_until gönderilir.
    expect(sinirsiz.days).toBeNull()
    expect(modulesSource).toContain("pinned_until: '9999-12-31T23:59:59Z'")
    expect(modulesSource).toContain('sabitle(m.id, p.days, p.unlimited)')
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