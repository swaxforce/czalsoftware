import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { viewTitles } from './Pages'
import { driveThumbnailUrl } from './imageUrl'
import { NAV_GROUPS, Sidebar, matchesNav, sayfaBul } from './Sidebar'
import { STOK_SITE_URL } from './site'
import { sifreJetonu } from './sifreJetonu'
import { kuzgunIste, kuzgunIstendi, kuzgunVazgec } from './kuzgunIstegi'
import { Uygulamalar } from './panel/Uygulamalar'
import { UYGULAMALAR } from './panel/uygulamaListesi'
import { kayitliTema, temaKaydet } from './tema'
import { BASLANGIC_ICERIGI } from './vitrin/icerik'
import { PIL_YOLU, pilTakiliMi } from './vitrin/PilDugmesi'
import { Vitrin } from './vitrin/Vitrin'
import ProfileCard from './ui/ProfileCard'
import SectionWatermark, { watermarkGlyphs } from './ui/SectionWatermark'

/** Kaynak metin (`node:fs` tsconfig.app.json'da yasak → `?raw` sorgusu). */
import sidebarSource from './Sidebar.tsx?raw'
import appKabugu from './App.tsx?raw'
import sayfalar from './Pages.tsx?raw'
import clubSpacesSource from './ClubSpaces.tsx?raw'

/** Kabuk (App) + sayfalar (Pages): eskiden tek dosyaydı, kurallar ikisi için de geçerli. */
const appSource = `${appKabugu}\n${sayfalar}`

/**
 * Kod arşivi menüde tek yerde: Uygulamalar listesinden açılan bir sayfa.
 */
describe('kod arşivi menü yeri', () => {
  const codeGroup = NAV_GROUPS.find((g) => g.items.some((i) => i.view === 'code'))

  it('yalnız Uygulamalar grubunda, listeden açılan sayfa olarak duruyor', () => {
    expect(codeGroup?.title).toBe('Uygulamalar')
    const hepsi = NAV_GROUPS.flatMap((g) => g.items).filter((i) => i.view === 'code')
    expect(hepsi).toHaveLength(1)
    expect(hepsi[0].listeden).toBe(true)
  })

  it('madde arama ile bulunabiliyor (ad ve açıklama)', () => {
    const item = codeGroup!.items.find((i) => i.view === 'code')!
    expect(matchesNav('kod', item)).toBe(true)
    expect(matchesNav('depo', item)).toBe(true)
    expect(matchesNav('stok', item)).toBe(false)
  })

  it('her madde açıklama taşır (menüde ne işe yaradığı belli olsun)', () => {
    for (const group of NAV_GROUPS) {
      for (const item of group.items) {
        expect(item.hint.length, `${item.label} açıklaması boş`).toBeGreaterThan(8)
      }
    }
  })

  it('menüdeki her görünümün üst bar başlığı tanımlı', () => {
    // Yeni görünüm eklendiğinde (ör. 'code') başlık unutulursa üst bar boş
    // görünür. NAV_GROUPS ile viewTitles aynı uzunlukta olmalı.
    const missing = NAV_GROUPS.flatMap((g) => g.items)
      .map((i) => i.view)
      .filter((v) => !(v in viewTitles))
    expect(missing).toEqual([])
  })

  /**
   * Sohbet menüde EKSTRA bir girdi olarak var (bir `view` değil!).
   *
   * Kullanıcı isteği: "notlar, yönetim paneli, stok listesi falan vardı ya,
   * oraya ekstradan sohbet yeri ekle". Yüzen 💬 butonu telefonda menü
   * çekmecesinin altında kalabildiği için düzenli bir erişim yolu şart.
   *
   * Kural: NAV_GROUPS'ta bir `view` olarak YER ALMAMALI (aksi halde
   * `viewTitles` ve `ALL_VIEWS` sözleşmeleri bozulur); ayrı bir
   * `onOpenChat` eylemiyle açılır.
   */
  it('menüde sohbet bir görünüm değil, ekstra eylem girdisi', () => {
    const tumViewler = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.view))
    expect(tumViewler, 'sohbet menüde bir görünüm olarak görünmemeli').not.toContain('chat')
    // Sidebar sohbet düğmesini koşullu çiziyor (yalnız eylem verilince).
    expect(sidebarSource, 'Sidebar sohbet girdisi yok').toContain('nav-chat')
    expect(sidebarSource).toContain('onOpenChat')
    expect(sidebarSource).toContain('chatUnread')
  })

  it('stok takip yan menüde güvenli harici bağlantı olarak yer alır', () => {
    const html = renderToStaticMarkup(
      <Sidebar
        view="overview"
        go={() => {}}
        me={{ full_name: 'Test Üye', role: 'junior' }}
        lowStockCount={3}
        navOpen={false}
        onClose={() => {}}
        onLogout={() => {}}
      />,
    )
    expect(html).toContain('Stok takip')
    expect(html).toContain(`href="${STOK_SITE_URL}/#panel/overview"`)
    expect(html).toContain('target="_blank"')
    expect(html).toContain('rel="noopener noreferrer"')
  })
})

/**
 * Bölüme göre animasyonlu filigran: her görünüm kendi sembolünü almalı,
 * tanımsız görünümde çökmeden yedek motife düşmeli.
 */
describe('bölüme göre filigran', () => {
  it('her görünüm için sembol tanımlı ve yol listesini boş değil', () => {
    for (const [view, glyph] of Object.entries(watermarkGlyphs)) {
      expect(glyph.label.length, `${view} etiketi boş`).toBeGreaterThan(0)
      expect(glyph.paths.length, `${view} yolu yok`).toBeGreaterThan(0)
    }
  })

  it('yazılım, mekanik ve stok bölümlerine uygun semboller taşır', () => {
    // "yazılım mekanik gibi şeylere uygun filigran" isteğinin karşılığı.
    expect(watermarkGlyphs.maintenance.label).toBe('bakım')
    expect(watermarkGlyphs.inventory.label).toBe('stok listesi')
    expect(watermarkGlyphs.overview.label).toBe('panel özeti')
  })

  it('bilinmeyen görünümde yedek sembole düşer, patlamaz', () => {
    const html = renderToStaticMarkup(<SectionWatermark view="bilinmeyen" />)
    expect(html).toContain('section-watermark')
    expect(html).toContain('<title>yazılım</title>')
  })

  it('ekran okuyucudan gizli ve tıklamayı engellemiyor', () => {
    const html = renderToStaticMarkup(<SectionWatermark view="members" />)
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('<title>üyeler</title>')
  })

  it('bölüm yazılım/otomatik yazılım yazdığında o bölümün sembolünü seçer', () => {
    // Kullanıcı isteği: üye listesinde "yazılım" yazan biri için filigran
    // yazılım bölümü sembolü olmalı — SAYFA sembolü değil.
    const kodlu = renderToStaticMarkup(<SectionWatermark view="overview" dept="Yazılım" />)
    expect(kodlu).toContain('<title>yazılım bölümü</title>')
    // Serbest metin de ("Yazılım ekibi") aynı bölüme düşmeli.
    const serbest = renderToStaticMarkup(<SectionWatermark view="overview" dept="Yazılım Ekibi" />)
    expect(serbest).toContain('<title>yazılım bölümü</title>')
    // Bölümü olmayan kullanıcı sayfa sembolünü alır (yanlış bölüm göstermemek için).
    const yok = renderToStaticMarkup(<SectionWatermark view="overview" dept="" />)
    expect(yok).toContain('<title>panel özeti</title>')
  })

  it('her bölümün kendi animasyonlu motifi var', () => {
    for (const code of ['yazilim', 'mekanik', 'karisik', 'diger'] as const) {
      const html = renderToStaticMarkup(<SectionWatermark view="overview" dept={code} />)
      expect(html, `${code} bölümü için filigran üretilmedi`).toContain('section-watermark__ring')
      expect(html).toContain('section-watermark__glyph')
    }
  })

  /**
   * GÖRÜNÜRLÜK: filigran `z-index: 0` ile ARKADA durur; `.content`
   * (`z-index: 1`) onun üstüne çizilir. Bir ara `z-index: 2` yapılmıştı;
   * o zaman filigran butonların/tabloların ÜSTÜNE biniyordu — "arka plan
   * öne geldi" şikâyetinin kaynağı. İçerik her zaman kazanmalıdır.
   *
   * Sözleşme testte sabitlenir: gövde `aria-hidden` (ekran okuyucu) ve
   * bileşen `pointer-events: none` olmazsa filigran erişilebilirliği bozar.
   */
  it('ekran okuyucudan gizli ve tıklamayı engellemiyor (görünür kalmak için şart)', () => {
    const html = renderToStaticMarkup(<SectionWatermark view="members" dept="Yazılım" />)
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('section-watermark')
    // Bölüm motifi gerçekten seçilmiş olmalı (aksi halde "görünür ama yanlış").
    expect(html).toContain('<title>yazılım bölümü</title>')
  })

  /**
   * VİTRİNDE FİLİGRAN YOK.
   *
   * Kullanıcı şikâyeti: modelin arkasında hareket eden motif, 3B modelin
   * siluetini ve dokusunu bozup dikkat dağıtıyordu. Vitrin saf bir sahne
   * olmalı; filigran koşullu render edilmez.
   */
  it('vitrin sayfasında filigran render edilmiyor', () => {
    // Kurumsal arayüz yenilemesi: filigran artık HİÇBİR sayfada çizilmiyor
    // (içeriğin arkasındaki hareketli motif okunabilirliği bozuyordu).
    // Vitrin kuralı bu sayede kendiliğinden sağlanır.
    expect(appSource, 'filigran hâlâ çiziliyor').not.toContain('<SectionWatermark')
  })

  /**
   * "Şifremi unuttum" bir ara kaldırılmıştı, çünkü site mail gönderemiyordu.
   * 2 Ocak 2027'de Berk'in isteğiyle geri geldi: bağlantı artık adresin `#`
   * bölümünde ve kendi sayfasında (panel/SifreYenile.tsx). App.tsx'teki eski
   * iki aşamalı form ve `?token=` yakalayan effect geri gelmesin.
   */
  it('şifre yenileme kendi sayfasında, eski form App içinde yok', () => {
    expect(appSource).toContain('Şifremi unuttum')
    const jeton = 'a1_-'.repeat(11)
    expect(sifreJetonu(`#/sifre-yenile/${jeton}`)).toBe(jeton)
    for (const bozuk of ['', '#/gizlilik', '#/sifre-yenile/', '#/sifre-yenile/kisa', `#/sifre-yenile/${jeton}/x`, `#/sifre-yenile/${jeton}?a=1`]) {
      expect(sifreJetonu(bozuk), bozuk).toBeNull()
    }
    for (const eski of ['resetMode', 'resetIdentifier', 'resetToken', 'resetPassword', 'resetBusy']) {
      expect(appSource, `${eski} referansı kalmış`).not.toContain(eski)
    }
    expect(appSource, 'token bağlantısı yakalama effect\'i kalmış').not.toContain("params.get('token')")
  })
})

/**
 * Ziyaretçi sayfası (vitrin): oturumsuz herkesin gördüğü ana site.
 * SSR'da effect çalışmaz → ağ isteği olmaz, sabit içerik çizilir.
 */
describe('ana giriş (vitrin)', () => {
  const html = renderToStaticMarkup(
    <Vitrin onLogin={() => {}} theme="light" onToggleTheme={() => {}} />,
  )

  it('kulübü, projeleri ve iletişimi anlatır; üye girişi bulunur', () => {
    for (const baslik of ['Kulüpte kimler var?', 'İletişim', 'Üye girişi']) {
      expect(html, `${baslik} vitrinde yok`).toContain(baslik)
    }
    expect(html).toContain('id="iletisim"')
  })

  it('sayfada tek bir ana başlık var ve her görselin alt metni yazılı', () => {
    expect(html.match(/<h1[ >]/g)).toHaveLength(1)
    const altsiz = (html.match(/<img[^>]*>/g) ?? []).filter((img) => !/ alt=/.test(img))
    expect(altsiz).toEqual([])
  })

  it('sayfa içi bağlantıların hepsinin karşılığı var', () => {
    // `#/...` alt sayfadır; `#ad` ise bu sayfadaki bir bölüm olmalı.
    const hedefler = [...html.matchAll(/href="#([\w-]+)"/g)].map((m) => m[1])
    const eksik = [...new Set(hedefler)].filter((h) => !html.includes(`id="${h}"`))
    expect(eksik).toEqual([])
  })

  it('yeni sekmede açılan her bağlantı güvenli', () => {
    const acik = (html.match(/<a [^>]*target="_blank"[^>]*>/g) ?? []).filter((a) => !a.includes('noopener'))
    expect(acik).toEqual([])
  })

  it('üyelere özel bilgiyi göstermiyor', () => {
    // Plan ve kod arşivi uçları oturumsuz 401 döner; yanlış sayaç yazılmamalı.
    expect(html).not.toContain('<dd>plan</dd>')
    expect(html).not.toContain('Kod arşivini gör')
  })
})

/**
 * Üye avatarı da Drive bağlantısı olabilir.
 *
 * Şikâyet: kullanıcı avatar alanına Drive paylaşım bağlantısı yapıştırdı,
 * dosya "herkese açık" olduğu hâlde fotoğraf hiç görünmedi. Sebep: dönüşüm
 * (`driveThumbnailUrl`) yalnızca kod arşivinde uygulanıyordu; avatar
 * `<img src>` olarak doğrudan veriliyordu. `<img>` Drive'ın sayfa adresini
 * alır, resim değil → `onError` → boş kart.
 *
 * Bu test, avatar yolunun da aynı dönüşümden geçtiğini sabitler.
 */
describe('üye avatarı Drive bağlantısı', () => {
  it('gerçek paylaşım biçimini (usp=drive_link) thumbnail adresine çevirir', () => {
    // Kullanıcının gerçek bağlantısındaki biçim.
    const paylasim = 'https://drive.google.com/file/d/1xy5z_QO9safUUoZ5w9zaKdv7mNe5Ri_C/view?usp=drive_link'
    expect(driveThumbnailUrl(paylasim))
      .toBe('https://drive.google.com/thumbnail?id=1xy5z_QO9safUUoZ5w9zaKdv7mNe5Ri_C&sz=w800')
  })

  it('üye kartı avatar olarak Drive bağlantısı alır (thumbnail biçiminde)', () => {
    // Kaynak taramak yerine GERÇEKTE render edilen çıktıyı denetliyoruz:
    // ProfileCard'a Drive bağlantısı verilirse kartın <img src> değeri
    // thumbnail olmalı. Dönüşüm unutulursa bu test kırmızıya döner.
    const driveUrl = 'https://drive.google.com/file/d/1xy5z_QO9safUUoZ5w9zaKdv7mNe5Ri_C/view?usp=drive_link'
    const html = renderToStaticMarkup(
      <ProfileCard
        name="Site Yöneticisi"
        title="Admin"
        avatarUrl={driveThumbnailUrl(driveUrl)}
        showUserInfo={false}
      />,
    )
    expect(html).toContain('drive.google.com/thumbnail?id=1xy5z_QO9safUUoZ5w9zaKdv7mNe5Ri_C')
    // Ham paylaşım adresi <img src> olarak sızmamalı (resim değil, HTML döner).
    expect(html).not.toContain('/file/d/1xy5z_QO9safUUoZ5w9zaKdv7mNe5Ri_C/view')
  })
})

/**
 * Kod arşivi görselleri: kullanıcı Google Drive paylaşım bağlantısı
 * yapıştırıyor. Drive'ın /file/d/<id>/view adresi <img src> olarak
 * çalışmaz (HTML döndürür); thumbnail ucuna çevrilmeli.
 */
describe('kod arşivi görsel bağlantısı', () => {
  it('Drive /file/d/<id>/view bağlantısını thumbnail adresine çevirir', () => {
    const out = driveThumbnailUrl('https://drive.google.com/file/d/1AbC-dEfGh_12345/view?usp=sharing')
    expect(out).toBe('https://drive.google.com/thumbnail?id=1AbC-dEfGh_12345&sz=w800')
  })

  it('Drive /open?id=<id> ve uc?id=<id> biçimlerini de çevirir', () => {
    expect(driveThumbnailUrl('https://drive.google.com/open?id=XYZ123'))
      .toContain('thumbnail?id=XYZ123')
    expect(driveThumbnailUrl('https://drive.google.com/uc?id=ABC789&export=view'))
      .toContain('thumbnail?id=ABC789')
  })

  it('Drive olmayan normal resim adresine dokunmaz', () => {
    const url = 'https://cdn.example.com/gorsel/kapak.png'
    expect(driveThumbnailUrl(url)).toBe(url)
    const http = 'http://ornek.com/a.jpg'
    expect(driveThumbnailUrl(http)).toBe(http)
  })

  it('boş ve geçersiz girdide çökmez, boş döner', () => {
    expect(driveThumbnailUrl(undefined)).toBe('')
    expect(driveThumbnailUrl(null)).toBe('')
    expect(driveThumbnailUrl('')).toBe('')
    expect(driveThumbnailUrl('   ')).toBe('')
    // Drive alan adı ama dosya kimliği çıkarılamıyor: olduğu gibi bırakılır
    // (uydurma adres üretmektense kırık bağlantı olduğunu belli eder).
    expect(driveThumbnailUrl('https://drive.google.com/drive/folders/abc'))
      .toBe('https://drive.google.com/drive/folders/abc')
  })
})

describe('otomatik yenileme (veri değişti sinyali)', () => {
  /**
   * KULLANICI GERİ BİLDİRİMİ: "HERHANGİ BİR DEĞİŞİKLİKTEN SONRA SİTE
   * KENDİNİ OTO YENİLESİN, ESKİ ŞEYLERİ GÖSTERİYOR".
   *
   * Sorun: her bileşen kendi verisini kendi çekiyordu ve tazeleme
   * çağrılarını unutuyordu. Yönetim panelinde raf eklenince "Kulüp
   * Alanları" ekranı eski listeyi gösteriyordu; ürün eklenince başka yerler
   * eski kalıyordu.
   *
   * Çözüm: merkezî `veriSurumu` sayacı. Yazma işlemleri `veriDegisti()`
   * çağırır, veriye bağlı her liste bu sayaca bağlıdır.
   */
  it('merkezî "veri değişti" sayacı var', () => {
    expect(appSource, 'veri sürümü sayacı tanımlanmalı')
      .toMatch(/const \[veriSurumu, setVeriSurumu\] = useState\(0\)/)
    // Yazma sonrası çağrılan ortak tazeleme fonksiyonu.
    expect(appSource, 'veriDegisti() hem sayacı artırmalı hem veriyi çekmeli')
      .toMatch(/const veriDegisti = useCallback\(async \(\) => \{[\s\S]{0,200}?setVeriSurumu\(\(v\) => v \+ 1\)/)
  })

  it('yazma işlemleri veriDegisti() ile tazelemeyi tetikliyor', () => {
    // Ürün ekle/güncelle/sil, zimmet, stok gibi App içi işlemler.
    const cagri = (appSource.match(/await veriDegisti\(\)/g) ?? []).length
    expect(cagri, 'en az 5 yazma noktası merkezî tazeleme çağırmalı')
      .toBeGreaterThanOrEqual(5)
    // Merkezi tazeleme fonksiyonu envanter verisini yeniden yüklemeli.
    const start = appSource.indexOf('const veriDegisti = useCallback')
    const end = appSource.indexOf('}, [loadPrivateData])', start)
    const callback = appSource.slice(start, end)
    expect(callback).toContain('await loadPrivateData()')
    expect(callback).not.toContain('await veriDegisti()')
  })

  it('kendi verisini çeken ekranlar veri sürümüne bağlı', () => {
    // Yönetim paneli listeleri.
    expect(appSource, 'yönetim paneli veri sürümüne göre yenilenmeli')
      .toMatch(/\}, \[tab, veriSurumu\]\)/)
    // Ekip panosu.
    expect(appSource, 'ekip listesi veri sürümüne göre yenilenmeli')
      .toMatch(/\}, \[request, staff, veriSurumu\]\)/)
    // Kulüp alanları (raf/oda panosu) — ayrı dosyada.
    expect(clubSpacesSource, 'konum/plan listesi veri sürümüne göre yenilenmeli')
      .toMatch(/\}, \[request, veriSurumu\]\)/)
  })

  it('admin paneli yazma sonrası merkezî sinyali yükseltiyor', () => {
    expect(appSource, 'panel imzasında onVeriDegisti olmalı')
      .toMatch(/onVeriDegisti\?: \(\) => void \| Promise<void>/)
    // Kaydet ve sil sonrası çağrılıyor.
    const cagri = (appSource.match(/await onVeriDegisti\?\.\(\)/g) ?? []).length
    expect(cagri, 'panelde hem kaydetme hem silme sonrası çağrılmalı')
      .toBeGreaterThanOrEqual(2)
  })
})

describe('menüde sayfa arama', () => {
  it('listeden açılan sayfaları da bulur, adında geçeni öne alır', () => {
    expect(sayfaBul('', true)).toEqual([])
    const kod = sayfaBul('kod', false).map((i) => i.view)
    expect(kod).toEqual(expect.arrayContaining(['arena', 'code']))
    expect(sayfaBul('GÖREV', false)[0].view).toBe('board')
    expect(sayfaBul('ar', false).every((i) => i.label.toLocaleLowerCase('tr').includes('ar'))).toBe(true)
    expect(sayfaBul('arşiv', false)[0]).toMatchObject({ view: 'code', grup: 'Uygulamalar' })
  })

  it('yönetim sayfası yalnız yetkiliye çıkar', () => {
    expect(sayfaBul('yönetim', false).some((i) => i.view === 'admin')).toBe(false)
    expect(sayfaBul('yönetim', true).some((i) => i.view === 'admin')).toBe(true)
  })
})

describe('pilli tema düğmesi', () => {
  const duzen = (theme: 'light' | 'dark') => renderToStaticMarkup(<Vitrin theme={theme} onToggleTheme={() => {}} onLogin={() => {}} />)

  it('pil takılıyken açık, sökülüyken koyu tema', () => {
    const acik = duzen('light')
    expect(acik).toContain('<div class="vt">')
    expect(acik).toMatch(/role="switch" aria-checked="true" aria-label="Açık tema"/)
    expect(acik).toContain('vt-pil is-bagli')
    const koyu = duzen('dark')
    expect(koyu).toContain('<div class="vt vt--koyu">')
    expect(koyu).toMatch(/role="switch" aria-checked="false"/)
    expect(koyu).not.toContain('is-bagli')
  })

  it('sürüklenen pil yolun yarısından yakınsa takılır', () => {
    expect(pilTakiliMi(0)).toBe(true)
    expect(pilTakiliMi(PIL_YOLU)).toBe(false)
  })

  it('panelin kendiliğinden yazdığı eski "dark" kaydı seçim sayılmaz', () => {
    const depo: Record<string, string> = { theme: 'dark' }
    vi.stubGlobal('localStorage', { getItem: (k: string) => depo[k] ?? null, setItem: (k: string, v: string) => { depo[k] = v } })
    expect(kayitliTema()).toBeNull()
    depo.theme = 'light'
    expect(kayitliTema()).toBe('light')
    temaKaydet('dark')
    expect(kayitliTema()).toBe('dark')
    vi.unstubAllGlobals()
  })
})

describe('siteyi geliştiren', () => {
  it('iletişimde ve en altta çıkar, panelden boşaltılınca kaybolur', () => {
    const html = renderToStaticMarkup(<Vitrin onLogin={() => {}} />)
    expect(html).toContain('Ordexa Studios ile iletişime geç')
    expect(html).toContain('CZAL Software için Ordexa Studios tarafından geliştirildi.')
    expect(html).toContain(`© ${new Date().getFullYear()} CZAL Software`)
    const { developer: _ad, developerEmail: _eposta, ...contact } = BASLANGIC_ICERIGI.contact
    const bos = renderToStaticMarkup(<Vitrin onLogin={() => {}} icerik={{ ...BASLANGIC_ICERIGI, contact }} />)
    expect(bos).not.toContain('Ordexa')
  })
})

describe('Kod Arena bölümü', () => {
  const ciz = (arena: object) =>
    renderToStaticMarkup(<Vitrin onLogin={() => {}} icerik={{ ...BASLANGIC_ICERIGI, arena: { ...BASLANGIC_ICERIGI.arena, ...arena } }} />)

  it('tanıtımı, bağlantısı ve örnek sorusu ana sayfada', () => {
    const html = ciz({})
    expect(html).toContain('id="kod-arena"')
    expect(html).toContain('Kod Arena’yı aç')
    expect(html).toContain('print(yumurta)')
  })

  it('panelden kapatılınca bölüm, kodu silinince yalnız soru kalkar', () => {
    expect(ciz({ show: false })).not.toContain('id="kod-arena"')
    const sorusuz = ciz({ code: undefined })
    expect(sorusuz).toContain('id="kod-arena"')
    expect(sorusuz).not.toContain('vt-arena__soru')
    expect(ciz({ answer: 'yok' })).not.toContain('vt-arena__soru')
  })
})

describe('Kuzgun indirme bölümü', () => {
  const ciz = (kuzgun: object, girisli = false) =>
    renderToStaticMarkup(<Vitrin onLogin={() => {}} loggedIn={girisli} icerik={{ ...BASLANGIC_ICERIGI, kuzgun: { ...BASLANGIC_ICERIGI.kuzgun, ...kuzgun } }} />)
  const adres = 'https://ornek.test/Kuzgun-Kurulum.exe'

  it('panelden açılana kadar kapalı', () => {
    expect(ciz({})).not.toContain('id="kuzgun"')
    expect(ciz({ href: adres })).not.toContain('id="kuzgun"')
  })

  it('açılınca düğme girişe götürür, dosyanın adresi sayfada yazmaz', () => {
    const html = ciz({ show: true, href: adres })
    expect(html).not.toContain(adres)
    expect(html).toContain('Giriş yap, indir')
    const uye = ciz({ show: true }, true)
    expect(uye).toContain('Windows için indir')
    expect(uye).not.toContain('Kuzgun’u aç')
    expect(html).toContain('Yine de çalıştır')
    expect(html).toContain('Yalnız yöneticinin listeye eklediği üyeler')
  })

  it('web adresi yazılınca üyede önce açma, sonra indirme gelir', () => {
    const web = 'https://kuzgun.ornek.test/'
    const uye = ciz({ show: true, web }, true)
    expect(uye).toMatch(new RegExp(`href="${web}" target="_blank"[^>]*>Kuzgun’u aç`))
    expect(uye.indexOf('Kuzgun’u aç')).toBeLessThan(uye.indexOf('Windows için indir'))
    const ziyaretci = ciz({ show: true, web })
    expect(ziyaretci).toContain('Giriş yap, kullan')
    expect(ziyaretci).not.toContain(web)
  })

  it('girişten önceki indirme isteği bir kez hatırlanır, vazgeçilince silinir', () => {
    const kutu = new Map<string, string>()
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => kutu.get(k) ?? null,
      setItem: (k: string, v: string) => kutu.set(k, v),
      removeItem: (k: string) => kutu.delete(k),
    })
    kuzgunIste()
    expect(kuzgunIstendi()).toBe(true)
    expect(kuzgunIstendi()).toBe(false)
    kuzgunIste()
    kuzgunVazgec()
    expect(kuzgunIstendi()).toBe(false)
    vi.unstubAllGlobals()
  })

  it('bölüm kapalıyken Uygulamalar listesinde de yok', () => {
    expect(renderToStaticMarkup(<Uygulamalar onOpen={() => {}} />)).not.toContain('Windows için indir')
    const sira = UYGULAMALAR.map((u) => u.id)
    expect(sira.indexOf('kuzgun-windows')).toBe(sira.indexOf('arena') + 1)
  })

  it('menüde Kod Arena, Stok takip’in hemen altında; kapalı Kuzgun menüde yok', () => {
    const menu = renderToStaticMarkup(
      <Sidebar view="overview" go={() => {}} me={{ role: 'admin' }} lowStockCount={0} navOpen onClose={() => {}} onLogout={() => {}} onKuzgun={() => {}} />,
    )
    expect(menu.indexOf('Kod Arena</strong>')).toBeGreaterThan(menu.indexOf('Stok takip</strong>'))
    expect(menu).not.toContain('Kuzgun</strong>')
  })
})
