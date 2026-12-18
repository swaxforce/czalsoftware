# CZAL Software | Robotik Kulübü arayüz denemesi

Merhaba! Bu klasörde kulübün dışarıdan nasıl görüneceğini ve üye girişinden sonra ekranın nasıl değişeceğini deneyebilirsin. Mevcut React ve FastAPI uygulamasını değiştirmeden tasarımı inceleyebilmen için prototipi ayrı tuttum.

## Nasıl açılır?

`deneme` dalına geçip `prototip/index.html` dosyasını tarayıcıda açman yeterli. HTML dosyası, görseller, yazı tipleri ve betikler aynı klasörde kalmalı. İstersen repo kökünden şu komutla da çalıştırabilirsin.

```bash
python -m http.server 8080 --bind 127.0.0.1 --directory prototip
```

Tarayıcıda [yerel önizlemeyi](http://127.0.0.1:8080/) aç. Windows'ta gerekirse `python` yerine `py` kullan. Paket kurulumu, API anahtarı veya veri tabanı gerekmiyor. GitHub'da ZIP indiriyorsan önce dal seçicisinden `deneme` dalını seç ve indirdiğin arşivi çıkart.

## Ne değişti, nasıl çalışıyor?

- **Ziyaretçi sayfası** okul ve kulüp tanıtımı, ekipler, projeler, başarılar ve haberleri gösteriyor. Envanter ve okul yönetim araçları bu görünümde yer almıyor.
- **Üye Girişi** bir demo geçişi. `app.js` içindeki `login()` düğmenin merkezini ölçüyor. Düğme önce sıkışıyor, sonra Canvas üzerinde üçgenler ve rakamlar hâlinde dağılıyor. `burst()` parçaları, `tear()` ise sağ üstten sol alta doğru ilerleyen düzensiz sınırı çiziyor. Bu sınır hem 0 ve 1'lerin konumunu hem de panelin CSS `clip-path` maskesini belirliyor. Geçiş 1,85 saniye sürüyor. Hareket azaltma tercihi açıksa panel doğrudan açılıyor.
- **Üye paneli** için menü `pages` içinde, ekranlar `go()` içinde. Telefonda menü sol üstteki düğmeden açılıyor. Görev, not, stok ve alıştırma verileri tarayıcı belleğinde tutuluyor. Sayfayı yenileyince veya çıkış yapınca demo kayıtları sıfırlanıyor.
- **Kod Arena** üç örnek alıştırma içeriyor. Tam sürüm düğmesi mevcut Kod Arena adresini yeni sekmede açıyor. Ortak oturum ve puan aktarımı kurulmadı.
- **Okul Veri Tabanı, Malzeme Stok ve Fonksiyonlu Kapı** için yalnızca `plans` içindeki bilgi ekranları var. Okul uygulamalarına istek veya fiziksel kapıya komut gönderilmiyor.
- **Görsel kimlik** için `frontend/public/assets/cs-logo.png` dosyasının aynısını kullandım. `style.css` içindeki `:root` bölümünde petrol mavisi `#036582`, mercan `#F39289`, çelik grisi `#6C7682` ve gül kurusu `#BB8082` tanımlı. WebP görselleri yapay zekâyla üretildi. Fotoğraflar, haberler, tarihler ve başarı metinleri temsilîdir. Yazı tipi lisansları klasörde.

## Hızlı kontrol

1. Ana sayfada bir haberi aç, kapat ve slayt değiştir. Ziyaretçi menüsünde envanter görünmemeli.
2. **Üye Girişi** düğmesine bas. Panel göründükten sonra **Kod Arena** bölümündeki Python sorusunda 10'u seç. İlerleme 1/3 olmalı.
3. **Kulüp Envanteri** içinde SG90 ara. Ödünç aldığında adet 12'den 11'e düşmeli, iade ettiğinde 12'ye dönmeli.
4. Bir görev ekle, deftere not yaz ve sekmeler arasında gezin. Üç okul sistemi de “Bağlantı bekleniyor” göstermeli.
5. **Ayarlar** bölümünden geçişi tekrar oynat. Çıkış yapıp yeniden girdiğinde notlar boş olmalı.

## Mevcut projeye aktarırken

Bu PR birleştirilirse yalnızca bu klasör eklenir. Canlı ana sayfa veya dağıtım ayarları otomatik değişmez.

- Tanıtım içeriğini `frontend/src/App.tsx` içindeki `PublicHome` ile eşleştir. Gerçek okul haberleri ve yayın izni olan görsellerle örnekleri değiştir.
- `login()` kimlik doğrulaması yapmaz. Gerçek uygulamada mevcut oturum akışını koru. Geçişi başarılı giriş ve kullanıcı doğrulamasından sonra çalıştır. Özel veriler için yetki denetimini sunucuda sürdür.
- `frontend/src/Sidebar.tsx` ve `MobileTabs.tsx` üzerinden masaüstü ve mobil menüleri eşleştir. Gerçek envanter ve defter ekranlarını koru. Kod Arena için mevcut `KOD_ARENA_URL` tanımını kullan.
- `style.css` genel seçiciler içeriyor. React'e aktarırken stilleri ilgili bileşenlerle sınırla. Okul sistemlerinin erişim bilgilerini tarayıcı koduna veya repoya koyma.

