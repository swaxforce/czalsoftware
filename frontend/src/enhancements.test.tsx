import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  EmailVerifyBox,
  extractRetryAfterSeconds,
  formatMailProvider,
  normalizeOtpInput,
} from './EmailVerifyBox'
import {
  CommandPalette,
  buildCommandEntries,
  filterCommandEntries,
} from './CommandPalette'
import appKabugu from './App.tsx?raw'
import sayfalar from './Pages.tsx?raw'

/** Kabuk (App) + sayfalar (Pages): eskiden tek dosyaydı, kurallar ikisi için de geçerli. */
const appSource = `${appKabugu}\n${sayfalar}`

describe('EmailVerifyBox', () => {
  it('renders accessible single-input 6-digit OTP verification markup', () => {
    const html = renderToStaticMarkup(
      <EmailVerifyBox
        apiBase="http://localhost:8000"
        identifier="uye@ornek.com"
        emailHint="uye@ornek.com"
        initialNotice="Doğrulama kodu gönderildi."
        initialCooldownSec={60}
        onVerified={() => {}}
        onBackToLogin={() => {}}
      />,
    )
    expect(html).toContain('inputMode="numeric"')
    expect(html).toContain('autoComplete="one-time-code"')
    expect(html).toContain('maxLength="6"')
    expect(html).toContain('role="status"')
    expect(html).toContain('(60s)')
    expect(html).toContain('Kodu doğrula')
    expect(html).toContain('Girişe dön')
    const hintIdx = html.indexOf('field-hint')
    const inputIdx = html.indexOf('otp-input')
    expect(hintIdx).toBeGreaterThan(-1)
    expect(inputIdx).toBeGreaterThan(hintIdx)
  })

  it('normalizes pasted OTP input to max 6 ASCII digits', () => {
    expect(normalizeOtpInput(' 482-910 ')).toBe('482910')
    expect(normalizeOtpInput('12ab345678')).toBe('123456')
    expect(normalizeOtpInput('')).toBe('')
  })

  it('formats mail provider labels clearly in Turkish', () => {
    expect(formatMailProvider('apps_script')).toBe('Gmail Köprüsü (Ücretsiz)')
    expect(formatMailProvider('brevo')).toBe('Brevo Ücretsiz API')
    expect(formatMailProvider('resend')).toBe('Resend API')
    expect(formatMailProvider('smtp')).toBe('SMTP')
    expect(formatMailProvider('none')).toBe('Kurulu değil')
  })

  it('extracts Retry-After seconds from header or Turkish fallback message', () => {
    const headerOnly = { get: (k: string) => (k === 'Retry-After' ? '45' : null) }
    expect(extractRetryAfterSeconds(headerOnly, 'Hata')).toBe(45)

    const bodyFallback = { get: () => null }
    expect(
      extractRetryAfterSeconds(bodyFallback, 'Çok fazla deneme. 120 saniye sonra tekrar dene.'),
    ).toBe(120)

    expect(extractRetryAfterSeconds(bodyFallback, 'Bilinmeyen hata', 60)).toBe(60)
  })
})

describe('CommandPalette', () => {
  const sampleItems = [
    { id: 1, name: 'Arduino Uno R4 WiFi', serial_number: 'CZ-ARD-01', quantity: 6, location_id: 10 },
    { id: 2, name: 'Osiloskop Rigol', serial_number: 'CZ-OSC-02', quantity: 2, location_id: 11 },
    { id: 3, name: 'İnvertör Modülü', serial_number: 'CZ-INV-03', quantity: 4, location_id: 10 },
  ]
  const sampleLocations = [
    { id: 10, name: 'A1-Raf' },
    { id: 11, name: 'B2-Dolap' },
  ]
  const noop = () => {}

  it('scopes admin page by role and includes Kod Arena quick action', () => {
    const juniorEntries = buildCommandEntries({
      staff: false,
      theme: 'dark',
      items: sampleItems,
      locations: sampleLocations,
      onNavigate: noop,
      onSelectInventoryItem: noop,
      onToggleTheme: noop,
      onOpenChat: noop,
      onOpenHelp: noop,
      onNewNote: noop,
    })
    const staffEntries = buildCommandEntries({
      staff: true,
      theme: 'dark',
      items: sampleItems,
      locations: sampleLocations,
      onNavigate: noop,
      onSelectInventoryItem: noop,
      onToggleTheme: noop,
      onOpenChat: noop,
      onOpenHelp: noop,
      onNewNote: noop,
    })
    expect(juniorEntries.some((e) => e.id === 'page:admin')).toBe(false)
    expect(staffEntries.some((e) => e.id === 'page:admin')).toBe(true)
    expect(juniorEntries.some((e) => e.id === 'ext:kod-arena')).toBe(true)
  })

  it('filters Turkish items by name, serial number, and shelf code', () => {
    const entries = buildCommandEntries({
      staff: true,
      theme: 'light',
      items: sampleItems,
      locations: sampleLocations,
      onNavigate: noop,
      onSelectInventoryItem: noop,
      onToggleTheme: noop,
      onOpenChat: noop,
      onOpenHelp: noop,
      onNewNote: noop,
    })
    expect(filterCommandEntries(entries, 'arduino').some((e) => e.id === 'item:1')).toBe(true)
    expect(filterCommandEntries(entries, 'CZ-OSC-02').some((e) => e.id === 'item:2')).toBe(true)
    expect(filterCommandEntries(entries, 'a1-raf').map((e) => e.id)).toContain('item:1')
    expect(filterCommandEntries(entries, 'invertör').some((e) => e.id === 'item:3')).toBe(true)
  })

  it('renders native dialog markup with vector icons and aria labels', () => {
    const html = renderToStaticMarkup(
      <CommandPalette
        open
        onClose={noop}
        staff
        theme="dark"
        items={sampleItems}
        locations={sampleLocations}
        currentView="overview"
        onNavigate={noop}
        onSelectInventoryItem={noop}
        onToggleTheme={noop}
        onOpenChat={noop}
        onOpenHelp={noop}
        onNewNote={noop}
      />,
    )
    expect(html).toContain('<dialog')
    expect(html).toContain('role="combobox"')
    expect(html).toContain('role="listbox"')
    expect(html).toContain('Kod Arena')
    expect(html).toContain('<svg')
  })
})

describe('swaxforce critical invariants', () => {
  it('keeps forbidden reset identifiers and watermarks absent from App.tsx', () => {
    for (const forbidden of [
      'Şifremi unuttum',
      'resetMode',
      'resetIdentifier',
      'resetToken',
      'resetPassword',
      'resetBusy',
      "params.get('token')",
      '<SectionWatermark',
    ]) {
      expect(appSource, `Forbidden token leaked: ${forbidden}`).not.toContain(forbidden)
    }
  })

  it('wires EmailVerifyBox, CommandPalette, Gmail Bridge guide, and auth/config status into App.tsx', () => {
    expect(appSource).toContain('EmailVerifyBox')
    expect(appSource).toContain('GMAIL_BRIDGE_SCRIPT')
    expect(appSource).toContain('CommandPalette')
    expect(appSource).toContain('/api/v1/auth/config')
    expect(appSource).toContain('X-Auth-Reason')
    expect(appSource).toContain('MAIL_WEBHOOK_URL')
    expect(appSource).toContain('MAIL_WEBHOOK_SECRET')
  })

  it('ships send-only Apps Script template requiring secret', async () => {
    const mod = await import('./EmailVerifyBox')
    expect(mod.GMAIL_BRIDGE_SCRIPT).toContain('MailApp.sendEmail')
    expect(mod.GMAIL_BRIDGE_SCRIPT).toContain('MAIL_WEBHOOK_SECRET')
    expect(mod.GMAIL_BRIDGE_SCRIPT).not.toContain('GmailApp.getInboxThreads')
  })
})
