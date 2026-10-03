import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import ProfileCard from './ProfileCard'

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