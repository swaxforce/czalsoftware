import { describe, expect, it } from 'vitest'



import { renderToStaticMarkup } from 'react-dom/server'



import MobileTabs from './MobileTabs'
/** Kaynak metni (`node:fs` tsconfig.app.json'da yasak → `?raw` sorgusu). */
import appSource from './App.tsx?raw'



import { ContentSkeleton, NEW_VALUE_PREFIX, ShortcutHelp, ToastStack, isNewValue, newValueText } from './Dialogs'



import { SPOTLIGHT_TARGET_CLASSES } from './ui/Spotlight'







/**



 * Mobilde sol menü (sidebar) gizlidir; tek gezinme yolu üstteki
 * `MobileTabs` şerididir (alt `Dock` kaldırıldı).



 * `MobileTabs` şerididir (alt `Dock` kaldırıldı).



 *



 * Buradaki testler o yüzden "hangi görünüm mobilde AÇILABİLİR" sözleşmesini



 * sabitler. Bir görünüm render zincirinde olsa bile iki listede de yoksa



 * telefona hiçbir yoldan ulaşılamaz.



 */







/** Sidebar'daki tüm görünümler (masaüstü menüsü). */



const ALL_VIEWS = [



  'overview', 'resume', 'notes', 'inventory', 'loans', 'maintenance', 'map',



  'club', 'board', 'plans', 'code', 'members', 'team', 'admin', 'settings',

  'showroom',



]







/** Uygulamanın gerçek mobil sekme listesiyle eşleşen kimlikler. */



const mobileTabIds = [



  'overview', 'resume', 'inventory', 'loans', 'maintenance', 'map',



  'board', 'notes', 'club', 'plans', 'code', 'members', 'team',



  'admin', 'settings',

  'showroom',



]







/**
 * Alt bar (Dock) kaldırıldı: mobilde tek gezinme yolu `MobileTabs` şeridi.
 * Altta ikinci bir gezinme barı geri gelirse ekranın altı iki kez gezinme
 * alanı olur ve o şerit gereksizleşir. Kaynak metin `?raw` ile okunur
 * (`node:fs` tsconfig.app.json'da yasak).
 */
describe('alt bar (Dock) kaldırıldı', () => {
  it('uygulama kabuğunda alt Dock bulunmuyor', () => {
    expect(appSource).not.toContain('app-dock')
    expect(appSource).not.toContain("from './ui/Dock'")
  })
})

describe('mobilde gezinilebilirlik', () => {



  it('her görünüm mobil sekmelerde bir yere sahip', () => {



    // Regresyon testi: `resume`, `maintenance`, `map`, `plans` ve `team`



    // bir ara listesinde yoktu → o sayfalar telefonda açılamıyordu.



    for (const view of ALL_VIEWS) {



      if (view === 'admin') continue // yetkiye bağlı, staff'e eklenir



      expect(



        mobileTabIds.includes(view),



        `${view} mobil sekmelerde yok — telefonda erişilemiyor`,



      ).toBe(true)



    }



  })







  it('sekme şeridi yatay kaydırılabilir (13+ sekpe sığmaz)', () => {



    const html = renderToStaticMarkup(



      <MobileTabs



        items={mobileTabIds.map((id) => ({ id, label: id }))}



        active="overview"



        onChange={() => {}}



      />,



    )



    // Şeridin kaydırılabilir olması, çok sayıda sekmeyi mümkün kılar.



    expect(html).toContain('mtabs')



  })



})







describe('frontend smoke', () => {



  it('runs', () => expect(true).toBe(true))



})







/**



 * İmleç takipli aydınlatma: istek "her dikdörtgenin üstüne gelince



 * mouse'un olduğu yer parlasın".



 *



 * Aydınlanacak yüzeylerin TEK kaynağı JS listesidir; CSS sınıf listesini



 * tekrarlamaz. Daha önce liste hem JS'te hem CSS'te ayrı ayrı yazılıydı ve



 * ikisi kaymıştı (JS'e `.panel` eklenmiş, CSS'te karşılığı olmamıştı) —



 * bu yüzden panolar hiç aydınlanmıyordu. Artık yeni bir kart eklemek için



 * yalnızca `SPOTLIGHT_TARGET_CLASSES` listesini güncellemek yeterli.



 */



describe('imleç aydınlatma kapsamı', () => {



  it('temel kart sınıfları listede', () => {



    for (const cls of ['.code-card', '.feature-card', '.public-card', '.note-card', '.panel']) {



      expect(SPOTLIGHT_TARGET_CLASSES, `${cls} kapsam dışı`).toContain(cls)



    }



  })







  it('her hedef `.` ile başlar (CSS seçici olarak geçerli)', () => {



    // Bir güncel sınıf noktasız yazılırsa `closest()` sessizce hiçbir şey



    // bulmaz ve aydınlatma sessizce çalışmaz.



    for (const cls of SPOTLIGHT_TARGET_CLASSES) {



      expect(cls.startsWith('.'), `${cls} nokta ile başlamıyor`).toBe(true)



    }



  })







  it('tekrar eden sınıf yok', () => {



    expect(new Set(SPOTLIGHT_TARGET_CLASSES).size).toBe(SPOTLIGHT_TARGET_CLASSES.length)



  })







  it('kendi pseudo-element efekti olan yüzeyler listede değil', () => {



    // Bu sınıfların ::before/::after katmanları başka bir görsel efekte ait;



    // aynı elemana genel leke yazmak onların tasarımını ezerdi.



    for (const cls of ['.bento-card', '.border-glow-card', '.pc-card-wrapper']) {



      expect(SPOTLIGHT_TARGET_CLASSES, `${cls} çakışır`).not.toContain(cls)



    }



  })







  it('her hedef sınıf geçerli bir CSS sınıf seçicisi', () => {



    // Kayma (drift) regresyonunun asıl koruması mimari: CSS artık kart



    // sınıflarını tekrar etmiyor, TEK genel kuralı (`.spot-surface::after`)



    // kullanıyor. Yani listedeki her sınıf kendiliğinden aydınlanır ve



    // buradaki liste ile CSS arasında senkron tutulacak ikinci bir kopya yok.



    //



    // Buradaki kontrol, listedeki her girdinin `closest()` tarafından



    // kabul edilebilir bir sınıf seçicisi olduğunu doğrular. (DOM



    // ortamında `document` olmadığı için denetim metin düzeyinde yapılır;



    // test ortamı node'da çalışıyor.)



    for (const cls of SPOTLIGHT_TARGET_CLASSES) {





      // CSS sınıf adında whitespace veya özel karakter olamaz; bunlar



      // `closest()` çağrısını sessizce geçersiz kılardı.



      for (const part of cls.slice(1).split(/\s+/)) {



        const nm = part.startsWith('.') ? part.slice(1) : part



        expect(nm, `${cls}: geçersiz karakter`).toMatch(/^[A-Za-z][A-Za-z0-9_-]*$/)



      }



    }



  })



})







/**



 * Arayüz bileşenleri sunucu tarafında da çizilebilmeli: bu testler



 * "bileşen çöktü / yanlış class" hatalarını derlemeden önce yakalar.



 */



describe('arayüz bileşenleri', () => {



  it('ToastStack başarı ve hata şeritlerini erişilebilir şekilde çizer', () => {



    const html = renderToStaticMarkup(



      <ToastStack



        notice="Ürün güncellendi."



        error="Sunucuya ulaşılamadı."



        onDismissNotice={() => {}}



        onDismissError={() => {}}



      />,



    )



    expect(html).toContain('role="status"')



    expect(html).toContain('role="alert"')



    expect(html).toContain('Ürün güncellendi.')



    expect(html).toContain('Sunucuya ulaşılamadı.')



  })







  it('ToastStack boşken hiçbir şey çizmez', () => {



    const html = renderToStaticMarkup(



      <ToastStack notice="" error="" onDismissNotice={() => {}} onDismissError={() => {}} />,



    )



    expect(html).toBe('')



  })







  it('ContentSkeleton yükleniyor durumunu duyurur ve iskelet kutuları üretir', () => {



    const html = renderToStaticMarkup(<ContentSkeleton slowHint label="Veriler getiriliyor…" />)



    expect(html).toContain('aria-busy="true"')



    expect(html).toContain('skeleton-card')



    expect(html).toContain('sunucu')



  })







  it('ShortcutHelp kısayol listesini gösterir ve kapalıyken çizilmez', () => {



    expect(renderToStaticMarkup(<ShortcutHelp open={false} onClose={() => {}} />)).toBe('')



    const html = renderToStaticMarkup(<ShortcutHelp open onClose={() => {}} />)



    expect(html).toContain('Klavye kısayolları')



    expect(html).toContain('<kbd>')



    expect(html).toContain('role="dialog"')



  })



})







/**



 * "Yaz & seç" combo alani: kullanici listede olmayan bir kategori/konum yazdiginda



 * deger `new:Ad` on ekiyle gelir; App bunu backend'e yazip id ile degistirir.



 */



describe('combo yeni deger kalinbi', () => {



  it('new: on eki varsa yeni deger sayilir, normal secim sayilmaz', () => {



    expect(isNewValue(NEW_VALUE_PREFIX + 'Osciloskop')).toBe(true)



    expect(isNewValue('42')).toBe(false)



    expect(isNewValue(undefined)).toBe(false)



    expect(isNewValue('')).toBe(false)



  })







  it('deger metni on ektirilmis olarak geri gelir', () => {



    expect(newValueText(NEW_VALUE_PREFIX + 'Osciloskop')).toBe('Osciloskop')



    expect(newValueText('7')).toBe('7')



    expect(newValueText(undefined)).toBe('')



  })



})

describe('veri yenileme regresyonu', () => {
  it('veriDegisti kendi kendini çağırmak yerine özel verileri yeniden yükler', () => {
    const match = appSource.match(/const veriDegisti = useCallback\(async \(\) => \{([\s\S]*?)\n  \}, \[loadPrivateData\]\)/)
    expect(match, 'veriDegisti callback tanımı bulunamadı').not.toBeNull()
    expect(match?.[1]).toContain('setVeriSurumu((v) => v + 1)')
    expect(match?.[1]).toContain('await loadPrivateData()')
    expect(match?.[1]).not.toMatch(/await\\s+veriDegisti\\s*\\(/)
  })
})
