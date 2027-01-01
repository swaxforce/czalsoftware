/**
 * YÖNETİM PANELİ CRUD KAPSAMI — regresyon testi.
 *
 * Kullanıcı istekleri:
 *  - "DENETİM KAYDI elle tek tek veya toplu silinebilsin"
 *  - "YÖNETİMDEN ... raf tı her şey silinebilsin çünkü belki silmem gerekebilir,
 *    değiştirmem gerekebilir"
 *
 * Bu davranışları bir kez yazıp bırakmak yetmez: panel sekmesi silinirse ya da
 * bir "Sil" düğmesi unutulursa kimse fark etmez. Testler kaynak metni okuyup
 * sözleşmeyi sabitler (projede `node:fs` yasağı var → Vite'ın `?raw` sorgusu).
 */
import { describe, expect, it } from 'vitest'
import appKabugu from './App.tsx?raw'
import sayfalar from './Pages.tsx?raw'

/** Kabuk (App) + sayfalar (Pages): eskiden tek dosyaydı, kurallar ikisi için de geçerli. */
const appSource = `${appKabugu}\n${sayfalar}`

describe('yönetim paneli: denetim kaydı silme', () => {
  it('satır bazlı ve toplu silme uçları çağrılıyor', () => {
    expect(appSource).toContain('/api/v1/audit-logs/${id}')
    expect(appSource).toContain("request('/api/v1/audit-logs', { method: 'DELETE' })")
  })

  it("silme düğmeleri yalnız admin'e açık (senior görebilir ama silemez)", () => {
    expect(appSource).toContain("canManage={me?.role === 'admin'}")
    // Hem toplu (toolbar) hem satır (tablo) düğmesi bu bayrağa bağlı olmalı.
    expect(appSource).toMatch(/canManage && rows\.length/)
    expect(appSource).toMatch(/canManage && \(/)
  })

  it('silme yazılı onay ister (SİL yazılmadan buton açılmaz)', () => {
    expect(appSource).toMatch(/requireText: 'SİL'/)
  })
})

describe('yönetim paneli: her şey silinebilir / düzenlenebilir', () => {
  it('panelde raf, ekip ve görev sekmeleri tanımlı', () => {
    expect(appSource).toContain("| 'locations' | 'teams' | 'tasks'")
    // Ekip ve görevler ana sitede; raflar ve kategoriler stok sitesinde yönetilir.
    expect(appSource).toMatch(/title: 'Kulüp', tabs: \['teams', 'tasks', 'plans'\]/)
    expect(appSource).toMatch(/title: 'Stok düzeni', tabs: \['categories', 'locations'\]/)
  })

  it('her yeni sekme kendi kayıt yolunu kullanıyor', () => {
    expect(appSource).toContain("locations: { list: '/api/v1/locations'")
    expect(appSource).toContain("teams: { list: '/api/v1/teams'")
    expect(appSource).toContain("tasks: { list: '/api/v1/teams/tasks/all'")
  })

  it('görev yolu satırın ekip kimliğinden kuruluyor (yoksa 404)', () => {
    // Görevler /teams/{team_id}/tasks altında; satırsız yol kurulamaz.
    expect(appSource).toContain('const writePathForRow')
    expect(appSource).toMatch(/writePathForRow\(tab, row\)/)
    // `request` adresin başına API'yi kendisi ekler; tam adres verilirse
    // "https://api…https://api…" olur ve görev hiç kaydedilmez/silinmez.
    expect(appSource).not.toMatch(/\$\{API_BASE\}\/teams/)
  })

  it('ekip ve görev PATCH ile güncellenir, durum adları sunucuyla aynı', () => {
    expect(appSource).toContain("tab === 'tasks' || tab === 'teams' ? 'PATCH' : 'PUT'")
    expect(appSource).toContain("open: 'Başlanmadı', in_progress: 'Sürüyor', done: 'Tamamlandı'")
    expect(appSource).not.toContain("todo: 'Başlanmadı'")
  })

  it('yeni sekmelerin düzenlenebilir alanları tanımlı', () => {
    expect(appSource).toContain("tab === 'locations' ? ['name', 'kind', 'slots']")
    expect(appSource).toContain("tab === 'teams' ? ['name', 'description']")
    expect(appSource).toContain("tab === 'tasks' ? ['title', 'description', 'status', 'due_date']")
  })

  it('raf ve ekip satırı düzenlenebilir düğmesi taşıyor (owner kilidi hariç)', () => {
    expect(appSource).toMatch(/void remove\(row\.id, row\)/)
  })
})

describe('yönetim paneli: bölüm admin tarafından yazılabilir', () => {
  it('bölüm hem seçmeli hem serbest (eldeki değer "kayıtlı" olarak listede)', () => {
    expect(appSource).toContain('departmentSelectOptions(form.team_role)')
  })
})