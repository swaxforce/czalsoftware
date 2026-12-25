/**
 * CZAL Software & KODARENA — Ücretsiz Gmail Köprüsü (Google Apps Script)
 *
 * Neden bu script?
 * - Telefon numarası, kredi kartı, özel alan adı veya yeni site üyeliği GEREKTİRMEZ.
 * - Render ücretsiz planında SMTP portları (25/465/587) kapalıdır, ama HTTPS (443) açıktır.
 * - Sadece `MailApp.sendEmail` kullanır: Gmail gelen kutunu OKUYAMAZ, yalnız e-posta gönderir.
 * - Standart ücretsiz Gmail hesabıyla günde 100 alıcıya kadar ücretsizdir.
 *
 * 3 Adımda Kurulum:
 * 1) https://script.google.com adresinde "Yeni proje" aç, bu kodu yapıştırıp kaydet.
 * 2) Sol menü: Proje Ayarları > Komut Dosyası Özellikleri > Özellik ekle:
 *      Özellik: MAIL_WEBHOOK_SECRET
 *      Değer:   (uzun, rastgele bir anahtar — ör. openssl rand -hex 24)
 * 3) Sağ üst: Dağıt > Yeni dağıtım > Tür: Web uygulaması
 *      Çalıştıran: Ben
 *      Erişimi olanlar: Herkes
 *    Çıkan `/exec` adresini Render > Environment > MAIL_WEBHOOK_URL olarak kaydet,
 *    aynı gizli anahtarı MAIL_WEBHOOK_SECRET olarak gir.
 *    (İsteğe bağlı: aynı köprü iki uygulamada birden kullanılabilir!)
 */

function _jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function _safeEqual(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  var diff = sa.length ^ sb.length;
  var len = Math.max(sa.length, sb.length);
  for (var i = 0; i < len; i++) {
    diff |= (sa.charCodeAt(i) || 0) ^ (sb.charCodeAt(i) || 0);
  }
  return diff === 0 && sb.length > 0;
}

function doPost(e) {
  try {
    var expected = PropertiesService.getScriptProperties().getProperty('MAIL_WEBHOOK_SECRET') || '';
    if (!expected) {
      return _jsonResponse({ ok: false, error: 'MAIL_WEBHOOK_SECRET ayarli degil.' });
    }
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var data = JSON.parse(raw);
    if (!_safeEqual(data.secret, expected)) {
      return _jsonResponse({ ok: false, error: 'Yetkisiz istek.' });
    }

    var to = String(data.to || '').trim();
    var subject = String(data.subject || '').trim().slice(0, 180);
    var text = String(data.text || '');
    var html = data.html ? String(data.html) : '';
    var fromName = String(data.fromName || 'CZAL Software').trim().slice(0, 80);

    if (!to || to.indexOf('@') === -1 || !subject) {
      return _jsonResponse({ ok: false, error: 'Gecersiz alici veya konu.' });
    }

    var options = { name: fromName };
    if (html) {
      options.htmlBody = html;
    }
    MailApp.sendEmail(to, subject, text, options);

    return _jsonResponse({
      ok: true,
      remainingQuota: MailApp.getRemainingDailyQuota()
    });
  } catch (err) {
    return _jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
