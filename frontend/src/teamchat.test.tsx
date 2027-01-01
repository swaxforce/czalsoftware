import { describe, expect, it } from 'vitest'
import { PIN_PRESETS } from './Modules'
import { chatSeenKey, freshIds, parseStamp } from './chatSeen'

import modulesSource from './Modules.tsx?raw'
import appKabugu from './App.tsx?raw'
import sayfalar from './Pages.tsx?raw'

/** Kabuk (App) + sayfalar (Pages): eskiden tek dosyaydı, kurallar ikisi için de geçerli. */
const appSource = `${appKabugu}\n${sayfalar}`

/**
 * Sohbet ve ekip üyeliği sözleşmesi.
 *
 * Bunlar kaynak düzeyinde testlerdir: bileşenler render edilmez, davranış
 * kuralları ve sunucu sözleşmesi sabitlenir. Asıl yetki doğrulaması
 * backend'dedir (backend/tests/test_team_chat_permissions.py).
 */
describe('sohbet sabitleme seçenekleri', () => {
  it('hazır süreler sunar (2 hafta / 1 ay / 2 ay…)', () => {
    const gunler = PIN_PRESETS.map((p) => p.days)
    expect(gunler, 'sabitlemeyi kaldırma seçeneği olmalı').toContain(null)
    expect(gunler, '2 hafta olmalı').toContain(14)
    expect(gunler, '1 ay olmalı').toContain(30)
    expect(gunler, '2 ay olmalı').toContain(60)
    // Süreler pozitif olmalı; 0 "sabitlenmiş gibi" görünür ama hemen düşer.
    for (const d of PIN_PRESETS) {
      if (d.days !== null) expect(d.days).toBeGreaterThan(0)
    }
  })

  it('her seçeneğin okunabilir bir etiketi var', () => {
    for (const p of PIN_PRESETS) {
      expect(p.label.length, 'etiket boş').toBeGreaterThan(0)
    }
  })

  it('sabitleme uç noktasına gün sayısı gönderilir', () => {
    expect(modulesSource).toContain('/pin')
    expect(modulesSource).toContain('days')
  })
})

describe('mesaj düzenleme / silme düğmeleri', () => {
  it('sunucu yetkisi olmadan düğme gösterilmez', () => {
    // `can_modify` backend'den gelir; istemci kendi rolünü tahmin etmez.
    expect(modulesSource).toContain('can_modify')
    expect(modulesSource).toContain('m.can_modify')
  })

  it('düzenleme ve silme uçları doğru yöntemle çağrılır', () => {
    expect(modulesSource).toContain("method: 'PATCH'")
    expect(modulesSource).toContain("method: 'DELETE'")
  })

  it('düzenlenmiş mesaj "düzenlendi" rozeti gösterir', () => {
    expect(modulesSource).toContain('msg-edited')
    expect(modulesSource).toContain('m.edited')
  })
})

describe('ekip sohbeti erişimi', () => {
  it('erişilemeyen oda tıklanamaz', () => {
    // `can_access=false` olan odaya tıklanınca sunucu 403 döner; arayüz
    // erken durmalı ki kullanıcı boş ekranla karşılaşmasın.
    expect(modulesSource).toContain('can_access')
    expect(modulesSource).toContain('disabled={!r.can_access}')
  })

  it('her odanın sabit mesaj sayısı gösterilir', () => {
    expect(modulesSource).toContain('pinned_count')
    expect(modulesSource).toContain('pin-chip')
  })

  it('sabitli mesaj görsel olarak işaretlenir', () => {
    expect(modulesSource).toContain('is-pinned')
    expect(modulesSource).toContain('Sabit')
  })
})

describe('pano ekip üyeliği yönetimi', () => {
  it('üye ekleme/çıkarma panoda var', () => {
    expect(appSource).toContain('team-members-panel')
    expect(appSource).toContain('addMember')
    expect(appSource).toContain('removeMember')
  })

  it('ekip üyeliği kuralı arayüzde anlatılır', () => {
    expect(appSource).toContain('yalnız bu kişiler görür')
  })
})

describe('okundu işareti kullanıcıya özeldir', () => {
  it('anahtar kullanıcı kimliğini içerir', () => {
    // Aynı cihazda iki kişi girince biri diğerinin işaretini bozmamalı.
    expect(chatSeenKey(7)).toBe('chat_seen_at:7')
    expect(chatSeenKey(9)).toBe('chat_seen_at:9')
    expect(chatSeenKey(7)).not.toBe(chatSeenKey(9))
  })

  it('kimlik yoksa geriye uyumlu eski anahtarı kullanır', () => {
    expect(chatSeenKey(undefined)).toBe('chat_seen_at')
    expect(chatSeenKey(null)).toBe('chat_seen_at')
  })

  it('çıkıp girince eski mesaj yeni sayılmaz', () => {
    // seenAt geçmiş bir andaysa, o andan önceki mesajlar okunmuş sayılır.
    const gecmise = 1_700_000_000_000
    const eski = [{ id: 1, user_id: 5, created_at: '2026-01-01T10:00:00Z' }]
    expect(freshIds(eski, 5, gecmise), 'eski mesaj yeni sayılmamalı').toEqual([])
  })

  it('kendi mesajımız okunmamış sayılmaz', () => {
    const liste = [{ id: 2, user_id: 5, created_at: '2026-06-01T10:00:00Z' }]
    expect(freshIds(liste, 5, 1)).toEqual([])
  })

  it('başkasının yeni mesajı okunmamış sayılır', () => {
    const liste = [{ id: 3, user_id: 6, created_at: '2026-06-01T10:00:00Z' }]
    expect(freshIds(liste, 5, 1)).toEqual([3])
  })

  it('zaman dilimsiz sunucu zamanı UTC sayılır', () => {
    // Naive ISO yerel saat sanılırsa UTC+3'te 3 saat kayar ve sayaç bozulur.
    expect(parseStamp('2026-06-01T10:00:00')).toBe(parseStamp('2026-06-01T10:00:00Z'))
  })
})

describe('görev tamamlama akışı (ilerleme kaydırıcısı yerine "Tamamlandı")', () => {
  it('kaydırıcı kaldırıldı, yerine net bir eylem var', () => {
    // Kullanıcı isteği: yüzde ince ayar gereksiz alan kaplıyordu ve
    // telefonda kullanışlı değildi. Görev ya açık ya bitti.
    expect(appSource, 'ilerleme kaydırıcısı geri geldi').not.toContain('progress-range')
    expect(appSource, 'otomatik kaydetme ipucu kaldı').not.toContain('otomatik kaydedilir')
    expect(appSource).not.toContain('>Paylaş<')
    expect(appSource, '"Tamamlandı" düğmesi yok').toContain('Tamamlandı')
  })

  it('"Tamamlandı" tek istekte 100 + done gönderiyor', () => {
    // Sunucudaki `progress` alanı korunur; 0-100 aralığında kısmi değer
    // UI'dan üretilmiyor ama geçmiş veri tutarlı kalıyor.
    expect(appSource).toContain("patchTask(t, { progress: 100, status: 'done' })")
    expect(appSource).toContain('task-done-btn')
  })

  it('sürükleme olayları temizlendi (gereksiz kod kalmasın)', () => {
    expect(appSource, 'onTouchEnd kalıntısı').not.toContain('onTouchEnd')
    expect(appSource, 'onMouseUp kalıntısı').not.toContain('onMouseUp')
  })
})