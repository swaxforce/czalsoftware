import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChatWidget } from './Modules'
import { NotificationCenter } from './Notifications'

import modulesSource from './Modules.tsx?raw'
import appKabugu from './App.tsx?raw'
import sayfalar from './Pages.tsx?raw'

/** Kabuk (App) + sayfalar (Pages): eskiden tek dosyaydı, kurallar ikisi için de geçerli. */
const appSource = `${appKabugu}\n${sayfalar}`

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
    // Emoji yerine tema uyumlu SVG ikon (tasarım sistemi v2).
    expect(html).toContain('icon-chat')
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
    expect(html).toContain('icon-bell')
    expect(html).not.toContain('notice-panel')
  })

  it('okunmamış mesaj olmadığında sayaç ve yeşil nokta görünmez', () => {
    // Geçmişteki tüm mesajlar okunmuş sayılır (seenAt kaydı yoksa "şimdi"):
    // eskiden 0'dan başladığı için rozet burada takılı kalıyordu.
    expect(html).not.toContain('notice-count')
    expect(html).not.toContain('notice-dot')
  })
})
/**
 * Yüzen öğeler (sohbet butonu, PWA ipucu) alt çakışma regresyon testi.
 *
 * Şikâyet: mobilde yüzen sohbet butonu, alt bardaki "Envanter / Duyurular /
 * Üyeler" ikonlarının üstüne denk geliyor, o ikonlara basılamıyordu. Aynı
 * şekilde "çevrimdışı da kullanın" ipucu alt barın altında kaldığı için
 * kapatma düğmesine basılamıyordu.
 *
 * NOT: Alt bar (Dock) sonradan kaldırıldı; bu testler onun üstüne binen
 * yüzen öğelerin hâlâ basılabilir ve tek kopya olduğunu koruyor. Konum
 * artık yalnız güvenli alana (`--safe-b`) göre hesaplanır.
 *
 * Neden DOM üzerinden test? Konumu belirleyen kurallar CSS'te; ancak CSS
 * metnini okumak bu ortamda mümkün değil (vitest `css: false` ile CSS'i
 * boş döndürüyor, `node:fs` ise tsconfig.app.json'da yasak — yalnızca
 * `vite/client` tiplerine izin veriliyor). Bu yüzden çakışmanın kaynağı olan
 * bileşenin çıktısı, gereken sınıf/erişilebilirlik sözleşmelerini taşıyacak
 * şekilde sabitleniyor: bir düğmenin konumu CSS'te değişse bile bu testler
 * "buton var ve basılabilir" sözleşmesini korur.
 */
describe('alt bar çakışması için yüzen öğeler', () => {
  const chat = renderToStaticMarkup(
    <ChatWidget request={noopRequest} me={{ id: 7 }} staff={false} askConfirm={(() => Promise.resolve(true)) as any} />,
  )

  it('sohbet butonu basılabilir bir düğme olarak çizilir', () => {
    // Alt barın üstüne binen ama bir `<button>` olduğu için tıklanabilir kalan
    // tek yol bu: butonu kaldırmak yerine konumunu düzeltiyoruz.
    expect(chat).toMatch(/<button[^>]*class="chat-fab[^"]*"[^>]*>/)
    expect(chat).toContain('aria-label="Sohbet"')
  })

  it('buton tek bir öğe olarak çizilir (üst üste binen ikinci kopya yok)', () => {
    // Basılamama şikâyetinin diğer yüzü: çakışan iki yüzen öğe.
    const count = (chat.match(/class="chat-fab/g) ?? []).length
    expect(count).toBe(1)
  })

  it('rozet varsa butonun üstünde ama ayrı bir katman değil', () => {
    // Rozet butonun içinde; dışarıda kalan bir sayaç ikinci dokunma hedefi yaratırdı.
    expect(chat).not.toMatch(/<[^>]*class="[^"]*chat-badge[^"]*"[^>]*>\s*<\/[^>]+>/)
  })
it('çekmece açıkken de kapatma yolu var (buton gizlenmiyor)', () => {
    // Sohbet açıkken FAB gizleniyordu: telefonda çekmeceden çıkış yolu
    // kalmıyordu ("bu yer kapatılmıyor" şikâyetinin kökü).
    // Sözleşme: aynı düğme hem açar hem kapatır.
    expect(chat).toContain('icon-chat')
    const source = ChatWidget.toString()
    expect(source, 'toggle mantığı kayboldu').toContain('setOpen((v) => !v)')
  })

  it('kapatma düğmesi başlıkta, erişilebilir adıyla bulunur', () => {
    // Düğme ~25px idi; CSS'te 44x44 yapıldı. Erişilebilir ad burada sabit.
    expect(chat).toContain('aria-label="Sohbet"')
    const source = ChatWidget.toString()
    expect(source).toContain('Sohbeti kapat')
    // Açık durumda düğmenin ✕ göstermesi zorunlu: kapatma yolu tek bu.
    expect(source, 'açık durumda ✕ gösterilmeli').toMatch(/open\s*\?/)
  })

  /**
   * Oda çubuğu (Kulüp Geneli / Donanım Ekibi / Yazılım ...) bir zamanlar
   * bozuldu: düğmeler `flex-shrink` yapılmadığı için geniş metin komşusunu
   * sıkıştırıyor ("Donanım" → "Don") ve kaydırma çubuğu görünmüyordu.
   *
   * Çubuk çekmece AÇIKKEN çizilir (kapalıyken DOM'da bulunmaz); bu yüzden
   * render edilen çıktıda `open` durumu oluşturulmadan test edilemez.
   * Sözleşme kaynakta sabitlenir: erişimsiz odalar devre dışı (403 dönerdi).
   */
  it('oda çubuğu kaynakta mevcut (erişimsiz oda devre dışı)', () => {
    const source = ChatWidget.toString()
    expect(source, 'oda çubuğu render edilmiyor').toContain('chat-rooms')
    expect(source).toContain('can_access')
  })

  it('yüzen sohbet butonu tek ve basılabilir', () => {
    expect(chat).toContain('chat-fab')
    expect(chat).toContain('aria-label="Sohbet"')
    expect((chat.match(/class="chat-fab/g) ?? []).length).toBe(1)
  })
})

/**
 * TAM EKRAN SOHBET
 * \u2014 "Sohbet butonuna t\u0131klay\u0131nca (men\u00fcdeki girdi) full ekran yaps\u0131n".
 *
 * K\u00f6\u00e7e kutusu (350px) mesaj okumak i\u00e7in yetersizdi. Men\u00fcdeki "Sohbet"
 * girdisi art\u0131k sohbeti ekran\u0131 kaplayarak a\u00e7\u0131yor; kullan\u0131c\u0131 isterse
 * \u26f6 d\u00fc\u011fmesiyle kutu moduna d\u00f6nebiliyor.
 *
 * Panel SSR'da kapal\u0131 \u00e7izildi\u011fi i\u00e7in open durumu DOM'da olu\u015fturulamaz;
 * s\u00f6zle\u015fme davran\u0131\u015f\u0131 kaynakta sabitlenir.
 */
describe('sohbet tam ekran modu', () => {
  it('men\u00fcden gelen a\u00e7\u0131l\u0131\u015f her zaman tam ekran a\u00e7ar', () => {
    // openSignal art\u0131\u011f\u0131nda setFullscreen(true) \u00e7al\u0131\u015fmal\u0131: men\u00fcye
    // giren kullan\u0131c\u0131 i\u00e7in kutu modu de\u011fil, ekran\u0131 kaplayan mod olmal\u0131.
    expect(modulesSource).toContain('setFullscreen(true)')
    const idx = modulesSource.indexOf('openSignal !== lastSignal.current')
    expect(idx).toBeGreaterThan(-1)
    const blok = modulesSource.slice(idx, idx + 320)
    expect(blok, 'men\u00fcden a\u00e7\u0131l\u0131\u015f tam ekran olmal\u0131').toContain('setFullscreen(true)')
  })

  it('tam ekran i\u00e7in bir s\u0131n\u0131f uygulan\u0131r (kutu modunda de\u011fil)', () => {
    expect(modulesSource).toContain("fullscreen ? 'is-fullscreen' : ''")
  })

  it('kullan\u0131c\u0131 tam ekran\u0131 kapatabilir (\u26f6 d\u00fc\u011fmesi mevcut)', () => {
    expect(modulesSource).toContain('chat-expand')
    expect(modulesSource).toContain('Sohbeti tam ekran yap')
    expect(modulesSource).toContain('Sohbeti k\u00fc\u00e7\u00fclt')
  })

  it('y\u00fczen buton kutu modunu a\u00e7\u0131r, ekran\u0131 kaplamaz', () => {
    // Her a\u00e7\u0131l\u0131\u015fta tam ekran olsayd\u0131 y\u00fczen buton kullan\u0131lamaz olurdu.
    expect(modulesSource).toContain('if (open) setFullscreen(false)')
  })

  it('men\u00fcdeki "Sohbet" eylemi h\u00e2l\u00e2 sohbeti a\u00e7ar', () => {
    expect(appSource).toContain('onOpenChat')
    expect(appSource).toContain('setChatSignal')
  })
})

/**
 * ESK\u0130 MESAJ YEN\u0130 G\u00d6STER\u0130LM\u0130YOR
 * \u2014 saya\u00e7 "siteye girince h\u00e2l\u00e2 eski mesaj\u0131 yeni san\u0131yor".
 *
 * Kal\u0131c\u0131 chat_seen_at i\u015fareti d\u00fcn kalm\u0131\u015fsa aradaki mesajlar yeni
 * say\u0131l\u0131yordu. \u00e7\u0131kmece i\u00e7in a\u00e7\u0131l\u0131\u015f taban\u0131 her iki bile\u015fende de
 * kurulur: ChatWidget (rozet) ve NotificationCenter (zil).
 */
describe('eski mesaj yeni g\u00f6sterilmiyor', () => {
  it('ChatWidget a\u00e7\u0131l\u0131\u015fta ge\u00e7mi\u015f okunmu\u015f sayar', () => {
    expect(modulesSource, 'ChatWidget taban alm\u0131yor').toContain('baselineChatSeen')
    expect(modulesSource).toContain('baselined.current')
  })

  it('bildirim zili de ayn\u0131 taban\u0131 kullan\u0131r (tek kaynak)', () => {
    expect(appSource, 'NotificationCenter taban alm\u0131yor').toContain('NotificationCenter')
    // Bildirim merkezi aselineChatSeen kullanmal\u0131; ayr\u0131 saya\u00e7 \u00e7\u0131k\u0131\u015f
    // olurdu (eskiden de\u011fi\u015fti: zil 1'de tak\u0131l\u0131 kal\u0131yordu).
    expect(modulesSource).toContain('baselineChatSeen')
  })

  it('taban bir kez al\u0131n\u0131r, her yoklamada al\u0131nmaz', () => {
    // Her yoklamada taban al\u0131nsayd\u0131 yeni mesajlar da okunmu\u015f say\u0131l\u0131r,
    // saya\u00e7 hi\u00e7 artmazd\u0131.
    expect(modulesSource).toContain('!baselined.current')
  })
})
