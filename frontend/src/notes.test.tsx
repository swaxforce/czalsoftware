import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { NotesPanel } from './NotesPanel'
import {
  DEFTER_PREFIX,
  DEFTER_TEMPLATES,
  newBlock,
  parseDefterContent,
  serializeDefterContent,
  summarizeDefterDoc,
} from './defterBlocks'

describe('defterBlocks', () => {
  it('blokları seri hale getirip eksiksiz geri okur', () => {
    const blocks = [
      newBlock('heading', 'Hedefler'),
      newBlock('todo', 'Sensör testi', true),
      newBlock('callout', 'Yedek parça siparişi unutulmasın'),
    ]
    const raw = serializeDefterContent({ icon: '🚀', blocks })
    expect(raw.startsWith(DEFTER_PREFIX)).toBe(true)

    const parsed = parseDefterContent(raw)
    expect(parsed.icon).toBe('🚀')
    expect(parsed.blocks).toHaveLength(3)
    expect(parsed.blocks[1].checked).toBe(true)

    const summary = summarizeDefterDoc(raw)
    expect(summary.icon).toBe('🚀')
    expect(summary.preview).toBe('Hedefler')
    expect(summary.todoDone).toBe(1)
    expect(summary.todoTotal).toBe(1)
  })

  it('eski düz metin notları paragraf bloklarına dönüştürür', () => {
    const parsed = parseDefterContent('Birinci paragraf\n\nİkinci paragraf')
    expect(parsed.icon).toBe('📄')
    expect(parsed.blocks.map((b) => b.type)).toEqual(['paragraph', 'paragraph'])
    expect(parsed.blocks[1].text).toBe('İkinci paragraf')
  })

  it('4 hazır şablon sunar', () => {
    expect(DEFTER_TEMPLATES.map((t) => t.key)).toEqual(['blank', 'meeting', 'project', 'checklist'])
  })
})

describe('NotesPanel (CZAL Defter)', () => {
  const base = {
    request: (() => Promise.resolve([])) as any,
    motion: false,
    setNotice: () => {},
    setError: () => {},
  }

  it('Sayfalarım, Yapılacaklar ve Kulüp Takvimi sekmelerini çizer', () => {
    const html = renderToStaticMarkup(<NotesPanel {...base} />)
    expect(html).toContain('notes-page')
    expect(html).toContain('CZAL Defter')
    expect(html).toContain('Sayfalarım')
    expect(html).toContain('Yapılacaklar')
    expect(html).toContain('Kulüp Takvimi')
    expect(html).toContain('Yeni sayfa')
    expect(html).toContain('Toplantı')
  })

  it('initialTab="calendar" verildiğinde Kulüp Takvimi sekmesini açar', () => {
    const html = renderToStaticMarkup(
      <NotesPanel
        {...base}
        initialTab="calendar"
        plans={[
          {
            id: 7,
            title: 'Robotik Atölye',
            summary: 'Haftalık buluşma',
            start_date: '2026-12-20',
            end_date: '2026-12-20',
            status: 'planned',
          },
        ]}
      />,
    )
    expect(html).toContain('Robotik Atölye')
    expect(html).toContain('Planlandı')
  })
})
