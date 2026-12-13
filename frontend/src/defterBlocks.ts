/**
 * CZAL Defter — Notion tarzı blok tabanlı sayfa veri katmanı.
 *
 * Mevcut `/api/v1/notes` uç noktasındaki `content` metin alanını geriye
 * uyumlu bir ön ek (`CZAL_DEFTER_V1:`) ile yapılandırılmış bloklara dönüştürür.
 * Eski düz metin notlar da otomatik olarak paragraf bloklarına sarılır.
 */

export type DefterBlockType = 'heading' | 'paragraph' | 'todo' | 'bullet' | 'callout' | 'code'

export type DefterBlock = {
  id: string
  type: DefterBlockType
  text: string
  checked?: boolean
}

export type DefterDoc = {
  icon: string
  blocks: DefterBlock[]
}

export type DefterTemplate = {
  key: 'blank' | 'meeting' | 'project' | 'checklist'
  shortLabel: string
  title: string
  icon: string
  kind: 'note' | 'plan'
  blocks: Array<{ type: DefterBlockType; text: string; checked?: boolean }>
}

export const DEFTER_PREFIX = 'CZAL_DEFTER_V1:'

export const DEFTER_ICONS = ['📄', '📝', '🚀', '💡', '✅', '🤖', '🔧', '📌'] as const

export const DEFTER_TEMPLATES: DefterTemplate[] = [
  {
    key: 'blank',
    shortLabel: 'Boş',
    title: 'Adsız sayfa',
    icon: '📄',
    kind: 'note',
    blocks: [{ type: 'paragraph', text: '' }],
  },
  {
    key: 'meeting',
    shortLabel: 'Toplantı',
    title: 'Toplantı notu',
    icon: '📝',
    kind: 'note',
    blocks: [
      { type: 'heading', text: 'Gündem' },
      { type: 'bullet', text: 'Katılımcılar ve ana konular' },
      { type: 'heading', text: 'Kararlar & Aksiyonlar' },
      { type: 'todo', text: 'İlk adımı tanımla', checked: false },
    ],
  },
  {
    key: 'project',
    shortLabel: 'Proje',
    title: 'Proje planı',
    icon: '🚀',
    kind: 'plan',
    blocks: [
      { type: 'callout', text: 'Hedef ve kapsam özetini buraya yaz.' },
      { type: 'heading', text: 'Yapılacak adımlar' },
      { type: 'todo', text: 'Gereksinimleri netleştir', checked: false },
      { type: 'todo', text: 'Malzeme ve görev dağılımı yap', checked: false },
    ],
  },
  {
    key: 'checklist',
    shortLabel: 'Liste',
    title: 'Kontrol listesi',
    icon: '✅',
    kind: 'plan',
    blocks: [
      { type: 'todo', text: 'Madde 1', checked: false },
      { type: 'todo', text: 'Madde 2', checked: false },
      { type: 'todo', text: 'Madde 3', checked: false },
    ],
  },
]

let blockSeq = 0

export function newBlock(
  type: DefterBlockType,
  text = '',
  checked = false,
): DefterBlock {
  blockSeq += 1
  return {
    id: `blk-${Date.now().toString(36)}-${blockSeq}`,
    type,
    text,
    ...(type === 'todo' ? { checked } : {}),
  }
}

const VALID_TYPES = new Set<DefterBlockType>([
  'heading',
  'paragraph',
  'todo',
  'bullet',
  'callout',
  'code',
])

export function parseDefterContent(content: string | null | undefined): DefterDoc {
  const raw = content ?? ''
  if (raw.startsWith(DEFTER_PREFIX)) {
    try {
      const parsed = JSON.parse(raw.slice(DEFTER_PREFIX.length)) as {
        icon?: unknown
        blocks?: unknown
      }
      const icon = typeof parsed?.icon === 'string' && parsed.icon ? parsed.icon : '📄'
      const rawBlocks = Array.isArray(parsed?.blocks) ? parsed.blocks : []
      const blocks: DefterBlock[] = rawBlocks
        .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
        .map((b) => {
          const type: DefterBlockType =
            typeof b.type === 'string' && VALID_TYPES.has(b.type as DefterBlockType)
              ? (b.type as DefterBlockType)
              : 'paragraph'
          return {
            id: typeof b.id === 'string' && b.id ? b.id : newBlock(type).id,
            type,
            text: typeof b.text === 'string' ? b.text : '',
            ...(type === 'todo' ? { checked: Boolean(b.checked) } : {}),
          }
        })
      return {
        icon,
        blocks: blocks.length > 0 ? blocks : [newBlock('paragraph', '')],
      }
    } catch {
      return { icon: '📄', blocks: [newBlock('paragraph', raw)] }
    }
  }

  const trimmed = raw.trim()
  if (!trimmed) {
    return { icon: '📄', blocks: [newBlock('paragraph', '')] }
  }
  const paragraphs = trimmed
    .split(/\n{2,}/)
    .map((chunk) => newBlock('paragraph', chunk))
  return { icon: '📄', blocks: paragraphs }
}

export function serializeDefterContent(doc: DefterDoc): string {
  const clean: DefterDoc = {
    icon: doc.icon || '📄',
    blocks: doc.blocks.map((b) => ({
      id: b.id,
      type: b.type,
      text: b.text,
      ...(b.type === 'todo' ? { checked: Boolean(b.checked) } : {}),
    })),
  }
  return `${DEFTER_PREFIX}${JSON.stringify(clean)}`
}

export function summarizeDefterDoc(content: string | null | undefined): {
  icon: string
  preview: string
  todoDone: number
  todoTotal: number
} {
  const doc = parseDefterContent(content)
  let todoDone = 0
  let todoTotal = 0
  let preview = ''

  for (const b of doc.blocks) {
    if (b.type === 'todo') {
      todoTotal += 1
      if (b.checked) todoDone += 1
    }
    if (!preview && b.text.trim()) {
      preview = b.text.trim().replace(/\s+/g, ' ').slice(0, 72)
    }
  }

  return { icon: doc.icon, preview, todoDone, todoTotal }
}
