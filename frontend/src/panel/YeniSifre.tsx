import { useState, type FormEvent } from 'react'
import { Icon } from '../ui/Icon'

/**
 * Eski ortak şifreyle giren üyenin gördüğü tek ekran: kendi şifresini
 * belirleyince panel açılır. Kural sunucudadır, burası yalnız formudur.
 */
export function YeniSifre({ ad, request, onTamam, onCikis }: {
  ad?: string
  request: (path: string, options?: RequestInit) => Promise<any>
  onTamam: (me: any) => void
  onCikis: () => void
}) {
  const [sifre, setSifre] = useState('')
  const [tekrar, setTekrar] = useState('')
  const [goster, setGoster] = useState(false)
  const [mesgul, setMesgul] = useState(false)
  const [hata, setHata] = useState('')
  const kaydet = async (e: FormEvent) => {
    e.preventDefault()
    if (sifre !== tekrar) {
      setHata('İki şifre aynı değil.')
      return
    }
    setMesgul(true)
    setHata('')
    try {
      onTamam(await request('/api/v1/auth/me', { method: 'PUT', body: JSON.stringify({ password: sifre }) }))
    } catch (err) {
      setHata(err instanceof Error ? err.message : 'Şifre kaydedilemedi.')
      setMesgul(false)
    }
  }
  return (
    <main className="gr">
      <section className="gr-main">
        <header className="gr-top">
          <span className="gr-brand">
            <img src="assets/cs-logo.png" alt="" width={40} height={40} />
            CZAL
          </span>
          <button type="button" className="gr-back" onClick={onCikis}>Çıkış yap</button>
        </header>
        <div className="gr-sheet">
          <h1>Yeni şifreni belirle</h1>
          <p className="gr-lead">
            {ad ? `Merhaba ${ad}. ` : ''}Hesabın birçok kişinin bildiği ortak bir şifreyle açılmış. Devam etmek için
            yalnız senin bildiğin bir şifre yaz.
          </p>
          <form onSubmit={(e) => void kaydet(e)}>
            <label htmlFor="yeni-sifre">Yeni şifre</label>
            <span className="password-wrap">
              <input
                id="yeni-sifre"
                type={goster ? 'text' : 'password'}
                value={sifre}
                onChange={(e) => setSifre(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                maxLength={100}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setGoster((v) => !v)}
                aria-pressed={goster}
                aria-label={goster ? 'Şifreyi gizle' : 'Şifreyi göster'}
              >
                <Icon name={goster ? 'viewOff' : 'view'} />
              </button>
            </span>
            <label>
              Yeni şifre, bir daha
              <input
                type={goster ? 'text' : 'password'}
                value={tekrar}
                onChange={(e) => setTekrar(e.target.value)}
                autoComplete="new-password"
                required
              />
            </label>
            <p className="gr-note">En az 8 karakter: büyük ve küçük harf, rakam, bir de sembol olsun.</p>
            {hata && <p className="gr-note gr-note--bad" role="alert">{hata}</p>}
            <button type="submit" className="gr-go" disabled={mesgul}>
              {mesgul ? 'Kaydediliyor…' : 'Kaydet ve devam et'}
            </button>
          </form>
        </div>
      </section>
      <aside className="gr-side">
        <img src="vitrin/robot.webp" width={1080} height={670} alt="" />
      </aside>
    </main>
  )
}
