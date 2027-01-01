# CZAL Software ziyaretçi sitesi

Kulübün herkese açık tanıtım sitesi. Derleme gerektirmez, klasör olduğu gibi yayınlanır.

Bu klasör yayın önizlemesinin derlenmiş hâlidir. `assets/app.js` ve `assets/app.css`, incelenebilsin diye okunur biçime getirildi.

Bilgisayarda açmak için:

    cd ziyaretci
    python -m http.server 8000

Sonra tarayıcıda http://localhost:8000 adresini açın.

## İçeriği değiştirmek

Projeler, haberler, yıllar ve robot hikâyesi `assets/icerik.js` dosyasında. Metin değiştirmek için yalnız bu dosya düzenlenir. Görseller `vitrin/` klasöründedir.

Sitede eksik kalan bilgileri sarı notlarla görmek için `assets/app.js` içindeki `EKSIKLERI_GOSTER` değeri `true` yapılır.

İçeriğin kaynağı: CZAL Software Takım Tanıtım Raporu 2026–2027 (v37). Depo herkese açık olduğu için rapordaki öğrenci adları ve ziyaret fotoğrafları siteye konmadı.
