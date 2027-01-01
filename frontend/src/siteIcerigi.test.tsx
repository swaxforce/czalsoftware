import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Vitrin } from './vitrin/Vitrin'
import { BASLANGIC_ICERIGI } from './vitrin/icerik'
import { gorselAdresi, icerikBirlestir } from './vitrin/siteIcerigi'
import { SITE_BOLUMLERI, hataBul, kimlikUret, temizle } from './panel/siteBolumleri'
import sunucuOrnegi from '../../backend/tests/veri/site_icerigi.json?raw'

const bolum = (ad: string) => SITE_BOLUMLERI.find((b) => b.ad === ad)!
const ciz = (kayitlar: any) => renderToStaticMarkup(<Vitrin onLogin={() => {}} icerik={icerikBirlestir(kayitlar)} />)

describe('site içeriği düzenleyicisi', () => {
  it('sitedeki her bölüm panelden düzenlenebilir', () => {
    expect(SITE_BOLUMLERI.map((b) => b.ad).sort()).toEqual(Object.keys(BASLANGIC_ICERIGI).sort())
  })

  it('dokunulmadan kaydedilen bölüm hiçbir bilgiyi kaybetmez', () => {
    for (const b of SITE_BOLUMLERI) {
      const temiz = temizle(b, BASLANGIC_ICERIGI[b.ad])
      expect(temiz, b.ad).toEqual(BASLANGIC_ICERIGI[b.ad])
      expect(hataBul(b, temiz), b.ad).toBeNull()
    }
  })

  /**
   * Sunucu şeması ile başlangıç içeriği iki ayrı dilde duruyor. Bu dosya ikisini
   * bağlar: burada içerikle aynı olduğu, backend testinde şemadan geçtiği denetlenir.
   * İçerik değişince: `npx vitest run src/siteIcerigi.test.tsx` farkı gösterir.
   */
  it('sunucunun denetlediği örnek, sitedeki içerikle aynı', () => {
    expect(JSON.parse(sunucuOrnegi)).toEqual(BASLANGIC_ICERIGI)
  })

  it('boş alanlar gönderilmez, yeni kayda sayfa adresi üretilir', () => {
    const [p] = temizle(bolum('projects'), [{
      name: ' Çizgi İzleyen Robot ', tagline: 't', visitorDetail: 'd', kind: 'robotik', status: 'aktif',
      stack: [], how: [' '], link: { label: '', href: '' }, image: undefined, now: '', public: true,
    }])
    expect(p).toEqual({
      id: 'cizgi-izleyen-robot', name: 'Çizgi İzleyen Robot', tagline: 't', visitorDetail: 'd',
      kind: 'robotik', status: 'aktif', public: true,
    })
    expect(temizle(bolum('sponsors'), [{ name: 'A', href: 'ornek.com/a', text: ' ' }])).toEqual([{ name: 'A', href: 'https://ornek.com/a' }])
    expect(kimlikUret('Kuzgun', ['kuzgun', 'kuzgun-2'])).toBe('kuzgun-3')
  })

  it('hatalı kaydı adıyla söyler', () => {
    const s = bolum('sponsors')
    expect(hataBul(s, [{ name: 'A', href: 'javascript:alert(1)' }])).toMatchObject({ sira: 0 })
    expect(hataBul(s, [{ name: 'A' }, {}])?.mesaj).toBe('2. sponsor: “Ad” boş bırakılamaz.')
    expect(hataBul(s, [{ name: 'A' }, { name: 'A' }])?.mesaj).toBe('“A” listede iki kez var.')
    expect(hataBul(s, [{ name: 'A', href: 'https://ornek.com/a?b=1' }])).toBeNull()
  })
})

describe('panelden gelen içerik sitede', () => {
  it('kayıt yoksa başlangıç içeriği görünür', () => {
    const html = ciz({})
    expect(html).toContain('Sponsorumuz')
    expect(html).toContain(BASLANGIC_ICERIGI.sponsors[0].name)
  })

  it('sponsorlar değişir; hiç sponsor yoksa bölüm ve alt bağlantı kalkar', () => {
    const html = ciz({ sponsors: { version: 1, data: [
      { name: 'Birinci', href: 'https://bir.example/' },
      { name: 'İkinci', logo: '/api/v1/site-content/images/7' },
    ] } })
    expect(html).toContain('Sponsorlarımız')
    expect(html).toContain('href="https://bir.example/"')
    expect(html).toContain(`src="${gorselAdresi('/api/v1/site-content/images/7')}"`)
    expect(html).not.toContain(BASLANGIC_ICERIGI.sponsors[0].name)
    expect(ciz({ sponsors: { version: 2, data: [] } })).not.toMatch(/sponsor/i)
  })

  it('her liste boşaltılsa da sayfa çizilir', () => {
    const bos = Object.fromEntries(
      SITE_BOLUMLERI.filter((b) => !b.tekil).map((b) => [b.ad, { version: 1, data: [] }]),
    )
    const html = ciz(bos)
    expect(html).toContain('İletişim')
    expect(html).not.toContain('undefined')
    const hedefler = [...html.matchAll(/href="#([\w-]+)"/g)].map((m) => m[1])
    expect(hedefler.filter((h) => !html.includes(`id="${h}"`))).toEqual([])
  })

  it('aydınlatma metninin bağlantısı yalnız metin yayındaysa çıkar', () => {
    const metin = { published: false, sections: [{ title: 'Hangi bilgiler?', text: ['deneme'] }] }
    expect(ciz({ privacy: { version: 1, data: metin } })).not.toContain('#/gizlilik')
    expect(ciz({ privacy: { version: 2, data: { ...metin, published: true } } })).toContain('href="#/gizlilik"')
  })

  it('üyelere özel proje ziyaretçi sayfasında yok', () => {
    expect(BASLANGIC_ICERIGI.projects.some((p: any) => !p.public)).toBe(true)
    expect(ciz({})).not.toContain('Astronot Sağlık İzleme')
  })
})
