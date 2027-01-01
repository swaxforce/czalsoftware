import { Fragment, useEffect, useRef, useState } from 'react'

export const SIM_SURUMU = {
  surum: '4.12.0',
  yol: 'sim/v4.12.0-de9d844c94/index.html',
}
export const SIM_PROTOKOL = 'czal-sim/1'
export const SIM_KAYIT_ANAHTARI = 'czal-sim-kayit'
export const SIM_BEKLEME_MS = 25e3
export const SIM_ANAHTAR_KALIBI = /^mebsim3_[a-z0-9_]{1,40}$/
export const SIM_VARSAYILAN = {
  mebsim3_red: 'video2026',
  mebsim3_blue: 'rakip',
  mebsim3_rehber: '1',
}
export function simKayitAyikla(e: any) {
  return !e || typeof e != 'object'
    ? {}
    : Object.fromEntries(
        Object.entries(e).filter(([e, t]: any) => SIM_ANAHTAR_KALIBI.test(e) && typeof t == 'string' && t.length < 2e6),
      )
}
export function simKayitOku() {
  try {
    return simKayitAyikla(JSON.parse(localStorage.getItem(SIM_KAYIT_ANAHTARI) ?? '{}'))
  } catch {
    return {}
  }
}
export function Simulator({ geri, onClose }: any) {
  const n = useRef<any>(null)
  const r = useRef<any>(null)
  const [i, setI] = useState<any>('yukleniyor')
  const [o, setO] = useState(0)
  useEffect(() => {
    const e = document.body.style.overflow
    const t = document.activeElement as HTMLElement | null
    document.body.style.overflow = 'hidden'
    r.current?.focus()
    return () => {
      document.body.style.overflow = e
      t?.focus?.()
    }
  }, [])
  useEffect(() => {
    const e = window.setTimeout(() => setI((e: any) => (e === 'acik' ? e : 'hata')), SIM_BEKLEME_MS)
    const t = (e: any) => {
      const t = n.current?.contentWindow
      if (t && e.source === t && e.origin === 'null' && e.data?.soz === SIM_PROTOKOL) {
        if (e.data.tur === 'hazir') {
          const e =
            document.querySelector('.app-shell') && document.documentElement.dataset.theme === 'dark' ? 'koyu' : 'acik'
          t.postMessage(
            {
              soz: SIM_PROTOKOL,
              tur: 'basla',
              veri: {
                ...SIM_VARSAYILAN,
                ...simKayitOku(),
                mebsim3_tema: e,
              },
            },
            '*',
          )
        } else if (e.data.tur === 'acildi') {
          setI('acik')
        } else if (e.data.tur === 'hata') {
          setI('hata')
        } else if (e.data.tur === 'kayit') {
          try {
            localStorage.setItem(SIM_KAYIT_ANAHTARI, JSON.stringify(simKayitAyikla(e.data.veri)))
          } catch {}
        }
      }
    }
    window.addEventListener('message', t)
    return () => {
      window.clearTimeout(e)
      window.removeEventListener('message', t)
    }
  }, [o])
  const [c, setC] = useState<any>()
  useEffect(() => {
    const e = SIM_SURUMU.yol.replace('index.html', '')
    const t = (e: any) => fetch(e).then((t: any) => (t.ok ? t.text() : Promise.reject(Error(e))))
    ;(async () => {
      const [n, r] = await Promise.all([t(SIM_SURUMU.yol), t(e + 'uygulama.js')])
      const i = r.match(/kutuphane-[0-9a-f]+\.js/)[0]
      const a = JSON.stringify({
        'uygulama.js': r,
        [i]: await t(e + '../' + i),
      }).replaceAll('<', '\\u003c')
      setC(
        n.replace(
          '<script>',
          () =>
            `<script>{const DOSYA=${a};Object.defineProperty(HTMLScriptElement.prototype,'src',{set(v){this.textContent=DOSYA[v.split('/').pop()];setTimeout(()=>this.onload&&this.onload())}})}<\/script><script>`,
        ),
      )
    })().catch(() => setI('hata'))
  }, [o])
  return (
    <div className="uc" role="dialog" aria-modal="true" aria-label="MEB Robot simülatörü">
      <header>
        <button ref={r} type="button" onClick={onClose}>
          <span aria-hidden="true">←</span> {geri}
        </button>
        <p>Sonuçlar tahminîdir</p>
      </header>
      <div className="uc-govde">
        {i !== 'acik' && (
          <div className="uc-durum" role="status">
            {i === 'yukleniyor' ? (
              <Fragment>
                <i aria-hidden="true" />
                <strong>Simülatör açılıyor</strong>
                <span>İlk seferde yaklaşık 1 MB iner.</span>
              </Fragment>
            ) : (
              <Fragment>
                <strong>Simülatör açılmadı</strong>
                <span>İnternet bağlantını kontrol edip yeniden dene.</span>
                <button
                  type="button"
                  onClick={() => {
                    setI('yukleniyor')
                    setO((e: any) => e + 1)
                  }}
                >
                  Yeniden dene
                </button>
              </Fragment>
            )}
          </div>
        )}
        <iframe
          key={o}
          ref={n}
          srcDoc={c}
          title="MEB Robot simülatörü"
          sandbox="allow-scripts allow-downloads"
          allow="fullscreen; clipboard-write"
          referrerPolicy="no-referrer"
          className={i === 'acik' ? undefined : 'is-bekliyor'}
        />
      </div>
    </div>
  )
}
