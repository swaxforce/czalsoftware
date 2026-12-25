import { useEffect, useId, useRef, useState } from 'react'
import type { ClipboardEvent, FormEvent } from 'react'

export type AuthConfig = {
  mail_enabled: boolean
  mail_provider: 'apps_script' | 'brevo' | 'resend' | 'smtp' | 'none' | string
  email_verification_required: boolean
  bruteforce_protection: boolean
}

export type EmailVerifyResult = {
  email_verified: boolean
  active?: boolean
  message?: string
}

export const GMAIL_BRIDGE_SCRIPT = `function _jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function _safeEqual(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  var diff = sa.length ^ sb.length;
  var len = Math.max(sa.length, sb.length);
  for (var i = 0; i < len; i++) {
    diff |= (sa.charCodeAt(i) || 0) ^ (sb.charCodeAt(i) || 0);
  }
  return diff === 0 && sb.length > 0;
}

function doPost(e) {
  try {
    var expected = PropertiesService.getScriptProperties().getProperty('MAIL_WEBHOOK_SECRET') || '';
    if (!expected) {
      return _jsonResponse({ ok: false, error: 'MAIL_WEBHOOK_SECRET ayarli degil.' });
    }
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var data = JSON.parse(raw);
    if (!_safeEqual(data.secret, expected)) {
      return _jsonResponse({ ok: false, error: 'Yetkisiz istek.' });
    }
    var to = String(data.to || '').trim();
    var subject = String(data.subject || '').trim().slice(0, 180);
    var text = String(data.text || '');
    var html = data.html ? String(data.html) : '';
    var fromName = String(data.fromName || 'CZAL Software').trim().slice(0, 80);
    if (!to || to.indexOf('@') === -1 || !subject) {
      return _jsonResponse({ ok: false, error: 'Gecersiz alici veya konu.' });
    }
    var options = { name: fromName };
    if (html) options.htmlBody = html;
    MailApp.sendEmail(to, subject, text, options);
    return _jsonResponse({ ok: true, remainingQuota: MailApp.getRemainingDailyQuota() });
  } catch (err) {
    return _jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}`

export function formatMailProvider(provider?: string | null): string {
  switch ((provider ?? '').toLowerCase()) {
    case 'apps_script':
      return 'Gmail Köprüsü (Ücretsiz)'
    case 'brevo':
      return 'Brevo Ücretsiz API'
    case 'resend':
      return 'Resend API'
    case 'smtp':
      return 'SMTP'
    default:
      return 'Kurulu değil'
  }
}

export function normalizeOtpInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 6)
}

export function extractRetryAfterSeconds(
  headers: { get(name: string): string | null },
  message?: string,
  fallback = 60,
): number {
  const headerVal = headers.get('Retry-After')
  if (headerVal) {
    const parsed = Number.parseInt(headerVal, 10)
    if (Number.isFinite(parsed) && parsed > 0) return parsed
  }
  if (message) {
    const match = message.match(/(\d+)\s*saniye/i)
    if (match) {
      const parsed = Number.parseInt(match[1], 10)
      if (Number.isFinite(parsed) && parsed > 0) return parsed
    }
  }
  return fallback
}

export type EmailVerifyBoxProps = {
  apiBase: string
  identifier: string
  emailHint?: string
  initialNotice?: string
  initialCooldownSec?: number
  onVerified: (result: EmailVerifyResult) => void
  onBackToLogin: () => void
}

/**
 * E-posta 6 haneli doğrulama kodu (OTP) bileşeni.
 *
 * Modern Web Guidance gereği tek bir `type="text" inputMode="numeric"
 * autoComplete="one-time-code"` alanı kullanılır; 6 ayrı kutuya bölmek
 * otomatik doldurma, yapıştırma ve ekran okuyucu deneyimini bozar.
 */
export function EmailVerifyBox({
  apiBase,
  identifier,
  emailHint,
  initialNotice = '',
  initialCooldownSec = 0,
  onVerified,
  onBackToLogin,
}: EmailVerifyBoxProps) {
  const idInputId = useId()
  const otpInputId = useId()
  const hintId = useId()
  const otpRef = useRef<HTMLInputElement | null>(null)

  const [activeId, setActiveId] = useState(identifier)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [resendBusy, setResendBusy] = useState(false)
  const [cooldown, setCooldown] = useState(initialCooldownSec)
  const [lockSeconds, setLockSeconds] = useState(0)
  const [error, setError] = useState('')
  const [status, setStatus] = useState(initialNotice)

  useEffect(() => {
    setActiveId(identifier)
  }, [identifier])

  useEffect(() => {
    otpRef.current?.focus()
  }, [])

  useEffect(() => {
    if (cooldown <= 0) return
    const id = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(id)
  }, [cooldown])

  useEffect(() => {
    if (lockSeconds <= 0) return
    const id = window.setInterval(() => {
      setLockSeconds((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(id)
  }, [lockSeconds])

  function handleOtpPaste(e: ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData('text')
    const digits = normalizeOtpInput(text)
    if (!digits) return
    e.preventDefault()
    setCode(digits)
    setError('')
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const cleanId = activeId.trim()
    const cleanCode = normalizeOtpInput(code)
    setError('')
    setStatus('')
    if (!cleanId) {
      setError('Kullanıcı adı veya e-posta adresini gir.')
      return
    }
    if (cleanCode.length !== 6) {
      setError('Lütfen 6 haneli doğrulama kodunu eksiksiz gir.')
      return
    }
    if (lockSeconds > 0) return

    setBusy(true)
    try {
      const response = await fetch(`${apiBase}/api/v1/auth/verify-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleanId, code: cleanCode }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        const detail = typeof body?.detail === 'string'
          ? body.detail
          : 'Doğrulama kodu geçersiz veya süresi dolmuş.'
        if (response.status === 429) {
          const secs = extractRetryAfterSeconds(response.headers, detail, 60)
          setLockSeconds(secs)
        }
        setError(detail)
        return
      }
      const message = typeof body?.message === 'string'
        ? body.message
        : 'E-posta adresin başarıyla doğrulandı.'
      setStatus(message)
      onVerified({
        email_verified: Boolean(body?.email_verified ?? true),
        active: typeof body?.active === 'boolean' ? body.active : undefined,
        message,
      })
    } catch {
      setError('Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene.')
    } finally {
      setBusy(false)
    }
  }

  async function handleResend() {
    const cleanId = activeId.trim()
    setError('')
    setStatus('')
    if (!cleanId) {
      setError('Yeni kod göndermek için kullanıcı adı veya e-posta adresini gir.')
      return
    }
    if (cooldown > 0 || resendBusy) return

    setResendBusy(true)
    try {
      const response = await fetch(`${apiBase}/api/v1/auth/resend-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: cleanId }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        const detail = typeof body?.detail === 'string'
          ? body.detail
          : 'Yeni doğrulama kodu gönderilemedi.'
        if (response.status === 429) {
          setCooldown(extractRetryAfterSeconds(response.headers, detail, 60))
        }
        setError(detail)
        return
      }
      setCooldown(60)
      setCode('')
      setStatus(
        typeof body?.message === 'string'
          ? body.message
          : 'Eğer hesap doğrulama bekliyorsa yeni 6 haneli kod gönderildi.',
      )
      otpRef.current?.focus()
    } catch {
      setError('Sunucuya ulaşılamadı. Birkaç saniye sonra tekrar dene.')
    } finally {
      setResendBusy(false)
    }
  }

  return (
    <form className="email-verify-box" onSubmit={handleSubmit} method="POST" noValidate>
      <div className="email-verify-head">
        <h2>E-posta doğrulama</h2>
        <p className="muted">
          {emailHint
            ? <><strong>{emailHint}</strong> adresine gönderilen kodu aşağıya gir.</>
            : 'Hesabını etkinleştirmek için gelen kutundaki 6 haneli kodu gir.'}
        </p>
      </div>

      <label htmlFor={idInputId}>
        Kullanıcı adı veya e-posta
        <input
          id={idInputId}
          type="text"
          value={activeId}
          onChange={(e) => setActiveId(e.target.value)}
          autoComplete="username"
          placeholder="kullanıcı adı veya ad@ornek.com"
          required
        />
      </label>

      <div className="otp-field">
        <label htmlFor={otpInputId}>Doğrulama kodu</label>
        {/* İpucu girişin ÜSTÜNDE: mobil klavye ve otomatik doldurma balonu yazıyı kapatmasın. */}
        <p id={hintId} className="field-hint">
          6 haneli sayısal kodu yapıştırabilir veya doğrudan yazabilirsin.
        </p>
        <input
          ref={otpRef}
          id={otpInputId}
          name="code"
          type="text"
          className="otp-input"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          value={code}
          onChange={(e) => {
            setCode(normalizeOtpInput(e.target.value))
            if (error) setError('')
          }}
          onPaste={handleOtpPaste}
          aria-describedby={hintId}
          placeholder="000000"
          required
        />
      </div>

      {lockSeconds > 0 && (
        <p className="error" role="alert">
          Çok fazla hatalı deneme. {lockSeconds} saniye sonra tekrar deneyebilirsin.
        </p>
      )}
      {error && lockSeconds === 0 && (
        <p className="error" role="alert">{error}</p>
      )}
      {status && (
        <p className="success-note" role="status" aria-live="polite">{status}</p>
      )}

      <button
        type="submit"
        className="primary-button"
        disabled={busy || lockSeconds > 0 || code.length !== 6 || !activeId.trim()}
      >
        {busy ? (
          <><span className="spinner" aria-hidden="true" /> Doğrulanıyor…</>
        ) : lockSeconds > 0 ? (
          `Bekleyin (${lockSeconds}s)`
        ) : (
          'Kodu doğrula'
        )}
      </button>

      <div className="email-verify-actions">
        <button
          type="button"
          className="outline-button small"
          onClick={() => void handleResend()}
          disabled={cooldown > 0 || resendBusy || !activeId.trim()}
        >
          {resendBusy
            ? 'Gönderiliyor…'
            : cooldown > 0
              ? `Tekrar gönder (${cooldown}s)`
              : 'Yeni kod gönder'}
        </button>
        <button
          type="button"
          className="back-link"
          onClick={onBackToLogin}
        >
          ← Girişe dön
        </button>
      </div>
    </form>
  )
}
