import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Tarayıcının `window.prompt` / `window.confirm` kutuları yerine
 * uygulamanın kendi şık diyaloğu.
 *
 * Neden: native kutular mobilde klavye/`return` davranışı bozuk, markası yok,
 * uzun metni kıramıyor ve "yazılı onay" (SİL) isteyince ikinci bir kutu daha
 * açıyor. Burada tek kutuda, temaya uyumlu ve erişilebilir şekilde yapılıyor.
 */

export type AskOptions = {
  title: string
  body?: string
  /** true ise metin girişi gösterilir; false ise sadece onay sorusu. */
  withInput?: boolean
  label?: string
  placeholder?: string
  defaultValue?: string
  hint?: string
  inputMode?: 'text' | 'numeric'
  confirmText?: string
  cancelText?: string
  /** 'danger' → onay butonu kırmızı (geri alınamaz işlemler). */
  tone?: 'default' | 'danger'
  /** Yazılı onay: kullanıcı bu metni aynen yazmadan onay veremez (örn. "SİL"). */
  requireText?: string
  /** Enter ile onaylanabilsin mi? (varsayılan: true) */
  submitOnEnter?: boolean
}

type Pending = AskOptions

export function useAsk() {
  const [pending, setPending] = useState<Pending | null>(null)
  const [value, setValue] = useState('')
  const resolver = useRef<((value: string | null) => void) | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  // Bekleyen bir söz varken bileşen sökülürse: askıda kalmasın.
  useEffect(() => () => {
    resolver.current?.(null)
    resolver.current = null
  }, [])

  const finish = useCallback((result: string | null) => {
    const run = resolver.current
    resolver.current = null
    setPending(null)
    setValue('')
    run?.(result)
  }, [])

  const open = useCallback((opts: AskOptions) => new Promise<string | null>((resolve) => {
    // Üst üste çağrı olursa öncekini iptal et (kilitlenme olmasın).
    resolver.current?.(null)
    resolver.current = resolve
    setValue(opts.defaultValue ?? '')
    setPending(opts)
  }), [])

  /** Metin ister. İptal edilirse null döner. */
  const askText = useCallback(
    (opts: Omit<AskOptions, 'withInput'>) => open({ ...opts, withInput: true }),
    [open],
  )

  /** Onay ister. Onaylanırsa true, vazgeçilirse false döner. */
  const askConfirm = useCallback(
    async (opts: Omit<AskOptions, 'withInput'>) => (await open({ ...opts, withInput: false })) !== null,
    [open],
  )

  const confirm = useCallback(() => {
    if (!pending) return
    if (pending.requireText && value.trim() !== pending.requireText) return
    finish(pending.withInput ? value : '')
  }, [pending, value, finish])

  // Esc ile kapatma; giriş varsa otomatik odaklan.
  useEffect(() => {
    if (!pending) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        finish(null)
      }
    }
    window.addEventListener('keydown', onKey, true)
    if (pending.withInput) {
      const id = window.setTimeout(() => inputRef.current?.select(), 40)
      return () => { window.clearTimeout(id); window.removeEventListener('keydown', onKey, true) }
    }
    return () => window.removeEventListener('keydown', onKey, true)
  }, [pending, finish])

  const typedOk = !pending?.requireText || value.trim() === pending.requireText

  const dialog = pending ? (
    <div className="dialog-backdrop" onMouseDown={() => finish(null)} role="presentation">
      <form
        className={`dialog ${pending.tone === 'danger' ? 'danger' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={pending.title}
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); confirm() }}
      >
        <h3>{pending.title}</h3>
        {pending.body && <p className="dialog-body">{pending.body}</p>}

        {pending.withInput && (
          <label className="dialog-field">
            <span>{pending.label ?? 'Değer'}</span>
            <input
              ref={inputRef}
              value={value}
              autoFocus
              inputMode={pending.inputMode}
              placeholder={pending.placeholder}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
        )}

        {pending.hint && <small className="dialog-hint">{pending.hint}</small>}
        {pending.requireText && !typedOk && (
          <small className="dialog-hint warn">
            Devam etmek için <b>{pending.requireText}</b> yazman gerekiyor.
          </small>
        )}

        <div className="dialog-actions">
          <button type="button" className="ghost-button" onClick={() => finish(null)}>
            {pending.cancelText ?? 'Vazgeç'}
          </button>
          <button type="submit" className="primary-button" disabled={!typedOk}>
            {pending.confirmText ?? 'Onayla'}
          </button>
        </div>
      </form>
    </div>
  ) : null

  return { askText, askConfirm, dialog }
}

/** Onay sorusu imzası (alt bileşenlere prop olarak geçirilir). */
export type AskConfirmFn = (opts: Omit<AskOptions, 'withInput'>) => Promise<boolean>

// ═══════════════════════════════════════════════════════════════
// Çok alanlı form diyaloğu
// Ürün ekleme, ödünç talebi, arıza kaydı gibi akışlar için.
// Neden: bu işler eskiden 2–3 ardışık window.prompt ile soruluyordu
// (mobilde klavye kapanıyor, sıra karışıyor, iptal edilince yarım kalıyordu).
// ═══════════════════════════════════════════════════════════════

export type FormFieldType = 'text' | 'number' | 'select' | 'combo' | 'textarea' | 'date'

export type FormField = {
  name: string
  label: string
  type?: FormFieldType
  /** type === 'select' / 'combo' için seçenekler. */
  options?: { value: string; label: string }[]
  /**
   * type === 'combo': yazılan ad listede yoksa aynı pencerede yeni kayıt
   * oluşturulabilir (kategori/konum eklerken ayrı ekrana gitmemek için).
   */
  allowCreate?: boolean
  /** allowCreate satırındaki isim: "yeni kategori", "yeni konum". */
  createLabel?: string
  placeholder?: string
  /** Başlangıç değeri (her zaman metin olarak tutulur). */
  defaultValue?: string
  required?: boolean
  hint?: string
  min?: number
  max?: number
  inputMode?: 'text' | 'numeric'
}

export type FormOptions = {
  title: string
  body?: string
  fields: FormField[]
  confirmText?: string
  cancelText?: string
  /** 'danger' → onay butonu kırmızı (geri alınamaz işlemler). */
  tone?: 'default' | 'danger'
}

export type AskFormFn = (opts: FormOptions) => Promise<Record<string, string> | null>

/** Boş kalan zorunlu alanların etiketleri (saf fonksiyon: test edilebilir). */
export function missingRequired(fields: FormField[], values: Record<string, string>): string[] {
  return fields
    .filter((f) => f.required && !String(values[f.name] ?? '').trim())
    .map((f) => f.label)
}

/** Combo alanında "yeni kayıt" seçeneklerinin değer ön eki (`new:Sarf Malzeme`). */
export const NEW_VALUE_PREFIX = 'new:'
export const isNewValue = (value?: string) => !!value && value.startsWith(NEW_VALUE_PREFIX)
/** `new:Ad` degerinden sadece onegi kaldirir; normal secimde oldugu gibi birakir. */
export const newValueText = (value?: string) =>
  (value ?? '').startsWith(NEW_VALUE_PREFIX) ? (value as string).slice(NEW_VALUE_PREFIX.length) : (value ?? '')

/** Türkçe uyumlu küçültme (İ/I yüzünden süzme hatası olmasın). */
const foldTr = (text: string) => text.trim().toLocaleLowerCase('tr-TR')

/**
 * "Yaz & seç" alanı: kategori/konum gibi listelerde tek tek tıklamak yerine
 * adı yazıp süzersin; listede yoksa aynı pencerede yeni kaydı oluşturur.
 *
 * Değer olarak ya seçeneğin id'si ya da `new:Ad` tutulur — çağıran taraf
 * `isNewValue` ile ayırır ve gerekiyorsa önce kaydı oluşturur.
 */
export function ComboField({ field, value, set, autoFocus }: {
  field: FormField
  value: string
  set: (v: string) => void
  autoFocus?: boolean
}) {
  const options = field.options ?? []
  const picked = options.find((o) => o.value === value)
  const [draft, setDraft] = useState(() =>
    picked ? picked.label : isNewValue(value) ? newValueText(value) : '')
  const [open, setOpen] = useState(false)
  const [cursor, setCursor] = useState(0)
  const boxRef = useRef<HTMLDivElement | null>(null)

  const what = field.createLabel ?? 'kayıt'
  const query = foldTr(draft)
  const rows = (query ? options.filter((o) => foldTr(o.label).includes(query)) : options).slice(0, 8)
  const exact = options.some((o) => foldTr(o.label) === query)
  const canCreate = !!field.allowCreate && !!draft.trim() && !exact

  function choose(option: { value: string; label: string }) {
    setDraft(option.label)
    setCursor(0)
    setOpen(false)
    set(option.value)
  }
  function createNew() {
    const name = draft.trim()
    if (!name) return
    setDraft(name)
    setOpen(false)
    set(`${NEW_VALUE_PREFIX}${name}`)
  }
  function onType(text: string) {
    setDraft(text)
    setOpen(true)
    setCursor(0)
    const hit = options.find((o) => foldTr(o.label) === foldTr(text))
    if (hit) { set(hit.value); return }
    if (field.allowCreate && text.trim()) { set(`${NEW_VALUE_PREFIX}${text.trim()}`); return }
    // Eşleşme yok ve yeni kayıt açıksa: zorunlu alan boş kalır, listeden seçmeye yönlendirir.
    set('')
  }
  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) { setOpen(true); return }
      const n = rows.length + (canCreate ? 1 : 0)
      if (n > 0) setCursor((c) => (c + (e.key === 'ArrowDown' ? 1 : n - 1)) % n)
      return
    }
    if (e.key === 'Enter') {
      if (!open) return
      if (canCreate && cursor === rows.length) { e.preventDefault(); createNew(); return }
      if (rows[cursor]) { e.preventDefault(); choose(rows[cursor]) }
      return
    }
    if (e.key === 'Escape' && open) {
      // Sadece öneri listesini kapat; form diyaloğu kapanmasın.
      e.stopPropagation()
      setOpen(false)
    }
  }

  const createActive = canCreate && cursor === rows.length

  return (
    <div
      className="dialog-field wide combo-field"
      ref={boxRef}
      onBlur={(e) => {
        if (!boxRef.current?.contains(e.relatedTarget as Node | null)) setOpen(false)
      }}
    >
      <span>{field.label}{field.required ? ' *' : ''}</span>
      <div className="combo">
        <input
          type="text"
          value={draft}
          autoFocus={autoFocus}
          placeholder={field.placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-label={field.label}
          onChange={(e) => onType(e.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        {open && (rows.length > 0 || canCreate) && (
          <ul className="combo-list" role="listbox" onMouseDown={(e) => e.preventDefault()}>
            {rows.map((o, idx) => (
              <li key={o.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={value === o.value}
                  className={idx === cursor ? 'combo-opt active' : 'combo-opt'}
                  onMouseDown={() => choose(o)}
                >
                  {o.label}
                </button>
              </li>
            ))}
            {canCreate && (
              <li>
                <button
                  type="button"
                  className={createActive ? 'combo-create active' : 'combo-create'}
                  onMouseDown={createNew}
                >
                  ＋ “{draft.trim()}” ile yeni {what} oluştur
                </button>
              </li>
            )}
          </ul>
        )}
      </div>
      {canCreate ? (
        <small className="dialog-hint create-hint">
          Bu ad listede yok — kaydederken yeni {what} olarak oluşturulur.
        </small>
      ) : field.hint ? (
        <small className="dialog-hint">{field.hint}</small>
      ) : options.length === 0 ? (
        <small className="dialog-hint">
          Liste boş — yazdığın adla yeni {what} oluşturulur.
        </small>
      ) : null}
    </div>
  )
}

/**
 * Çok alanlı form ister. Vazgeçilirse null, onaylanırsa alan değerleri döner.
 * `null` kontrolü yapılmadan kaydedilmemeli: iptal ile boş değer karışmasın.
 */
export function useForm() {
  const [pending, setPending] = useState<FormOptions | null>(null)
  const [values, setValues] = useState<Record<string, string>>({})
  const resolver = useRef<((value: Record<string, string> | null) => void) | null>(null)

  // Bekleyen söz varken bileşen sökülürse askıda kalmasın.
  useEffect(() => () => {
    resolver.current?.(null)
    resolver.current = null
  }, [])

  const finish = useCallback((result: Record<string, string> | null) => {
    const run = resolver.current
    resolver.current = null
    setPending(null)
    setValues({})
    run?.(result)
  }, [])

  const askForm = useCallback<AskFormFn>((opts) => new Promise((resolve) => {
    // Üst üste çağrı olursa öncekini iptal et.
    resolver.current?.(null)
    resolver.current = resolve
    const initial: Record<string, string> = {}
    for (const f of opts.fields) initial[f.name] = f.defaultValue ?? ''
    setValues(initial)
    setPending(opts)
  }), [])

  useEffect(() => {
    if (!pending) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); finish(null) }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [pending, finish])

  const blocked = pending ? missingRequired(pending.fields, values) : []

  const formDialog = pending ? (
    <div className="dialog-backdrop" onMouseDown={() => finish(null)} role="presentation">
      <form
        className={`dialog form-dialog ${pending.tone === 'danger' ? 'danger' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={pending.title}
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); if (!blocked.length) finish(values) }}
      >
        <h3>{pending.title}</h3>
        {pending.body && <p className="dialog-body">{pending.body}</p>}

        <div className="dialog-grid">
          {pending.fields.map((f) => {
            const value = values[f.name] ?? ''
            const set = (v: string) => setValues((prev) => ({ ...prev, [f.name]: v }))
            const label = `${f.label}${f.required ? ' *' : ''}`
            if (f.type === 'combo') {
              return (
                <ComboField
                  // Form başlığı anahtarda: aynı alan adını kullanan başka
                  // form açıldığında eski yazı/liste durumu taşınmasın.
                  key={`${pending.title}-${f.name}`}
                  field={f}
                  value={value}
                  set={set}
                  autoFocus={f === pending.fields[0]}
                />
              )
            }
            if (f.type === 'select') {
              return (
                <label key={f.name} className="dialog-field">
                  <span>{label}</span>
                  <select value={value} onChange={(e) => set(e.target.value)}>
                    <option value="">Seçiniz…</option>
                    {(f.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                  {f.hint && <small className="dialog-hint">{f.hint}</small>}
                </label>
              )
            }
            if (f.type === 'textarea') {
              return (
                <label key={f.name} className="dialog-field wide">
                  <span>{label}</span>
                  <textarea
                    rows={3}
                    value={value}
                    placeholder={f.placeholder}
                    onChange={(e) => set(e.target.value)}
                  />
                  {f.hint && <small className="dialog-hint">{f.hint}</small>}
                </label>
              )
            }
            return (
              <label key={f.name} className="dialog-field">
                <span>{label}</span>
                <input
                  type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}
                  value={value}
                  autoFocus={f === pending.fields[0]}
                  inputMode={f.inputMode ?? (f.type === 'number' ? 'numeric' : undefined)}
                  placeholder={f.placeholder}
                  min={f.min}
                  max={f.max}
                  onChange={(e) => set(e.target.value)}
                />
                {f.hint && <small className="dialog-hint">{f.hint}</small>}
              </label>
            )
          })}
        </div>

        {blocked.length > 0 && (
          <small className="dialog-hint">
            Zorunlu alanlar: <b>{blocked.join(', ')}</b>
          </small>
        )}

        <div className="dialog-actions">
          <button type="button" className="ghost-button" onClick={() => finish(null)}>
            {pending.cancelText ?? 'Vazgeç'}
          </button>
          <button type="submit" className="primary-button" disabled={blocked.length > 0}>
            {pending.confirmText ?? 'Kaydet'}
          </button>
        </div>
      </form>
    </div>
  ) : null

  return { askForm, formDialog }
}

/** Belirli süre sonra otomatik kapanan bildirim (kullanıcı ×'e basmak zorunda kalmasın). */
function useAutoDismiss(text: string, dismiss: () => void, ms: number) {
  const saved = useRef(dismiss)
  saved.current = dismiss
  useEffect(() => {
    if (!text) return
    const id = window.setTimeout(() => saved.current(), ms)
    return () => window.clearTimeout(id)
  }, [text, ms])
}

/**
 * Uygulama içi bildirimler. Hata uzun süre kalır (okunması gerekir),
 * başarı bildirimi kısa sürede kendiliğinden kaybolur.
 */
export function ToastStack({ notice, error, onDismissNotice, onDismissError }: {
  notice: string
  error: string
  onDismissNotice: () => void
  onDismissError: () => void
}) {
  useAutoDismiss(notice, onDismissNotice, 5200)
  useAutoDismiss(error, onDismissError, 11000)
  if (!notice && !error) return null
  return (
    <div className="toast-stack" aria-live="polite">
      {notice && (
        <div className="toast success" role="status">
          <span className="toast-icon" aria-hidden="true">✓</span>
          <p>{notice}</p>
          <button onClick={onDismissNotice} aria-label="Bildirimi kapat">×</button>
          <i className="toast-timer" aria-hidden="true" />
        </div>
      )}
      {error && (
        <div className="toast danger" role="alert">
          <span className="toast-icon" aria-hidden="true">!</span>
          <p>{error}</p>
          <button onClick={onDismissError} aria-label="Hatayı kapat">×</button>
        </div>
      )}
    </div>
  )
}

/**
 * Veri ilk kez gelene kadar gösterilen iskelet.
 * `slowHint` → uzun sürerse "sunucu uyanıyor olabilir" açıklaması.
 */
export function ContentSkeleton({ slowHint, label }: { slowHint?: boolean; label?: string }) {
  return (
    <div className="skeleton-wrap" aria-busy="true" aria-live="polite">
      <p className="skeleton-title">{label ?? 'Veriler getiriliyor…'}</p>
      {slowHint && (
        <p className="skeleton-note">
          Ödeme yok, sunucu ücretsiz planda uyuyor olabilir — ilk açılışta 30-60 saniye sürebilir.
        </p>
      )}
      <div className="skeleton-grid">
        {[0, 1, 2, 3].map((n) => (
          <div className="skeleton-card" key={n}>
            <span className="sk sk-1" /><span className="sk sk-2" /><span className="sk sk-3" />
          </div>
        ))}
      </div>
      <div className="skeleton-lines">
        <span className="sk" /><span className="sk" /><span className="sk" /><span className="sk" />
      </div>
    </div>
  )
}

/** Klavye kısayolları yardımı (`?` veya `Ctrl/⌘ + K` sonrası 👀). */
export function ShortcutHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  const rows: [string, string][] = [
    ['/', 'Arama kutusuna atla'],
    ['Ctrl / ⌘ + K', 'Menüyü aç / kapat'],
    ['R', 'Verileri yenile'],
    ['?', 'Bu yardımı göster'],
    ['Esc', 'Açık pencereyi kapat'],
  ]
  return (
    <div className="dialog-backdrop" onMouseDown={onClose} role="presentation">
      <div className="dialog shortcuts" role="dialog" aria-modal="true" aria-label="Klavye kısayolları" onMouseDown={(e) => e.stopPropagation()}>
        <h3>⌨️ Klavye kısayolları</h3>
        <ul className="shortcut-list">
          {rows.map(([key, text]) => (
            <li key={key}><kbd>{key}</kbd><span>{text}</span></li>
          ))}
        </ul>
        <div className="dialog-actions">
          <button type="button" className="primary-button" onClick={onClose}>Anladım</button>
        </div>
      </div>
    </div>
  )
}
