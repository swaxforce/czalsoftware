import { useEffect, useId, useState } from 'react'
import { useAsk } from '../Dialogs'
import { Icon } from '../ui/Icon'
import { BASLANGIC_ICERIGI } from '../vitrin/icerik'
import { gorselAdresi, siteIceriginiYenile, type Kayitlar } from '../vitrin/siteIcerigi'
import { GORSEL_ALANLARI, SITE_BOLUMLERI, hataBul, temizle, type Alan, type Bolum } from './siteBolumleri'

type Istek = (path: string, options?: RequestInit) => Promise<any>

/**
 * Telefon fotoğrafları 5-10 MB olabiliyor. Görsel tarayıcıda küçültülüp
 * yeniden yazılır; böylece konum gibi gizli fotoğraf bilgileri de gitmez.
 */
async function gorseliKucult(dosya: File): Promise<Blob> {
  const resim = await createImageBitmap(dosya).catch(() => {
    throw new Error('Bu dosya açılamadı. JPG, PNG ya da WebP bir görsel seç.')
  })
  const oran = Math.min(1, 1800 / Math.max(resim.width, resim.height))
  const tuval = document.createElement('canvas')
  tuval.width = Math.max(1, Math.round(resim.width * oran))
  tuval.height = Math.max(1, Math.round(resim.height * oran))
  tuval.getContext('2d')!.drawImage(resim, 0, 0, tuval.width, tuval.height)
  const yaz = (tur: string) => new Promise<Blob | null>((r) => tuval.toBlob(r, tur, 0.85))
  // WebP yazamayan tarayıcı sessizce PNG verir; fotoğrafta bu çok büyük olur.
  const webp = await yaz('image/webp')
  const sonuc = webp?.type === 'image/webp' ? webp : await yaz(dosya.type === 'image/png' ? 'image/png' : 'image/jpeg')
  if (!sonuc) throw new Error('Görsel hazırlanamadı, başka bir dosya dene.')
  return sonuc
}

function ResimAlani({ alan, deger, degistir, istek }: { alan: Alan; deger?: string; degistir: (v?: string) => void; istek: Istek }) {
  const [yukleniyor, setYukleniyor] = useState(false)
  const [hata, setHata] = useState('')
  const yukle = async (dosya?: File) => {
    if (!dosya) return
    setYukleniyor(true)
    setHata('')
    try {
      const govde = new FormData()
      govde.append('dosya', await gorseliKucult(dosya), 'gorsel')
      degistir((await istek('/api/v1/site-content/images', { method: 'POST', body: govde })).src)
    } catch (e) {
      setHata(e instanceof Error ? e.message : 'Görsel yüklenemedi.')
    } finally {
      setYukleniyor(false)
    }
  }
  return (
    <div className="si-alan">
      <span className="si-etiket">{alan.etiket}</span>
      <div className="si-resim">
        {deger ? <img src={gorselAdresi(deger)} alt="" /> : <span className="si-resim__bos">Görsel yok</span>}
        <div className="si-dugmeler">
          <label className={`ghost-button small si-dosya${yukleniyor ? ' is-busy' : ''}`}>
            {yukleniyor ? 'Yükleniyor…' : deger ? 'Değiştir' : 'Görsel seç'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={yukleniyor}
              onChange={(e) => {
                void yukle(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
          {deger && (
            <button type="button" className="ghost-button small" onClick={() => degistir(undefined)}>Kaldır</button>
          )}
        </div>
      </div>
      {alan.ipucu && <em className="field-hint">{alan.ipucu}</em>}
      {hata && <em className="si-hata" role="alert">{hata}</em>}
    </div>
  )
}

/** Çok satırlı listeler yazılırken metin olarak tutulur; yoksa boş satır ve sondaki boşluk silinip durur. */
function SatirliAlan({ alan, deger, degistir }: { alan: Alan; deger: any; degistir: (v: any) => void }) {
  const ayirici = alan.tur === 'paragraflar' ? '\n\n' : '\n'
  const yaz = (v: any) => (v ?? []).map((s: any) => (Array.isArray(s) ? s.filter(Boolean).join(': ') : s)).join(ayirici)
  const [yazi, setYazi] = useState(() => yaz(deger))
  const coz = (m: string) => {
    const parcalar = m.split(alan.tur === 'paragraflar' ? /\n\s*\n/ : '\n').map((s) => s.trim()).filter(Boolean)
    return alan.tur === 'ciftler'
      ? parcalar.map((s) => {
          const i = s.indexOf(':')
          return i < 0 ? [s, ''] : [s.slice(0, i).trim(), s.slice(i + 1).trim()]
        })
      : parcalar
  }
  return (
    <label className="si-alan">
      <span className="si-etiket">{alan.etiket}{alan.zorunlu && ' *'}</span>
      <textarea
        rows={Math.min(12, Math.max(3, yazi.split('\n').length + 1))}
        value={yazi}
        onChange={(e) => {
          setYazi(e.target.value)
          degistir(coz(e.target.value))
        }}
      />
      <em className="field-hint">{alan.ipucu ?? 'Paragrafların arasında boş satır bırak.'}</em>
    </label>
  )
}

function AlanGirdisi({ alan, deger, degistir, istek }: { alan: Alan; deger: any; degistir: (v: any) => void; istek: Istek }) {
  const kimlik = useId()
  if (alan.tur === 'resim') return <ResimAlani alan={alan} deger={deger} degistir={degistir} istek={istek} />
  if (alan.tur === 'satirlar' || alan.tur === 'paragraflar' || alan.tur === 'ciftler') {
    return <SatirliAlan alan={alan} deger={deger} degistir={degistir} />
  }
  if (alan.tur === 'liste') {
    return (
      <div className="si-alan si-genis">
        <span className="si-etiket">{alan.etiket}</span>
        <KayitListesi
          kayitlar={deger ?? []}
          degistir={degistir}
          alanlar={alan.alanlar!}
          satir={alan.alanlar![0].ad}
          oge={alan.oge!}
          istek={istek}
        />
      </div>
    )
  }
  if (alan.tur === 'gorsel' || alan.tur === 'grup') {
    const ic = alan.tur === 'gorsel' ? GORSEL_ALANLARI : alan.alanlar!
    const dolu = alan.tur === 'gorsel' ? Boolean(deger?.src) : true
    return (
      <fieldset className="si-grup si-genis">
        <legend>{alan.etiket}{alan.zorunlu && ' *'}</legend>
        {alan.ipucu && <em className="field-hint">{alan.ipucu}</em>}
        <div className="si-form">
          {(dolu ? ic : ic.slice(0, 1)).map((a) => (
            <AlanGirdisi
              key={a.ad}
              alan={a}
              deger={deger?.[a.ad]}
              istek={istek}
              degistir={(v) => degistir(
                // Yeni seçilen görsel başka bir dosyanın açıklamasını taşımasın.
                alan.tur === 'gorsel' && a.ad === 'src'
                  ? (v ? { src: v, alt: '', real: true, full: deger?.full ?? false } : undefined)
                  : { ...deger, [a.ad]: v },
              )}
            />
          ))}
        </div>
      </fieldset>
    )
  }
  if (alan.tur === 'evet') {
    return (
      <div className="si-alan">
        <label className="si-evet">
          <input type="checkbox" checked={Boolean(deger)} onChange={(e) => degistir(e.target.checked)} />
          {alan.etiket}
        </label>
        {alan.ipucu && <em className="field-hint">{alan.ipucu}</em>}
      </div>
    )
  }
  const ortak = { id: kimlik, value: deger ?? '', maxLength: alan.enCok, onChange: (e: any) => degistir(e.target.value) }
  return (
    <div className={`si-alan${alan.tur === 'metin' ? ' si-genis' : ''}`}>
      <label className="si-etiket" htmlFor={kimlik}>{alan.etiket}{alan.zorunlu && ' *'}</label>
      {alan.tur === 'metin' ? <textarea rows={3} {...ortak} />
        : alan.tur === 'secim' ? (
          <select id={kimlik} value={deger ?? ''} onChange={(e) => degistir(e.target.value)}>
            {!(deger in alan.secenekler!) && <option value={deger ?? ''}>{deger || 'Seç…'}</option>}
            {Object.entries(alan.secenekler!).map(([v, ad]) => <option key={v} value={v}>{ad}</option>)}
          </select>
        ) : <input type={alan.tur === 'adres' ? 'url' : 'text'} placeholder={alan.tur === 'adres' ? 'https://…' : undefined} {...ortak} />}
      {alan.ipucu && <em className="field-hint">{alan.ipucu}</em>}
    </div>
  )
}

function KayitFormu({ alanlar, kayit, degistir, istek }: { alanlar: Alan[]; kayit: any; degistir: (k: any) => void; istek: Istek }) {
  return (
    <div className="si-form">
      {alanlar.map((a) => (
        <AlanGirdisi key={a.ad} alan={a} deger={kayit[a.ad]} degistir={(v) => degistir({ ...kayit, [a.ad]: v })} istek={istek} />
      ))}
    </div>
  )
}

/** Ekle, çıkar, sırala, aç ve düzenle. Silme, kaydedilene kadar geri alınabilir. */
function KayitListesi({ kayitlar, degistir, alanlar, satir, altSatir, oge, yeni, istek, acilacak }: {
  kayitlar: any[]
  degistir: (k: any[]) => void
  alanlar: Alan[]
  satir: string
  altSatir?: string
  oge: string
  yeni?: Record<string, any>
  istek: Istek
  acilacak?: number
}) {
  const [acik, setAcik] = useState<number | null>(acilacak ?? null)
  const [silinen, setSilinen] = useState<{ kayit: any; sira: number } | null>(null)
  const ad = oge.toLocaleLowerCase('tr')
  const tasi = (i: number, yon: number) => {
    const k = [...kayitlar]
    ;[k[i], k[i + yon]] = [k[i + yon], k[i]]
    setAcik(null)
    degistir(k)
  }
  return (
    <div className="si-liste">
      {kayitlar.length === 0 && <p className="hint">Henüz {ad} yok.</p>}
      {kayitlar.map((k, i) => {
        const baslik = k[satir] || `Yeni ${ad}`
        return (
          // Kayıtların kalıcı kimliği yok; sıra değişince açık form zaten kapanıyor.
          // oxlint-disable-next-line react/no-array-index-key
          <article key={i} className={`si-kayit${acik === i ? ' is-open' : ''}`}>
            <div className="si-satir">
              <button type="button" className="si-baslik" aria-expanded={acik === i} onClick={() => setAcik(acik === i ? null : i)}>
                <strong>{baslik}</strong>
                {altSatir && k[altSatir] && <small>{k[altSatir]}</small>}
              </button>
              <div className="si-dugmeler">
                <button type="button" className="si-ikon" aria-label={`${baslik}: yukarı taşı`} disabled={i === 0} onClick={() => tasi(i, -1)}>
                  <Icon name="chevronDown" size={16} className="si-yukari" />
                </button>
                <button type="button" className="si-ikon" aria-label={`${baslik}: aşağı taşı`} disabled={i === kayitlar.length - 1} onClick={() => tasi(i, 1)}>
                  <Icon name="chevronDown" size={16} />
                </button>
                <button type="button" className="si-ikon" aria-label={`${baslik}: ${acik === i ? 'kapat' : 'düzenle'}`} onClick={() => setAcik(acik === i ? null : i)}>
                  <Icon name={acik === i ? 'close' : 'edit'} size={16} />
                </button>
                <button
                  type="button"
                  className="si-ikon si-sil"
                  aria-label={`${baslik}: çıkar`}
                  onClick={() => {
                    setSilinen({ kayit: k, sira: i })
                    setAcik(null)
                    degistir(kayitlar.filter((_, n) => n !== i))
                  }}
                >
                  <Icon name="trash" size={16} />
                </button>
              </div>
            </div>
            {acik === i && (
              <KayitFormu alanlar={alanlar} kayit={k} istek={istek} degistir={(y) => degistir(kayitlar.map((e, n) => (n === i ? y : e)))} />
            )}
          </article>
        )
      })}
      <div className="si-dugmeler">
        <button
          type="button"
          className="ghost-button small"
          onClick={() => {
            setSilinen(null)
            degistir([...kayitlar, { ...yeni }])
            setAcik(kayitlar.length)
          }}
        >
          <Icon name="add" size={14} /> {oge} ekle
        </button>
        {silinen && (
          <button
            type="button"
            className="ghost-button small"
            onClick={() => {
              const k = [...kayitlar]
              k.splice(silinen.sira, 0, silinen.kayit)
              setSilinen(null)
              setAcik(null)
              degistir(k)
            }}
          >
            <Icon name="undo" size={14} /> “{silinen.kayit[satir] || `Yeni ${ad}`}” kaydını geri al
          </button>
        )}
      </div>
    </div>
  )
}

const veriOku = (kayitlar: Kayitlar, bolum: Bolum) => kayitlar[bolum.ad]?.data ?? BASLANGIC_ICERIGI[bolum.ad]

/** Yönetim paneli: ziyaretçi sitesinin bölümlerini ekle, çıkar, düzenle. */
export function SiteIcerigi({ request }: { request: Istek }) {
  const [kayitlar, setKayitlar] = useState<Kayitlar | null>(null)
  const [bolum, setBolum] = useState<Bolum>(SITE_BOLUMLERI[0])
  const [taslak, setTaslak] = useState<any>(null)
  const [kaydediyor, setKaydediyor] = useState(false)
  const [mesaj, setMesaj] = useState<{ yazi: string; kotu?: boolean } | null>(null)
  // Kayıttan, vazgeçmeden ve hatadan sonra form baştan kurulur.
  const [surum, setSurum] = useState(0)
  const [acilacak, setAcilacak] = useState<number | undefined>()
  const { askConfirm, dialog } = useAsk()

  const cek = () => request('/api/v1/site-content/full')
    .then((k: Kayitlar) => { setKayitlar(k); return k })
    .catch((e: unknown) => {
      setMesaj({ yazi: e instanceof Error ? e.message : 'İçerik alınamadı.', kotu: true })
      return null
    })
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- yalnız açılışta
  useEffect(() => { void cek() }, [])

  const bastan = (sira?: number) => { setAcilacak(sira); setSurum((s) => s + 1) }
  const sec = async (b: Bolum) => {
    if (b === bolum) return
    if (taslak !== null && !(await askConfirm({
      title: 'Kaydetmeden geçilsin mi?',
      body: `“${bolum.baslik}” bölümündeki değişiklikler silinir.`,
      tone: 'danger',
      confirmText: 'Kaydetmeden geç',
    }))) return
    setBolum(b)
    setTaslak(null)
    setMesaj(null)
    bastan()
  }
  const kaydet = async () => {
    if (!kayitlar || taslak === null) return
    const veri = temizle(bolum, taslak)
    const hata = hataBul(bolum, veri)
    if (hata) {
      setMesaj({ yazi: hata.mesaj, kotu: true })
      if (hata.sira !== undefined) bastan(hata.sira)
      return
    }
    setKaydediyor(true)
    setMesaj(null)
    try {
      const yanit = await request(`/api/v1/site-content/${bolum.ad}`, {
        method: 'PUT',
        body: JSON.stringify({ data: veri, version: kayitlar[bolum.ad]?.version ?? 0 }),
      })
      setKayitlar({ ...kayitlar, [bolum.ad]: yanit })
      setTaslak(null)
      bastan()
      setMesaj({ yazi: `“${bolum.baslik}” kaydedildi, sitede görünüyor.` })
      void siteIceriginiYenile()
    } catch (e) {
      setMesaj({ yazi: e instanceof Error ? e.message : 'Kaydedilemedi.', kotu: true })
    } finally {
      setKaydediyor(false)
    }
  }
  const baslangicaDon = async () => {
    if (!(await askConfirm({
      title: 'Başlangıç içeriğine dönülsün mü?',
      body: `“${bolum.baslik}” bölümünde panelden yapılan bütün değişiklikler silinir ve geri alınamaz.`,
      tone: 'danger',
      confirmText: 'Başlangıca dön',
    }))) return
    try {
      await request(`/api/v1/site-content/${bolum.ad}`, { method: 'DELETE' })
      await cek()
      setTaslak(null)
      bastan()
      setMesaj({ yazi: `“${bolum.baslik}” başlangıç içeriğine döndü.` })
      void siteIceriginiYenile()
    } catch (e) {
      setMesaj({ yazi: e instanceof Error ? e.message : 'Geri alınamadı.', kotu: true })
    }
  }

  const veri = taslak ?? (kayitlar ? veriOku(kayitlar, bolum) : null)
  const degistir = (v: any) => { setTaslak(v); setMesaj(null) }
  return (
    <div className="si">
      <nav className="si-bolumler" aria-label="Site bölümleri">
        {SITE_BOLUMLERI.map((b) => (
          <button key={b.ad} type="button" className="si-bolum" aria-current={b === bolum ? 'true' : undefined} onClick={() => void sec(b)}>
            {b.baslik}
          </button>
        ))}
      </nav>
      <section className="si-govde" aria-label={bolum.baslik}>
        <header>
          <h3>{bolum.baslik}</h3>
          <p className="muted">{bolum.aciklama}</p>
        </header>
        {veri === null ? (
          !mesaj && <p className="hint">Yükleniyor…</p>
        ) : bolum.tekil ? (
          <KayitFormu key={`${bolum.ad}-${surum}`} alanlar={bolum.alanlar} kayit={veri} degistir={degistir} istek={request} />
        ) : (
          <KayitListesi
            key={`${bolum.ad}-${surum}`}
            kayitlar={veri}
            degistir={degistir}
            alanlar={bolum.alanlar}
            satir={bolum.satir!}
            altSatir={bolum.altSatir}
            oge={bolum.oge!}
            yeni={bolum.yeni}
            istek={request}
            acilacak={acilacak}
          />
        )}
        {mesaj && <p className={mesaj.kotu ? 'si-hata' : 'si-tamam'} role="status">{mesaj.yazi}</p>}
        <footer className="si-kaydet">
          <button type="button" className="primary-button small" disabled={taslak === null || kaydediyor} onClick={() => void kaydet()}>
            {kaydediyor ? 'Kaydediliyor…' : 'Siteye kaydet'}
          </button>
          {taslak !== null && !kaydediyor && (
            <button type="button" className="ghost-button small" onClick={() => { setTaslak(null); setMesaj(null); bastan() }}>Vazgeç</button>
          )}
          {taslak === null && kayitlar?.[bolum.ad] && (
            <button type="button" className="ghost-button small" onClick={() => void baslangicaDon()}>Başlangıç içeriğine dön</button>
          )}
          {taslak !== null && <small className="muted">Henüz kaydedilmedi</small>}
        </footer>
      </section>
      {dialog}
    </div>
  )
}
