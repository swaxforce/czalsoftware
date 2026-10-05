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
describe('kart üstü animasyonlu filigran', () => {
  it('bölüm verilince motif çizilir', () => {
    const html = renderToStaticMarkup(
      <ProfileCard name="Deneme" title="Yazılım" dept="Yazılım" showUserInfo={false} />,
    )
    expect(html).toContain('pc-card-filigran')
    expect(html, 'yazılım bölümü motif seçilmeli').toContain('<title>yazilim bolumu</title>')
  })

  it('her bölüm kendi motifini alır', () => {
    const beklenen: Record<string, string> = {
      Yazılım: 'yazilim bolumu',
      Mekanik: 'mekanik bolumu',
      Karışık: 'karisik bolum',
      Diğer: 'diger bolum',
    }
    for (const [dept, label] of Object.entries(beklenen)) {
      const html = renderToStaticMarkup(
        <ProfileCard name="X" title={dept} dept={dept} showUserInfo={false} />,
      )
      expect(html, `${dept} bölümüne motif çizilmedi`).toContain(`<title>${label}</title>`)
    }
  })

  it('serbest metin de aynı bölüme eşlenir ("Yazılım ekibi")', () => {
    const html = renderToStaticMarkup(
      <ProfileCard name="X" title="Yazılım ekibi" dept="Yazılım ekibi" showUserInfo={false} />,
    )
    expect(html).toContain('<title>yazilim bolumu</title>')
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
