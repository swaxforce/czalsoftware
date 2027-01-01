import { useState, type FormEvent } from 'react'
import { API_BASE } from '../api'
import { Icon } from '../ui/Icon'
import './ekranlar.css'

async function gonder(yol: string, govde: unknown, yedek: string) {
  let yanit: Response
  try {
    yanit = await fetch(`${API_BASE}/auth/password-reset/${yol}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(govde),
    })
  } catch {
    throw new Error('Sunucuya ulaşılamadı. Yeni uyanıyor olabilir, biraz bekleyip tekrar dene.')
  }
  const cevap = await yanit.json().catch(() => null)
  if (yanit.status === 429) throw new Error('Çok sık denedin. Bir dakika bekleyip tekrar dene.')
  if (!yanit.ok) throw new Error(typeof cevap?.detail === 'string' ? cevap.detail : yedek)
  return cevap
}

const metin = (e: unknown) => (e instanceof Error ? e.message : 'İşlem yapılamadı.')

/** Giriş ekranındaki "Şifremi unuttum": bağlantıyı kayıtlı adrese yollatır. */
export function SifreIste({ baslangic, onGeri }: { baslangic: string; onGeri: () => void }) {
  const [kim, setKim] = useState(baslangic)
  const [mesgul, setMesgul] = useState(false)
  const [hata, setHata] = useState('')
  const [sonuc, setSonuc] = useState('')

  async function iste(e: FormEvent) {
    e.preventDefault()
    setMesgul(true)
    setHata('')
    setSonuc('')
    try {
      const cevap = await gonder('request', { identifier: kim.trim() }, 'Bağlantı istenemedi.')
      setSonuc(cevap?.mail_enabled === false
        ? 'Site şu an mail gönderemiyor. Yeni şifre için bir yöneticiye yaz.'
        : 'Bu hesap kayıtlıysa mailine bir bağlantı yolladık. Gelmezse Spam klasörüne bak. Bağlantı 30 dakika geçerli.')
    } catch (err) {
      setHata(metin(err))
    } finally {
      setMesgul(false)
    }
  }

  return (
    <>
      <h1>Şifreni yenile</h1>
      <p className="gr-lead">Kullanıcı adını ya da mailini yaz, yeni şifre belirleyeceğin bağlantıyı yollayalım.</p>
      <form onSubmit={(e) => void iste(e)}>
        <label>
          Kullanıcı adı ya da e-posta
          <input
            value={kim}
            onChange={(e) => setKim(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            minLength={3}
            maxLength={100}
            required
          />
        </label>
        {hata && <p className="gr-note gr-note--bad" role="alert">{hata}</p>}
        {sonuc && <p className="gr-note" role="status">{sonuc}</p>}
        <button type="submit" className="gr-go" disabled={mesgul}>
          {mesgul ? 'Yollanıyor…' : sonuc ? 'Yeniden yolla' : 'Bağlantı yolla'}
        </button>
        <button type="button" className="gr-alt" onClick={onGeri}>Girişe dön</button>
      </form>
    </>
  )
}

/** Maildeki bağlantının açtığı sayfa: yeni şifre yazılır, sonra girişe geçilir. */
export function SifreYenile({ jeton, onGiris }: { jeton: string; onGiris: () => void }) {
  const [sifre, setSifre] = useState('')
  const [tekrar, setTekrar] = useState('')
  const [goster, setGoster] = useState(false)
  const [mesgul, setMesgul] = useState(false)
  const [hata, setHata] = useState('')
  const [oldu, setOldu] = useState(false)

  async function kaydet(e: FormEvent) {
    e.preventDefault()
    if (sifre !== tekrar) {
      setHata('İki şifre aynı değil.')
      return
    }
    setMesgul(true)
    setHata('')
    try {
      await gonder('confirm', { token: jeton, new_password: sifre }, 'Şifre kaydedilemedi.')
      // Bu tarayıcıda açık kalan oturum eski şifreyle açılmıştı.
      localStorage.removeItem('access_token')
      localStorage.removeItem('refresh_token')
      setOldu(true)
    } catch (err) {
      setHata(metin(err))
    } finally {
      setMesgul(false)
    }
  }

  return (
    <main className="gr">
      <section className="gr-main">
        <header className="gr-top">
          <span className="gr-brand">
            <img src="assets/cs-logo.png" alt="" width={40} height={40} />
            CZAL Software
          </span>
          {!oldu && <button type="button" className="gr-back" onClick={onGiris}>Girişe dön</button>}
        </header>
        <div className="gr-sheet">
          {oldu ? (
            <>
              <h1>Şifren değişti</h1>
              <p className="gr-lead">Kulüp sitesine ve stok sitesine artık yeni şifrenle gireceksin.</p>
              <form onSubmit={(e) => { e.preventDefault(); onGiris() }}>
                <button type="submit" className="gr-go" autoFocus>Giriş yap</button>
              </form>
            </>
          ) : (
            <>
              <h1>Yeni şifreni belirle</h1>
              <p className="gr-lead">Kulüp sitesindeki üyeliğin için. Başka yerde kullanmadığın bir şifre yaz.</p>
              <form onSubmit={(e) => void kaydet(e)}>
                <label className="pw-label" htmlFor="yenile-sifre">Yeni şifre</label>
                <span className="password-wrap">
                  <input
                    id="yenile-sifre"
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
                  {mesgul ? 'Kaydediliyor…' : 'Şifreyi değiştir'}
                </button>
              </form>
            </>
          )}
        </div>
      </section>
      <aside className="gr-side">
        <img src="vitrin/robot.webp" width={1080} height={670} alt="" />
      </aside>
    </main>
  )
}
