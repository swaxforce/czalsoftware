import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import ProfileCard from './ProfileCard'

import profileCardSource from './ProfileCard.tsx?raw'

/** Kaynak metni (`node:fs` tsconfig.app.json'da yasak \u2192 `?raw` sorgusu). */
/** Kaynak metni: `node:fs` tsconfig.app.json'da yasak, `?raw` sorgusu kullanilir. */
/**
 * Üye kartı düzeni: isim altta görünmüyordu, çünkü kartın alt şeridindeki
 * kullanıcı bilgisiyle (handle + düğme) üst üste biniyordu. Şerit kaldırıldı
 * (`showUserInfo={false}`) ve isim/avatar konumları CSS'te ayrıldı.
 */
describe('üye kartı düzeni', () => {
  it('alt şerit gizliyken isim ve rol görünür', () => {
    const html = renderToStaticMarkup(
      <ProfileCard name="Efe Selim Şafak" title="Başkan" showUserInfo={false} />,
    )
    expect(html).toContain('Efe Selim Şafak')
    expect(html).toContain('Başkan')
  })

  it('alt şerit gizliyken "Notlara git" gibi bir düğme çizilmez', () => {
    // Düğme kartın altındaki isimle çakışıyordu; kaldırıldı.
    const html = renderToStaticMarkup(
      <ProfileCard name="Deneme" title="Junior" showUserInfo={false} />,
    )
    expect(html).not.toContain('pc-contact-btn')
    expect(html).not.toContain('Notlara git')
  })

  it('alt şerit varsayılan olarak açık (bileşen davranışı korunur)', () => {
    const html = renderToStaticMarkup(<ProfileCard name="Deneme" title="Junior" />)
    expect(html).toContain('pc-user-info')
  })

  it('avatar yedeği taşınır (fotoğraf bozuksa isimden avatar üretilir)', () => {
    const html = renderToStaticMarkup(
      <ProfileCard
        name="Site Yöneticisi"
        avatarUrl="https://ornek.com/yok.jpg"
        fallbackAvatarUrl="data:image/svg+xml;utf8,x"
      />,
    )
    // onError yedeğe düşsün diye data-fallback-to yazılır.
    expect(html).toContain('data-fallback-to="data:image/svg+xml;utf8,x"')
  })
})

/**
 * KART ÜSTÜ ANİMASYONLU FİLİGRAN — bölüme göre değişir.
 *
 * Kullanıcı istedi: "animasyonlu filigran kart üzerinde, bölüme göre
 * değişen". Sayfa filigranı (`SectionWatermark`) içeriğin altında kaldığı
 * için kartta görünmüyordu; motif şimdi kartın kendi içinde çiziliyor.
 *
 * Sözleşme: `dept` verilince `pc-card-filigran` çizilir, verilmezse
 * çizilmez (yanlış bölüm gösterilmez). Katman `aria-hidden` ve
 * `pointer-events: none` olduğu için tıklamayı da engellemez.
 */
describe('kart üstü çapraz/hareketli bölüm işareti', () => {
  it('bölüm verilince işaret parçaları çizilir', () => {
    const html = renderToStaticMarkup(
      <ProfileCard name="Deneme" title="Yazılım" dept="Yazılım" showUserInfo={false} />,
    )
    expect(html).toContain('pc-card-filigran')
    // Artık TEK büyük sembol değil, birden çok dönen parça var.
    expect((html.match(/class="pc-part /g) ?? []).length).toBe(4)
    expect(html, 'yazılım bölümü işareti seçilmeli').toContain('yazilim bolumu')
  })

  it('her bölüm kendi parçalarını alır (kod parçası / mekanik parça)', () => {
    const beklenen: Record<string, [string, string]> = {
      Yazılım: ['yazilim bolumu', 'pc-part--code'],
      Mekanik: ['mekanik bolumu', 'pc-part--gear'],
      Karışık: ['karisik bolum', 'pc-part--gear'],
      Diğer: ['diger bolum', 'pc-part--star'],
    }
    for (const [dept, [label, ikon]] of Object.entries(beklenen)) {
      const html = renderToStaticMarkup(
        <ProfileCard name="X" title={dept} dept={dept} showUserInfo={false} />,
      )
      expect(html, `${dept} bölümüne işaret çizilmedi`).toContain(label)
      expect(html, `${dept} bölümüne bölüme özel parça gelmedi`).toContain(ikon)
    }
  })

  it('parçalar farklı hız ve yönde döner (çapraz kayma)', () => {
    const html = renderToStaticMarkup(
      <ProfileCard name="X" title="Mekanik" dept="Mekanik" showUserInfo={false} />,
    )
    const animasyonlar = [...html.matchAll(/animation:pc-part-spin (\d+(?:\.\d+)?)s linear (-[\d.]+)s infinite/g)]
    expect(animasyonlar.length, 'parçalar için döndürme tanımlanmamış').toBe(4)
    // Farklı süreler: hepsi aynı hızda dönerse "çapraz" olmaz.
    expect(new Set(animasyonlar.map((m) => m[1])).size).toBeGreaterThan(1)
    // Tüm gecikmeler NEGATİF olmalı: kart yüklenir yüklenmez parçalar
    // dağılmış fazda başlar. (-0 = 0 olduğundan ilk parça hizalanıp
    // görsel olarak ayrı duruyordu; bu yüzden `> 0` değil `< 0` şart.)
    expect(
      animasyonlar.every((m) => Number(m[2]) < 0),
      'bir parça gecikmesiz (0s) başlıyor — parçalar hizalı görünür',
    ).toBe(true)
    // Saat yönü ve tersi KARIŞTIRILMIŞ olmalı.
    // Not: React `animation-direction: normal` (varsayılan) değerini HTML'de
    // BOŞ string olarak serileştirir; bu yüzden yalnız `reverse` aranır.
    expect((html.match(/animation-direction:reverse/g) ?? []).length,
      'parçaların hepsi aynı yönde dönüyor').toBeGreaterThan(0)
  })

  it('serbest metin de aynı bölüme eşlenir ("Yazılım ekibi")', () => {
    const html = renderToStaticMarkup(
      <ProfileCard name="X" title="Yazılım ekibi" dept="Yazılım ekibi" showUserInfo={false} />,
    )
    expect(html).toContain('yazilim bolumu')
  })

  it('bölüm tanınmıyorsa motif çizilmez (yanlış bölüm gösterilmez)', () => {
    const html = renderToStaticMarkup(
      <ProfileCard name="X" title="Başkan" dept="Başkan" showUserInfo={false} />,
    )
    expect(html).not.toContain('pc-card-filigran')
  })

  it('bölüm verilmezse de motif çizilmez', () => {
    const html = renderToStaticMarkup(<ProfileCard name="X" title="Junior" showUserInfo={false} />)
    expect(html).not.toContain('pc-card-filigran')
  })

  it('filigran tıklamayı engellemez ve ekran okuyucudan gizlidir', () => {
    // Kart içinde erişilebilir bir öğe çizilirse erişilebilirlik bozulur.
    const html = renderToStaticMarkup(
      <ProfileCard name="X" title="Mekanik" dept="Mekanik" showUserInfo={false} />,
    )
    const i = html.indexOf('pc-card-filigran')
    const svg = html.slice(i, i + 200)
    expect(svg).toContain('aria-hidden="true"')
  })
})

/**
 * DOKUNMATİKTE KART KİLİTLENİYOR — "bir kere tıklayınca burası bozuluyor".
 *
 * Telefonda `pointerleave` tetiklenmiyor; kart `active` sınıfında kalıp
 * eğimli ve karartılmış halde donuyordu. Düzeltme: `pointerup` /
 * `pointercancel` / `lostpointercapture` dinleyicileri kartı merkeze çeker.
 */
describe('kart dokunmatik kilitlenmesi', () => {
  it('parmak kalkınca kartı serbest bırakır', () => {
    const src = profileCardSource
    expect(src, 'pointerup dinleyicisi yok').toContain("addEventListener('pointerup'")
    expect(src, 'pointercancel dinleyicisi yok').toContain("addEventListener('pointercancel'")
    // Dinleyiciler temizlenmeli; aksi halde her mount'ta yeni dinleyici birikir.
    expect(src, 'temizlik eksik').toContain("removeEventListener('pointerup'")
  })
})
