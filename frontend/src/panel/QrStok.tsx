import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { QRCodeSVG } from 'qrcode.react'
import type { Item } from '../Pages'
import { islemAnahtari, koduCoz, kodunUrunu, urunAdresi } from '../qrKod'
import { Icon } from '../ui/Icon'
import { ModalShell } from '../ui/ModalShell'
import './qr.css'

type Istek = (path: string, options?: RequestInit) => Promise<any>
type Hareket = { id: number; user_id: number; movement_type: string; quantity: number; new_quantity: number; timestamp: string }

const hataMetni = (e: unknown, yedek: string) => (e instanceof Error && e.message ? e.message : yedek)

/** "3 dk önce" gibi; eski hareketlerde tarih. */
export function neZaman(zaman: string, simdi: number = Date.now()): string {
  const t = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(zaman) ? zaman : `${zaman}Z`)
  const dk = Math.floor((simdi - t.getTime()) / 60000)
  if (dk < 1) return 'az önce'
  if (dk < 60) return `${dk} dk önce`
  if (dk < 24 * 60) return `${Math.floor(dk / 60)} saat önce`
  return t.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })
}

/**
 * Etiketi okutulan ürün. Açılması hiçbir şeyi değiştirmez; sayı yalnız
 * düğmeye basınca düşer ve kimin düşürdüğü hareket kaydına yazılır.
 */
export function OkutulanUrun({ id, staff, request, userName, onDegisti, onBaska, onOdunc, onClose }: {
  id: number
  staff: boolean
  request: Istek
  userName: (id: number) => string
  onDegisti: () => void
  onBaska: () => void
  onOdunc: () => void
  onClose: () => void
}) {
  const [urun, setUrun] = useState<Item | null>(null)
  const [son, setSon] = useState<Hareket | null>(null)
  const [adet, setAdet] = useState(1)
  const [durum, setDurum] = useState<'hazir' | 'gidiyor' | 'oldu' | 'geriAlindi'>('hazir')
  const [hata, setHata] = useState('')
  const [hareket, setHareket] = useState<Hareket | null>(null)
  const anahtar = useRef(islemAnahtari())
  const geriAnahtari = useRef(islemAnahtari())
  const mesgul = useRef(false)
  const istek = useRef(request)
  istek.current = request

  useEffect(() => {
    let acik = true
    istek.current(`/api/v1/items/${id}`)
      .then((u: Item) => acik && setUrun(u))
      .catch((e) => acik && setHata(/bulunamadı/i.test(hataMetni(e, '')) ? 'Bu etiketin ürünü stokta kayıtlı değil. Silinmiş olabilir.' : hataMetni(e, 'Ürün açılamadı.')))
    istek.current(`/api/v1/stock-movements?item_id=${id}&limit=1`)
      .then((l: Hareket[]) => acik && setSon(l[0] ?? null))
      .catch(() => {})
    return () => { acik = false }
  }, [id])

  const kalan = urun?.quantity ?? 0

  async function gonder(tur: 'stock_out' | 'stock_in', miktar: number, sebep: string, key: string) {
    if (mesgul.current) return null
    mesgul.current = true
    setHata('')
    setDurum('gidiyor')
    try {
      const h: Hareket = await request('/api/v1/stock-movements', {
        method: 'POST',
        body: JSON.stringify({ item_id: id, movement_type: tur, quantity: miktar, reason: sebep, client_key: key }),
      })
      setUrun((u) => u && { ...u, quantity: h.new_quantity })
      onDegisti()
      return h
    } catch (e) {
      setHata(hataMetni(e, 'İşlem yapılamadı.'))
      return null
    } finally {
      mesgul.current = false
    }
  }

  async function dusur() {
    const h = await gonder('stock_out', adet, 'QR ile stok çıkışı', anahtar.current)
    if (h) setHareket(h)
    setDurum(h ? 'oldu' : 'hazir')
  }

  async function geriAl() {
    if (!hareket) return
    const h = await gonder('stock_in', hareket.quantity, 'QR ile çıkış geri alındı', geriAnahtari.current)
    setDurum(h ? 'geriAlindi' : 'oldu')
  }

  const bitti = durum === 'oldu' || durum === 'geriAlindi' || (durum === 'gidiyor' && hareket !== null)

  return (
    <ModalShell title={urun?.name ?? 'Etiket okundu'} className="qs" onClose={onClose}>
      {!urun && !hata && <p className="qs-not" role="status">Ürün açılıyor…</p>}
      {urun && (
        <p className="qs-sayi" aria-live="polite">
          <strong>{urun.quantity}</strong>
          {' adet var'}
          {urun.quantity <= urun.min_quantity && <em>en az {urun.min_quantity} olmalı</em>}
        </p>
      )}
      {hata && <p className="qs-hata" role="alert">{hata}</p>}
      {urun && bitti && (
        <>
          <p className="qs-oldu" role="status">
            {durum === 'geriAlindi'
              ? 'Geri alındı, sayı eski haline döndü.'
              : `${hareket!.quantity} adet düşürüldü. Kayda senin adınla geçti.`}
          </p>
          <div className="qs-dugmeler">
            <button type="button" className="qs-ana" onClick={onBaska}>
              <Icon name="qr" size={20} />
              Başka etiket okut
            </button>
            {durum !== 'geriAlindi' && (
              <button type="button" disabled={durum === 'gidiyor'} onClick={() => void geriAl()}>
                <Icon name="undo" size={18} />
                Geri al
              </button>
            )}
          </div>
        </>
      )}
      {urun && !bitti && staff && kalan > 0 && (
        <>
          <div className="qs-adet" role="group" aria-label="Düşürülecek adet">
            <button type="button" aria-label="Bir azalt" disabled={adet <= 1 || durum === 'gidiyor'} onClick={() => setAdet((a) => a - 1)}>
              <Icon name="minus" size={22} />
            </button>
            <output>{adet}</output>
            <button type="button" aria-label="Bir artır" disabled={adet >= kalan || durum === 'gidiyor'} onClick={() => setAdet((a) => a + 1)}>
              <Icon name="add" size={22} />
            </button>
          </div>
          <div className="qs-dugmeler">
            <button type="button" className="qs-ana" disabled={durum === 'gidiyor'} onClick={() => void dusur()}>
              {durum === 'gidiyor' ? 'Düşürülüyor…' : `${adet} adet düşür`}
            </button>
          </div>
        </>
      )}
      {urun && !bitti && staff && kalan === 0 && <p className="qs-not">Stokta kalmamış, düşürülecek bir şey yok.</p>}
      {urun && !bitti && !staff && (
        <>
          <p className="qs-not">Sayıyı yalnız yetkililer düşürebilir. Parça lazımsa ödünç iste.</p>
          <div className="qs-dugmeler">
            <button type="button" className="qs-ana" onClick={onOdunc}>Ödünç iste</button>
          </div>
        </>
      )}
      {urun && !bitti && son?.movement_type === 'stock_out' && (
        <p className="qs-son">
          Son çıkış: {userName(son.user_id)}, {neZaman(son.timestamp)}, {son.quantity} adet
        </p>
      )}
    </ModalShell>
  )
}

const KAMERA_HATASI: Record<string, string> = {
  NotAllowedError: 'Kamera izni verilmedi. Tarayıcı ayarından izin ver ya da etiketi telefonunun kendi kamerasıyla okut.',
  NotFoundError: 'Bu cihazda kamera bulunamadı. Etiketi telefonunun kamerasıyla okutabilirsin.',
  NotReadableError: 'Kamerayı başka bir uygulama kullanıyor. Onu kapatıp yeniden dene.',
}

/** Site içi okuyucu: kamerayı açar, ilk geçerli etikette kapatıp haber verir. */
export function QrOkuyucu({ items, onUrun, onClose }: { items: Item[]; onUrun: (id: number) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [hata, setHata] = useState('')
  const [uyari, setUyari] = useState('')
  const sonHal = useRef({ items, onUrun })
  sonHal.current = { items, onUrun }

  useEffect(() => {
    let acik = true
    let akis: MediaStream | null = null
    let sayac = 0
    const kapat = () => {
      acik = false
      window.clearTimeout(sayac)
      akis?.getTracks().forEach((t) => t.stop())
    }
    async function baslat() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setHata('Bu tarayıcı kamerayı açamıyor. Etiketi telefonunun kendi kamerasıyla okut.')
        return
      }
      try {
        const [{ default: jsQR }, acilan] = await Promise.all([
          import('jsqr'),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }),
        ])
        akis = acilan
        const v = video.current
        if (!acik || !v) { kapat(); return }
        v.srcObject = acilan
        await v.play()
        const tuval = document.createElement('canvas')
        const ciz = tuval.getContext('2d', { willReadFrequently: true })!
        const bak = () => {
          if (!acik) return
          if (v.videoWidth) {
            const oran = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight))
            tuval.width = Math.round(v.videoWidth * oran)
            tuval.height = Math.round(v.videoHeight * oran)
            ciz.drawImage(v, 0, 0, tuval.width, tuval.height)
            const kare = ciz.getImageData(0, 0, tuval.width, tuval.height)
            const metin = jsQR(kare.data, kare.width, kare.height, { inversionAttempts: 'dontInvert' })?.data
            if (metin) {
              const kod = koduCoz(metin)
              const urun = kod && kodunUrunu(kod, sonHal.current.items)
              if (urun) {
                kapat()
                navigator.vibrate?.(60)
                sonHal.current.onUrun(urun)
                return
              }
              setUyari(kod ? 'Bu etiketin ürünü stokta bulunamadı.' : 'Bu bir stok etiketi değil.')
            }
          }
          sayac = window.setTimeout(bak, 120)
        }
        bak()
      } catch (e) {
        if (!acik) return
        kapat()
        setHata(KAMERA_HATASI[(e as Error)?.name] ?? 'Kamera açılamadı. Etiketi telefonunun kendi kamerasıyla okut.')
      }
    }
    void baslat()
    return kapat
  }, [])

  return (
    <ModalShell title="QR okut" className="qs qs--kamera" onClose={onClose}>
      {hata ? <p className="qs-hata" role="alert">{hata}</p> : (
        <>
          <div className="qs-kamera">
            <video ref={video} muted playsInline aria-label="Kamera görüntüsü" />
            <span aria-hidden="true" />
          </div>
          <p className="qs-not" role="status">{uyari || 'Etiketi çerçevenin içine getir. Okununca ürün açılır, sayı sen onaylayınca düşer.'}</p>
        </>
      )}
    </ModalShell>
  )
}

/** Yazdırılacak etiketler. Ekranda görünmez, yazdırırken sayfada yalnız bunlar kalır. */
function EtiketKagidi({ items }: { items: Item[] }) {
  return createPortal(
    <div className="et-kagit" aria-hidden="true">
      {items.map((i) => (
        <div key={i.id} className="et">
          <QRCodeSVG value={urunAdresi(i.id)} size={96} level="M" marginSize={2} bgColor="#ffffff" fgColor="#000000" />
          <div>
            <strong>{i.name}</strong>
            <span>{i.serial_number || `No ${i.id}`}</span>
          </div>
        </div>
      ))}
    </div>,
    document.body,
  )
}

/** Etiket penceresi: tek ürünün kodu ya da listedeki bütün ürünlerin etiketleri. */
export function QrEtiket({ items, onClose }: { items: Item[]; onClose: () => void }) {
  const tek = items.length === 1 ? items[0] : null
  return (
    <ModalShell title={tek ? tek.name : `${items.length} ürünün etiketi`} className="qs" onClose={onClose} closeOnBackdrop>
      <div className={tek ? 'qs-kod' : 'qs-kodlar'}>
        {items.map((i) => (
          <figure key={i.id}>
            <QRCodeSVG value={urunAdresi(i.id)} size={tek ? 200 : 84} level="M" marginSize={2} bgColor="#ffffff" fgColor="#000000" title={`${i.name} etiketi`} />
            {!tek && <figcaption>{i.name}</figcaption>}
          </figure>
        ))}
      </div>
      <p className="qs-not">Yazdırıp kutusuna yapıştır. Telefonun kamerasıyla okutunca ürün açılır, sayı yalnız onaylayınca düşer.</p>
      <div className="qs-dugmeler">
        <button type="button" className="qs-ana" onClick={() => window.print()}>
          <Icon name="printer" size={20} />
          Yazdır
        </button>
      </div>
      <EtiketKagidi items={items} />
    </ModalShell>
  )
}
