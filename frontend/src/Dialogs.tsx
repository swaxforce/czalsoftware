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
