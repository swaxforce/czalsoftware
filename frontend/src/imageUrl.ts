/**
 * Görsel adresi normalleştirme yardımcıları.
 *
 * Görsel gösterilen HER yer (üye kartı, ekip kartı, sidebar, profil kartı,
 * kod arşivi) tek bir dönüşüm kaynağını kullanmalı. Dönüşüm kopyalanır ya da
 * unutulursa yeni bir ekran Drive bağlantısını doğrudan `<img src>` olarak
 * geçirir ve fotoğraf sessizce kaybolur.
 */

/**
 * Google Drive paylaşım bağlantısını doğrudan gösterilebilir bir görsel
 * adrese çevirir.
 *
 * Neden gerekiyor: Drive'ın normal paylaşım bağlantısı
 * (/file/d/<id>/view) bir `<img src>` olarak kullanıldığında çalışmaz —
 * sayfa döndürür, resim değil. Drive ayrıca "thumbnail" ucu sunar.
 * Dosya kimliği bu iki biçimden çıkarılır.
 *
 * Drive DEĞİLSE bağlantı olduğu gibi döner: normal bir resim adresi
 * (https://.../gorsel.jpg) zaten doğru çalışır.
 *
 * KULLANIM: Bu fonksiyon kod arşivi görselleri kadar ÜYE AVATAR'ı için de
 * zorunludur. Kullanıcı avatar alanına Drive bağlantısı yapıştırırsa
 * (paylaşım "herkese açık" olsa bile) dönüşüm yapılmazsa `<img>` resim yerine
 * HTML sayfası alır ve fotoğraf hiç görünmez.
 *
 * NOT: Dönüşüm görselin ERİŞİLEBİLİR olmasını sağlamaz. Drive dosyası
 * gerçekten "herkese açık" değilse thumbnail da boş döner.
 */
export function driveThumbnailUrl(raw?: string | null): string {
  if (!raw) return ''
  const url = raw.trim()
  if (!url) return ''
  if (!/^https?:\/\/(drive|docs)\.google\.com/i.test(url)) return url

  // /file/d/<id>/view  |  /open?id=<id>  |  uc?id=<id>&export=view
  const match =
    url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    url.match(/[?&]id=([a-zA-Z0-9_-]+)/)
  const id = match?.[1]
  if (!id) return url

  // thumbnail ucu CORS'suz ve küçük resim döndürür; boyut kartlara uyar.
  return `https://drive.google.com/thumbnail?id=${id}&sz=w800`
}