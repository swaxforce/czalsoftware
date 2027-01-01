import { useEffect, useMemo, useState } from 'react'
import type { Request } from './Modules'
import { Reveal } from './Modules'
import SpringCheck from './ui/SpringCheck'
import { Icon } from './ui/Icon'
import {
  DEFTER_ICONS,
  DEFTER_TEMPLATES,
  newBlock,
  parseDefterContent,
  serializeDefterContent,
  summarizeDefterDoc,
  type DefterBlock,
  type DefterBlockType,
  type DefterTemplate,
} from './defterBlocks'
import { gunEtiketi } from './panel/tarih'

/**
 * CZAL Defter — Notion tarzı blok çalışma alanı + yapılacaklar + kulüp takvimi.
 *
 * Kişisel sayfalar ve yapılacaklar mevcut `/api/v1/notes` API'sine bağlıdır
 * (backend'de `user_id` ile kilitli); Kulüp Takvimi sekmesi ise kulübün ortak
 * etkinlik ve hedeflerini (`plans`) sunar.
 */
export type NoteItem = {
  id: number
  title: string
  content: string | null
  kind: 'note' | 'plan'
  done: boolean
  created_at: string
  updated_at: string
}

export type DefterPlan = {
  id: number
  title: string
  summary?: string | null
  content?: string | null
  image_url?: string | null
  start_date?: string | null
  end_date?: string | null
  status: 'planned' | 'active' | 'done' | string
}

type DefterTab = 'pages' | 'tasks' | 'calendar'

const BLOCK_ACTIONS: Array<{ type: DefterBlockType; label: string }> = [
  { type: 'heading', label: 'Başlık' },
  { type: 'paragraph', label: 'Metin' },
  { type: 'todo', label: 'Yapılacak' },
  { type: 'bullet', label: 'Madde' },
  { type: 'callout', label: 'Not kutusu' },
  { type: 'code', label: 'Kod' },
]

const PLAN_STATUS_META: Record<string, { label: string; cls: string }> = {
  planned: { label: 'Planlandı', cls: 'planned' },
  active: { label: 'Devam ediyor', cls: 'active' },
  done: { label: 'Tamamlandı', cls: 'done' },
}

function formatPlanRange(p: DefterPlan): string {
  const bugun = new Date()
  if (p.start_date && p.end_date && p.end_date !== p.start_date) {
    return `${gunEtiketi(p.start_date, bugun)} → ${gunEtiketi(p.end_date, bugun)}`
  }
  if (p.start_date) return gunEtiketi(p.start_date, bugun)
  if (p.end_date) return `Son gün: ${gunEtiketi(p.end_date, bugun)}`
  return 'Tarih belirtilmedi'
}

export function NotesPanel({
  request,
  motion,
  setNotice,
  setError,
  plans = [],
  staff = false,
  initialTab = 'pages',
  onDownloadIcs,
}: {
  request: Request
  motion: boolean
  setNotice: (msg: string) => void
  setError: (msg: string) => void
  plans?: DefterPlan[]
  staff?: boolean
  initialTab?: DefterTab
  onDownloadIcs?: () => void
}) {
  const [tab, setTab] = useState<DefterTab>(initialTab)
  const [notes, setNotes] = useState<NoteItem[]>([])
  const [loaded, setLoaded] = useState(false)

  // Sayfalarım filtre & arama
  const [search, setSearch] = useState('')
  const [kindFilter, setKindFilter] = useState<'all' | NoteItem['kind']>('all')

  // Seçili sayfa düzenleyicisi durumu
  const [activeId, setActiveId] = useState<number | null>(null)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftKind, setDraftKind] = useState<NoteItem['kind']>('note')
  const [draftIcon, setDraftIcon] = useState('📄')
  const [draftBlocks, setDraftBlocks] = useState<DefterBlock[]>([])
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [creating, setCreating] = useState(false)
  const [iconMenuOpen, setIconMenuOpen] = useState(false)

  // Yapılacaklar hızlı ekleme
  const [quickTask, setQuickTask] = useState('')
  const [taskBusy, setTaskBusy] = useState(false)

  // Kulüp Takvimi filtre
  const [planFilter, setPlanFilter] = useState<'all' | 'planned' | 'active' | 'done'>('all')

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  function hydrateEditor(note: NoteItem) {
    const doc = parseDefterContent(note.content)
    setActiveId(note.id)
    setDraftTitle(note.title)
    setDraftKind(note.kind)
    setDraftIcon(doc.icon)
    setDraftBlocks(doc.blocks)
    setDirty(false)
    setIconMenuOpen(false)
  }

  async function load(preferredId?: number | null) {
    try {
      const data = await request('/api/v1/notes')
      const list = Array.isArray(data) ? (data as NoteItem[]) : []
      setNotes(list)

      if (preferredId !== undefined) {
        if (preferredId === null) {
          setActiveId(null)
        } else {
          const found = list.find((item) => item.id === preferredId)
          if (found) hydrateEditor(found)
          else if (list[0]) hydrateEditor(list[0])
          else setActiveId(null)
        }
      } else if (activeId !== null) {
        const current = list.find((item) => item.id === activeId)
        if (!current) {
          if (list[0]) hydrateEditor(list[0])
          else setActiveId(null)
        }
      } else if (list[0] && typeof window !== 'undefined' && window.innerWidth > 900) {
        hydrateEditor(list[0])
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Defter sayfaları yüklenemedi.')
    } finally {
      setLoaded(true)
    }
  }

  useEffect(() => {
    void load()
  }, []) // oxlint-disable-line react-hooks/exhaustive-deps

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeId) ?? null,
    [notes, activeId],
  )

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR')
    return notes.filter((n) => {
      if (kindFilter !== 'all' && n.kind !== kindFilter) return false
      if (!q) return true
      const sum = summarizeDefterDoc(n.content)
      return (
        n.title.toLocaleLowerCase('tr-TR').includes(q) ||
        sum.preview.toLocaleLowerCase('tr-TR').includes(q)
      )
    })
  }, [notes, kindFilter, search])

  const standaloneTasks = useMemo(
    () => notes.filter((n) => n.kind === 'plan'),
    [notes],
  )

  const pageTodoEntries = useMemo(() => {
    const out: Array<{
      note: NoteItem
      blockId: string
      text: string
      checked: boolean
    }> = []
    for (const n of notes) {
      const doc = parseDefterContent(n.content)
      for (const blk of doc.blocks) {
        if (blk.type === 'todo' && blk.text.trim()) {
          out.push({
            note: n,
            blockId: blk.id,
            text: blk.text,
            checked: Boolean(blk.checked),
          })
        }
      }
    }
    return out
  }, [notes])

  const filteredPlans = useMemo(
    () => (planFilter === 'all' ? plans : plans.filter((p) => p.status === planFilter)),
    [plans, planFilter],
  )

  async function createFromTemplate(tpl: DefterTemplate) {
    setCreating(true)
    try {
      const blocks = tpl.blocks.map((b) => newBlock(b.type, b.text, Boolean(b.checked)))
      const content = serializeDefterContent({ icon: tpl.icon, blocks })
      const created = (await request('/api/v1/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: tpl.title,
          kind: tpl.kind,
          content,
        }),
      })) as NoteItem
      setNotice(`“${created.title}” sayfası oluşturuldu.`)
      setTab('pages')
      await load(created.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sayfa oluşturulamadı.')
    } finally {
      setCreating(false)
    }
  }

  async function saveActive() {
    if (!activeNote) return
    const cleanTitle = draftTitle.trim() || 'Adsız sayfa'
    setSaving(true)
    try {
      const content = serializeDefterContent({
        icon: draftIcon,
        blocks: draftBlocks.length > 0 ? draftBlocks : [newBlock('paragraph', '')],
      })
      const updated = (await request(`/api/v1/notes/${activeNote.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: cleanTitle,
          kind: draftKind,
          content,
        }),
      })) as NoteItem
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)))
      setDraftTitle(updated.title)
      setDirty(false)
      setNotice('Sayfa kaydedildi.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sayfa kaydedilemedi.')
    } finally {
      setSaving(false)
    }
  }

  async function removeNote(note: NoteItem) {
    try {
      await request(`/api/v1/notes/${note.id}`, { method: 'DELETE' })
      setNotice(`“${note.title}” silindi.`)
      const remaining = notes.filter((n) => n.id !== note.id)
      const isMobile = typeof window !== 'undefined' && window.innerWidth <= 900
      const nextId = note.id === activeId ? (isMobile ? null : remaining[0]?.id ?? null) : activeId
      await load(nextId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sayfa silinemedi.')
    }
  }

  async function createQuickTask(e: React.FormEvent) {
    e.preventDefault()
    if (!quickTask.trim()) return
    setTaskBusy(true)
    try {
      const title = quickTask.trim()
      const content = serializeDefterContent({
        icon: '✅',
        blocks: [newBlock('todo', title, false)],
      })
      await request('/api/v1/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, kind: 'plan', content }),
      })
      setQuickTask('')
      setNotice('Yapılacak eklendi.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yapılacak eklenemedi.')
    } finally {
      setTaskBusy(false)
    }
  }

  async function toggleTaskDone(note: NoteItem) {
    try {
      const updated = (await request(`/api/v1/notes/${note.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: !note.done }),
      })) as NoteItem
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Görev durumu güncellenemedi.')
    }
  }

  async function togglePageTodoBlock(note: NoteItem, blockId: string) {
    const doc = parseDefterContent(note.content)
    const nextBlocks = doc.blocks.map((blk) =>
      blk.id === blockId ? { ...blk, checked: !blk.checked } : blk,
    )
    try {
      const updated = (await request(`/api/v1/notes/${note.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: serializeDefterContent({ icon: doc.icon, blocks: nextBlocks }),
        }),
      })) as NoteItem
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)))
      if (activeId === updated.id) {
        setDraftBlocks(nextBlocks)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Madde güncellenemedi.')
    }
  }

  function updateBlock(id: string, patch: Partial<DefterBlock>) {
    setDraftBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)))
    setDirty(true)
  }

  function addBlock(type: DefterBlockType) {
    setDraftBlocks((prev) => [...prev, newBlock(type)])
    setDirty(true)
  }

  function moveBlock(index: number, delta: -1 | 1) {
    setDraftBlocks((prev) => {
      const target = index + delta
      if (target < 0 || target >= prev.length) return prev
      const copy = [...prev]
      const [moved] = copy.splice(index, 1)
      copy.splice(target, 0, moved)
      return copy
    })
    setDirty(true)
  }

  function removeBlock(id: string) {
    setDraftBlocks((prev) => {
      const filtered = prev.filter((b) => b.id !== id)
      return filtered.length > 0 ? filtered : [newBlock('paragraph', '')]
    })
    setDirty(true)
  }

  const totalTasksCount = standaloneTasks.length + pageTodoEntries.length

  return (
    <div className="notes-page defter-page">
      <div className="welcome-row defter-header">
        <div>
          <h1>CZAL Defter</h1>
          <p className="muted">Sayfalar, yapılacaklar ve kulüp takvimi — tek çalışma alanı.</p>
        </div>
        <div className="defter-head-actions">
          <button
            id="defter-new-page-btn"
            type="button"
            className="primary-button"
            disabled={creating}
            onClick={() => void createFromTemplate(DEFTER_TEMPLATES[0])}
          >
            <Icon name="add" size={14} /> {creating ? 'Açılıyor…' : 'Yeni sayfa'}
          </button>
        </div>
      </div>

      <div className="defter-tabs-bar">
        <div
          className="segmented defter-main-tabs"
          role="tablist"
          aria-label="CZAL Defter bölümleri"
          onKeyDown={(e) => {
            const order: DefterTab[] = ['pages', 'tasks', 'calendar']
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
            e.preventDefault()
            const i = order.indexOf(tab)
            const next = (i + (e.key === 'ArrowRight' ? 1 : order.length - 1)) % order.length
            setTab(order[next])
          }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'pages'}
            tabIndex={tab === 'pages' ? 0 : -1}
            className={tab === 'pages' ? 'active' : ''}
            onClick={() => setTab('pages')}
          >
            Sayfalarım ({notes.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'tasks'}
            tabIndex={tab === 'tasks' ? 0 : -1}
            className={tab === 'tasks' ? 'active' : ''}
            onClick={() => setTab('tasks')}
          >
            Yapılacaklar ({totalTasksCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'calendar'}
            tabIndex={tab === 'calendar' ? 0 : -1}
            className={tab === 'calendar' ? 'active' : ''}
            onClick={() => setTab('calendar')}
          >
            Kulüp Takvimi ({plans.length})
          </button>
        </div>
      </div>

      {tab === 'pages' && (
        <Reveal motion={motion}>
          <div className={`defter-shell${activeNote ? ' has-active' : ''}`}>
            <aside className="panel defter-sidebar" aria-label="Sayfa listesi">
              <div className="defter-sidebar-top">
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Sayfa ara…"
                  aria-label="Sayfa ara"
                />
                <div className="segmented defter-kind-filter" role="group" aria-label="Tür filtresi">
                  {(['all', 'note', 'plan'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      className={kindFilter === k ? 'active' : ''}
                      onClick={() => setKindFilter(k)}
                    >
                      {k === 'all' ? 'Tümü' : k === 'note' ? 'Sayfa' : 'Plan'}
                    </button>
                  ))}
                </div>
                <div className="defter-templates" aria-label="Hızlı şablonlar">
                  {DEFTER_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.key}
                      type="button"
                      className="defter-tpl-btn"
                      disabled={creating}
                      onClick={() => void createFromTemplate(tpl)}
                      title={`${tpl.title} şablonuyla aç`}
                    >
                      <span aria-hidden="true">{tpl.icon}</span> {tpl.shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="notes-list defter-page-list">
                {filteredNotes.map((n) => {
                  const summary = summarizeDefterDoc(n.content)
                  const selected = n.id === activeId
                  return (
                    <button
                      key={n.id}
                      type="button"
                      className={`defter-page-item${selected ? ' selected' : ''}`}
                      onClick={() => hydrateEditor(n)}
                    >
                      <span className="defter-page-icon" aria-hidden="true">{summary.icon}</span>
                      <span className="defter-page-meta">
                        <strong>{n.title}</strong>
                        <small>
                          {summary.todoTotal > 0
                            ? `${summary.todoDone}/${summary.todoTotal} madde`
                            : summary.preview || (n.kind === 'plan' ? 'Plan sayfası' : 'Boş sayfa')}
                        </small>
                      </span>
                      <span className="defter-page-tag">{n.kind === 'plan' ? 'Plan' : 'Sayfa'}</span>
                    </button>
                  )
                })}
                {loaded && filteredNotes.length === 0 && (
                  <p className="empty">
                    <span className="empty-illustration" aria-hidden="true"><Icon name="note" size={18} /></span>
                    {notes.length === 0
                      ? 'Henüz sayfan yok. Yukarıdaki şablonlardan biriyle başla.'
                      : 'Aramaya uygun sayfa bulunamadı.'}
                  </p>
                )}
              </div>
            </aside>

            <section className="panel defter-editor" aria-label="Sayfa düzenleyici">
              {activeNote ? (
                <>
                  <div className="defter-editor-bar">
                    <div className="defter-editor-left">
                      <button
                        type="button"
                        className="defter-back-btn"
                        onClick={() => setActiveId(null)}
                      >
                        ← Sayfalar
                      </button>
                      <button
                        type="button"
                        className="defter-icon-trigger"
                        onClick={() => setIconMenuOpen((v) => !v)}
                        title="Sayfa ikonunu değiştir"
                        aria-label="Sayfa ikonunu seç"
                      >
                        {draftIcon}
                      </button>
                      <select
                        value={draftKind}
                        onChange={(e) => {
                          setDraftKind(e.target.value as NoteItem['kind'])
                          setDirty(true)
                        }}
                        aria-label="Sayfa türü"
                      >
                        <option value="note">Sayfa</option>
                        <option value="plan">Plan</option>
                      </select>
                    </div>
                    <div className="defter-editor-right">
                      <span className={`defter-save-state${dirty ? ' dirty' : ''}`}>
                        {saving ? 'Kaydediliyor…' : dirty ? 'Değişiklik var' : 'Kaydedildi'}
                      </span>
                      <button
                        type="button"
                        className="primary-button small"
                        disabled={saving || !dirty}
                        onClick={() => void saveActive()}
                      >
                        Kaydet
                      </button>
                      <button
                        type="button"
                        className="danger-button small"
                        onClick={() => void removeNote(activeNote)}
                        title="Sayfayı sil"
                        aria-label="Sayfayı sil"
                      >
                        <Icon name="trash" size={14} />
                      </button>
                    </div>
                  </div>

                  {iconMenuOpen && (
                    <div className="defter-icon-picker" role="group" aria-label="Sayfa ikonu">
                      {DEFTER_ICONS.map((ic) => (
                        <button
                          key={ic}
                          type="button"
                          className={draftIcon === ic ? 'active' : ''}
                          onClick={() => {
                            setDraftIcon(ic)
                            setIconMenuOpen(false)
                            setDirty(true)
                          }}
                        >
                          {ic}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="defter-editor-body">
                    <input
                      type="text"
                      className="defter-title-input"
                      value={draftTitle}
                      maxLength={200}
                      placeholder="Sayfa başlığı…"
                      aria-label="Sayfa başlığı"
                      onChange={(e) => {
                        setDraftTitle(e.target.value)
                        setDirty(true)
                      }}
                    />

                    <div className="defter-blocks">
                      {draftBlocks.map((block, index) => (
                        <div key={block.id} className={`defter-block type-${block.type}`}>
                          <div className="defter-block-content">
                            {block.type === 'heading' && (
                              <input
                                type="text"
                                className="defter-block-heading"
                                value={block.text}
                                placeholder="Başlık…"
                                aria-label={`Başlık bloğu ${index + 1}`}
                                onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                              />
                            )}
                            {block.type === 'paragraph' && (
                              <textarea
                                className="defter-block-textarea"
                                rows={2}
                                value={block.text}
                                placeholder="Metin yaz…"
                                aria-label={`Metin bloğu ${index + 1}`}
                                onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                              />
                            )}
                            {block.type === 'todo' && (
                              <div className="defter-block-todo">
                                <input
                                  type="checkbox"
                                  checked={Boolean(block.checked)}
                                  aria-label="Yapılacak durumunu değiştir"
                                  onChange={() => updateBlock(block.id, { checked: !block.checked })}
                                />
                                <input
                                  type="text"
                                  className={block.checked ? 'is-checked' : ''}
                                  value={block.text}
                                  placeholder="Yapılacak madde…"
                                  aria-label={`Yapılacak bloğu ${index + 1}`}
                                  onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                                />
                              </div>
                            )}
                            {block.type === 'bullet' && (
                              <div className="defter-block-bullet">
                                <span aria-hidden="true">•</span>
                                <input
                                  type="text"
                                  value={block.text}
                                  placeholder="Liste maddesi…"
                                  aria-label={`Madde bloğu ${index + 1}`}
                                  onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                                />
                              </div>
                            )}
                            {block.type === 'callout' && (
                              <div className="defter-block-callout">
                                <span aria-hidden="true">💡</span>
                                <textarea
                                  rows={2}
                                  value={block.text}
                                  placeholder="Önemli not veya vurgu…"
                                  aria-label={`Not kutusu ${index + 1}`}
                                  onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                                />
                              </div>
                            )}
                            {block.type === 'code' && (
                              <textarea
                                className="defter-block-code"
                                rows={3}
                                value={block.text}
                                placeholder="// Kod veya komut…"
                                aria-label={`Kod bloğu ${index + 1}`}
                                onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                              />
                            )}
                          </div>
                          <div className="defter-block-controls">
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() => moveBlock(index, -1)}
                              title="Yukarı taşı"
                              aria-label="Bloğu yukarı taşı"
                            >↑</button>
                            <button
                              type="button"
                              disabled={index === draftBlocks.length - 1}
                              onClick={() => moveBlock(index, 1)}
                              title="Aşağı taşı"
                              aria-label="Bloğu aşağı taşı"
                            >↓</button>
                            <button
                              type="button"
                              className="danger-text"
                              onClick={() => removeBlock(block.id)}
                              title="Bloğu sil"
                              aria-label="Bloğu sil"
                            >×</button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="defter-add-bar" aria-label="Blok ekle">
                      <span className="muted">+ Blok ekle:</span>
                      {BLOCK_ACTIONS.map((act) => (
                        <button
                          key={act.type}
                          type="button"
                          onClick={() => addBlock(act.type)}
                        >
                          {act.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="empty defter-editor-empty">
                  <span className="empty-illustration" aria-hidden="true"><Icon name="note" size={20} /></span>
                  <p>Düzenlemek için soldan bir sayfa seç veya yeni bir sayfa başlat.</p>
                  <button
                    type="button"
                    className="primary-button small"
                    disabled={creating}
                    onClick={() => void createFromTemplate(DEFTER_TEMPLATES[0])}
                  >
                    + İlk sayfayı oluştur
                  </button>
                </div>
              )}
            </section>
          </div>
        </Reveal>
      )}

      {tab === 'tasks' && (
        <Reveal motion={motion}>
          <div className="defter-tasks-stack">
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2>Hızlı yapılacak ekle</h2>
                  <p className="muted">Kişisel kontrol listesi; yalnızca sen görürsün.</p>
                </div>
              </div>
              <form className="defter-quick-task" onSubmit={createQuickTask}>
                <input
                  type="text"
                  value={quickTask}
                  onChange={(e) => setQuickTask(e.target.value)}
                  placeholder="Yeni yapılacak ekle…"
                  maxLength={200}
                  aria-label="Yeni yapılacak"
                />
                <button className="primary-button" disabled={taskBusy || !quickTask.trim()}>
                  {taskBusy ? 'Ekleniyor…' : 'Ekle'}
                </button>
              </form>
            </section>

            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2>Planlarım</h2>
                  <p className="muted">{standaloneTasks.length} kayıt</p>
                </div>
              </div>
              <div className="notes-list">
                {standaloneTasks.map((n) => (
                  <article key={n.id} className={`note-card ${n.done ? 'done' : 'plan'}`}>
                    <div className="note-main">
                      <strong className={n.done ? 'note-done' : ''}>{n.title}</strong>
                      <small className="muted">
                        {new Date(n.updated_at).toLocaleDateString('tr-TR')}
                      </small>
                    </div>
                    <div className="note-actions">
                      <SpringCheck
                        className="note-check"
                        checked={n.done}
                        label={n.done ? 'Tamamlandı' : 'Tamamla'}
                        ariaLabel={`${n.title} — tamamlandı olarak işaretle`}
                        color="var(--ink)"
                        fillColor="var(--lime, #d8ed3e)"
                        checkColor="var(--lime-ink, #1b271e)"
                        boxSize={22}
                        boxRadius={7}
                        fontSize={13}
                        onChange={() => void toggleTaskDone(n)}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          hydrateEditor(n)
                          setTab('pages')
                        }}
                      >
                        Sayfada aç
                      </button>
                      <button
                        type="button"
                        className="danger-text icon-button"
                        onClick={() => void removeNote(n)}
                        title="Sil"
                        aria-label="Sil"
                      >
                        <Icon name="trash" />
                      </button>
                    </div>
                  </article>
                ))}
                {loaded && standaloneTasks.length === 0 && (
                  <p className="empty">
                    <span className="empty-illustration" aria-hidden="true"><Icon name="check" size={18} /></span>
                    Henüz plan maddesi yok. Yukarıdan hemen ekleyebilirsin.
                  </p>
                )}
              </div>
            </section>

            {pageTodoEntries.length > 0 && (
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Sayfalardaki yapılacak blokları</h2>
                    <p className="muted">Defter sayfalarının içindeki işaret kutuları burada da görünür.</p>
                  </div>
                </div>
                <div className="notes-list">
                  {pageTodoEntries.map((entry) => (
                    <article key={`${entry.note.id}-${entry.blockId}`} className={`note-card ${entry.checked ? 'done' : 'plan'}`}>
                      <div className="note-main">
                        <strong className={entry.checked ? 'note-done' : ''}>{entry.text}</strong>
                        <small className="muted">Sayfa: {entry.note.title}</small>
                      </div>
                      <div className="note-actions">
                        <button
                          type="button"
                          onClick={() => void togglePageTodoBlock(entry.note, entry.blockId)}
                        >
                          {entry.checked ? 'Geri al' : 'Tamamla'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            hydrateEditor(entry.note)
                            setTab('pages')
                          }}
                        >
                          Sayfaya git
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </div>
        </Reveal>
      )}

      {tab === 'calendar' && (
        <Reveal motion={motion}>
          <section className="panel plans-page defter-calendar">
            <div className="panel-head">
              <div>
                <h2>Kulüp Takvimi</h2>
                <p className="muted">Yaklaşan etkinlikler, hedef tarihler ve güncel planlar ({plans.length} kayıt).</p>
              </div>
              <div className="export-buttons">
                <div className="segmented" role="group" aria-label="Plan durumu filtresi">
                  {(['all', 'planned', 'active', 'done'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={planFilter === s ? 'active' : ''}
                      onClick={() => setPlanFilter(s)}
                    >
                      {s === 'all' ? 'Tümü' : PLAN_STATUS_META[s].label}
                    </button>
                  ))}
                </div>
                {onDownloadIcs && (
                  <button type="button" onClick={onDownloadIcs} disabled={plans.length === 0}>
                    ⤓ Takvime ekle (.ics)
                  </button>
                )}
              </div>
            </div>

            <div className="plans-grid">
              {filteredPlans.map((p) => {
                const m = PLAN_STATUS_META[p.status] ?? PLAN_STATUS_META.planned
                return (
                  <article className={`plan-card ${p.status}`} key={p.id}>
                    {p.image_url && (
                      <img
                        className="plan-image"
                        src={p.image_url}
                        alt=""
                        loading="lazy"
                        onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }}
                      />
                    )}
                    <div className="plan-body">
                      <header>
                        <span className={`plan-status ${m.cls}`}>{m.label}</span>
                        <small className="plan-range">{formatPlanRange(p)}</small>
                      </header>
                      <h3>{p.title}</h3>
                      {p.summary && <p>{p.summary}</p>}
                      {p.content && <p className="plan-content">{p.content}</p>}
                    </div>
                  </article>
                )
              })}
              {filteredPlans.length === 0 && (
                <p className="empty">
                  <span className="empty-illustration" aria-hidden="true"><Icon name="calendar" size={18} /></span>
                  {plans.length === 0
                    ? <>Henüz takvim planı eklenmemiş.
                      {staff ? ' Yönetim panelindeki “Planlar” sekmesinden ilk planı ekleyebilirsin.' : ' Yeni planlar burada görünecek.'}</>
                    : 'Bu durumda plan yok. Filtreyi değiştirip tüm planlara bakabilirsin.'}
                </p>
              )}
            </div>
          </section>
        </Reveal>
      )}
    </div>
  )
}
