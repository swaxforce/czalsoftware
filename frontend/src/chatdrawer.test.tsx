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
    expect(chat).toContain('💬')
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
