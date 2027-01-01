import { useState } from 'react'
import type { Request } from './Modules'
import { normalizeShelfCode, parseShelfCode } from './shelf'
import { Icon, type IconName } from './ui/Icon'

/**
 * Ürün ekleme paneli (aç/kapa).
 *
 * Neden panel: "Ürün ekle" düğmesi sürekli üst barda duruyordu ve her ekranda
 * göze batıyordu. Artık kapalı gelir, tıklayınca açılır.
 *
 * Tür ayrımı:
 *  💻 Bilgisayar  → CPU/RAM/GPU/disk + klavye-mouse alanları
 *  ⚡ Elektronik  → kart/modül (Arduino Uno, SIM808) + kısa not
 *  🔧 Mekanik     → teknik alan yok (tornavida, pense, kablo)
 *
 * Raf: hazır liste yok; "A3" gibi kod yazılır (A alanı, 3. göz). Kod daha önce
 * yoksa konum kaydı otomatik oluşturulur → raf düzeni ürünlerle senkron kalır.
 */

type Category = { id: number; name: string }
type Location = { id: number; name: string; kind?: string | null }
type ItemType = 'pc' | 'electronics' | 'mechanical'

const NEW_CATEGORY = '__new__'

const ITEM_TYPES: { value: ItemType; icon: IconName; label: string; hint: string }[] = [
  { value: 'pc', icon: 'computer', label: 'Bilgisayar', hint: 'Kasa, laptop, monitör, klavye, mouse gibi' },
  { value: 'electronics', icon: 'cpu', label: 'Elektronik', hint: 'Arduino, sensör, motor sürücü, devre kartı gibi' },
  { value: 'mechanical', icon: 'wrench', label: 'Mekanik / alet', hint: 'Tornavida, pense, kablo, vida gibi' },
]

const SPEC_FIELDS: Record<ItemType, { key: string; label: string; placeholder: string }[]> = {
  pc: [
    { key: 'cpu', label: 'İşlemci', placeholder: 'örn. i5-12400' },
    { key: 'ram', label: 'RAM', placeholder: 'örn. 16 GB' },
    { key: 'gpu', label: 'Ekran kartı', placeholder: 'örn. RTX 3060' },
    { key: 'disk', label: 'Disk', placeholder: 'örn. 512 GB SSD' },
    { key: 'cevre', label: 'Klavye / mouse', placeholder: 'örn. TR klavye + kablosuz mouse' },
  ],
  electronics: [
    { key: 'kart', label: 'Kart / modül', placeholder: 'örn. Arduino Uno, SIM808' },
    { key: 'besleme', label: 'Besleme / voltaj', placeholder: 'örn. 5V 2A' },
    { key: 'not', label: 'Kısa not', placeholder: 'örn. kütüphane örneği, eksik pin' },
  ],
  mechanical: [],
}

export function AddItemPanel({ request, categories, locations, open, onToggle, onCreated, setNotice, setError }: {
  request: Request
  categories: Category[]
  locations: Location[]
  open: boolean
  onToggle: (next: boolean) => void
  /** Kayıt sonrası listelerin tazelenmesi (App tarafı). */
  onCreated: () => void | Promise<void>
  setNotice: (m: string) => void
  setError: (m: string) => void
}) {
  const [name, setName] = useState('')
  const [type, setType] = useState<ItemType>('pc')
  const [category, setCategory] = useState('')
  const [newCategory, setNewCategory] = useState('')
  const [shelf, setShelf] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [minQuantity, setMinQuantity] = useState('0')
  const [serial, setSerial] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [specs, setSpecs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const fields = SPEC_FIELDS[type]

  function reset() {
    setName('')
    setCategory('')
    setNewCategory('')
    setShelf('')
    setQuantity('1')
    setMinQuantity('0')
    setSerial('')
    setImageUrl('')
    setSpecs({})
  }

  /** Kategori: seçilen id ya da yazılan yeni ad → id. */
  async function resolveCategory(): Promise<number | null> {
    if (category === NEW_CATEGORY) {
      const clean = newCategory.trim()
      if (!clean) throw new Error('Yeni kategori için bir ad yaz.')
      const existing = categories.find(
        (c) => c.name.toLocaleLowerCase('tr-TR') === clean.toLocaleLowerCase('tr-TR'),
      )
      if (existing) return existing.id
      const created = await request('/api/v1/categories', {
        method: 'POST', body: JSON.stringify({ name: clean }),
      })
      return Number(created.id)
    }
    if (!category) return null
    const id = Number(category)
    return Number.isInteger(id) && id > 0 ? id : null
  }

  /** Raf kodu → konum id. Kod daha önce yoksa "A3" adıyla raf konumu oluşturulur. */
  async function resolveShelf(): Promise<number | null> {
    const raw = shelf.trim()
    if (!raw) return null
    const code = normalizeShelfCode(raw)
    if (!code) throw new Error('Raf kodu “harf + sayı” olmalı: A3 (A alanı, 3. göz) gibi.')
    const hit = locations.find((l) => parseShelfCode(l.name)?.code === code)
    if (hit) return hit.id
    try {
      const created = await request('/api/v1/locations', {
        method: 'POST', body: JSON.stringify({ name: code, kind: 'shelf' }),
      })
      return Number(created.id)
    } catch {
      // Elimizdeki liste bayat olabilir (başka biri aynı kodu eklemiş olabilir):
      // ikinci denemede taze listeyi okuyup kodu ararız.
      const fresh = await request('/api/v1/locations').catch(() => [])
      const found = (Array.isArray(fresh) ? fresh : [])
        .find((l: { name?: string; id: number }) => parseShelfCode(l.name)?.code === code)
      if (found) return Number(found.id)
      throw new Error(`“${code}” rafı oluşturulamadı. “Kulüp alanları” ekranından kontrol et.`)
    }
  }

  /** Tür bazlı alanları JSON specs'e çevirir (boş alanlar yazılmaz). */
  function buildSpecs(): string | null {
    const label = ITEM_TYPES.find((t) => t.value === type)?.label
    const out: Record<string, string> = {}
    // Tür bilgisi de kayda geçer: kartta "TÜR Bilgisayar" olarak görünür.
    if (label) out.tur = label
    fields.forEach((f) => {
      const value = (specs[f.key] ?? '').trim()
      if (value) out[f.key] = value
    })
    return Object.keys(out).length ? JSON.stringify(out) : null
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    const cleanName = name.trim()
    if (!cleanName) { setError('Ürün adı zorunlu.'); return }
    const qty = Number(quantity || '0')
    const minQty = Number(minQuantity || '0')
    if (!Number.isInteger(qty) || qty < 0 || !Number.isInteger(minQty) || minQty < 0) {
      setError('Stok ve minimum stok negatif olmayan tam sayı olmalı.')
      return
    }
    const link = imageUrl.trim()
    if (link && !link.startsWith('https://')) {
      setError('Görsel bağlantısı https:// ile başlamalı ya da boş bırakılmalı.')
      return
    }
    setBusy(true)
    try {
      const categoryId = await resolveCategory()
      const locationId = await resolveShelf()
      const created = await request('/api/v1/items', {
        method: 'POST',
        body: JSON.stringify({
          name: cleanName,
          serial_number: serial.trim() || null,
          category_id: categoryId,
          location_id: locationId,
          image_url: link || null,
          specs: buildSpecs(),
          quantity: 0,
          min_quantity: minQty,
        }),
      })
      if (qty > 0) {
        await request('/api/v1/stock-movements', {
          method: 'POST',
          body: JSON.stringify({
            item_id: created.id, movement_type: 'stock_in', quantity: qty, reason: 'Açılış stoğu',
          }),
        })
      }
      const code = normalizeShelfCode(shelf.trim())
      setNotice(
        `“${cleanName}” envantere eklendi`
        + `${qty > 0 ? ` · ${qty} adet stok girişi` : ''}`
        + `${code ? ` · raf ${code}` : ''}`,
      )
      reset()
      onToggle(false)
      await onCreated()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ürün eklenemedi.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={open ? 'panel add-item open' : 'panel add-item'}>
      {open ? (
        <div className="panel-head">
          <div>
            <h2>Ürün ekle</h2>
            <p className="muted">
              Raf için liste yok: <b>A3</b> yazman yeterli (A alanı, 3. göz). Olmayan satır kendiliğinden açılır.
            </p>
          </div>
          <button type="button" onClick={() => onToggle(false)}>Kapat</button>
        </div>
      ) : (
        <div className="add-item-head">
          <button type="button" className="add-item-toggle" onClick={() => onToggle(true)} aria-expanded={false}>
            <span aria-hidden="true">＋</span> Ürün ekle
          </button>
        </div>
      )}

      {open && (
        <form className="add-item-body" onSubmit={submit}>
          <div className="field-grid">
            <label className="field wide">Ürün adı
              <input
                value={name} onChange={(e) => setName(e.target.value)}
                placeholder="örn. Tornavida seti / Laptop / Arduino Uno" required
              />
            </label>
          </div>

          <div className="segmented" role="radiogroup" aria-label="Ekipman türü">
            {ITEM_TYPES.map((t) => (
              <button
                type="button"
                key={t.value}
                role="radio"
                aria-checked={type === t.value}
                className={type === t.value ? 'selected' : ''}
                onClick={() => setType(t.value)}
                title={t.hint}
              >
                <Icon name={t.icon} /> {t.label}
              </button>
            ))}
          </div>
          <p className="hint segmented-hint">{ITEM_TYPES.find((t) => t.value === type)?.hint}</p>

          <div className="field-grid">
            {/* KULLANICI GERI BILDIRIMI: "kategori ne demek, nereye ekliyom
                az anlasilir". Kategori = yalnizca urunleri gruplamak icin
                etiket; zorunlu DEGIL ve nereye eklendigini etkilemez.
                Bu yuzden once aciklamasi, sonra secici geliyor. */}
            <label className="field wide">Grup adı <span className="field-help">
              Sadece düzen için. Ürünü gruplar (örn. Elektronik, Motor, Kablo).
              Boş bırakabilirsin, hiçbir şeyi etkilemez.
            </span>
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Grup seçmedim</option>
                {categories.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
                <option value={NEW_CATEGORY}>＋ Yeni grup adı yaz…</option>
              </select>
            </label>
            <label className="field">Nerede duruyor? <span className="field-help">
              Ürünün bulunduğu yer. Kod yazman yeterli, örn. A3.{' '}
              <b>A</b> = saha (A, B, C…), <b>3</b> = o sahanın 3. rafı.
            </span>
              <input
                value={shelf} onChange={(e) => setShelf(e.target.value)}
                placeholder="A3" inputMode="text"
              />
            </label>
            {category === NEW_CATEGORY && (
              <label className="field wide">Yeni grup adı
                <input
                  value={newCategory} onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="örn. Elektronik"
                />
              </label>
            )}
          </div>

          {fields.length > 0 && (
            <div className="field-grid">
              {fields.map((f) => (
                <label key={f.key} className="field">{f.label}
                  <input
                    value={specs[f.key] ?? ''}
                    onChange={(e) => setSpecs({ ...specs, [f.key]: e.target.value })}
                    placeholder={f.placeholder}
                  />
                </label>
              ))}
            </div>
          )}

          <div className="field-grid">
            {/* "Açılış stoğu" / "Minimum stok" belirsizdi; ikisi de günlük
                kullanıcıyı ilgilendirmiyor. Gerçekten gerekli olan ALAN
                sayısı azaltıldı: miktar + seri no + görsel. */}
            <label className="field">Kaç tane var? <span className="field-help">
              Şu an stokta kaç adet olduğu. Genelde 1.
            </span>
              <input type="number" min={0} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </label>
            {type !== 'mechanical' && (
              <label className="field">Seri numarası <span className="field-help">
                Varsa yaz (örn. KLUP-0001). Zorunlu değil.
              </span>
                <input
                  value={serial} onChange={(e) => setSerial(e.target.value)}
                  placeholder="KLUP-0001"
                />
              </label>
            )}
            <label className="field wide">Görsel bağlantısı <span className="field-help">
              İnternetteki bir fotoğrafın adresi. Boş bırakabilirsin.
            </span>
              <input
                value={imageUrl} onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://…/urun.jpg"
              />
            </label>
          </div>

          <details className="field-advanced">
            <summary>Az kullanılan ayarlar</summary>
            <div className="field-grid">
              <label className="field">Minimum stok <span className="field-help">
                Bu sayının altına inince uyarı çıkar. Çoğu üründe 0 bırakılır.
              </span>
                <input type="number" min={0} value={minQuantity} onChange={(e) => setMinQuantity(e.target.value)} />
              </label>
            </div>
          </details>

          <div className="add-item-actions">
            <button type="submit" className="primary-button" disabled={busy}>
              {busy ? <><span className="spinner" aria-hidden="true" /> Kaydediliyor…</> : 'Ürünü kaydet'}
            </button>
            <button type="button" onClick={() => { reset(); onToggle(false) }}>Vazgeç</button>
            <p className="hint">
              Açılış stoğu girersen stok girişi hareketi de düşer; minimum stok altına inince uyarı çıkar.
            </p>
          </div>
        </form>
      )}
    </section>
  )
}
