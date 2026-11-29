import { useEffect, useState } from 'react'
import type { Request } from './Modules'
import { Reveal } from './Modules'
import SpringCheck from './ui/SpringCheck'
import { Icon } from './ui/Icon'

/**
 * Kullanıcıya özel notlar / kişisel plan maddeleri.
 *
 * Her üye yalnızca kendi notlarını görür (backend'de user_id ile kilitli);
 * bu panel yalnızca giriş yapan kullanıcının verisini çizer.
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

const kindLabel: Record<NoteItem['kind'], string> = { note: 'Not', plan: 'Plan' }

export function NotesPanel({ request, motion, setNotice, setError }: {
  request: Request
  motion: boolean
  setNotice: (msg: string) => void
  setError: (msg: string) => void
}) {
  const [notes, setNotes] = useState<NoteItem[]>([])
  const [filter, setFilter] = useState<'all' | NoteItem['kind']>('all')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [kind, setKind] = useState<NoteItem['kind']>('note')
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)

  async function load() {
    try {
      const query = filter === 'all' ? '' : `?kind=${filter}`
      const data = await request(`/api/v1/notes${query}`)
      setNotes(Array.isArray(data) ? data : [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Notlar yüklenemedi.')
    } finally {
      setLoaded(true)
    }
  }

  // filter değişince yeniden çek.
  useEffect(() => { void load() }, [filter]) // oxlint-disable-line react-hooks/exhaustive-deps

  async function createNote(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    setBusy(true)
    try {
      await request('/api/v1/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), content: content.trim() || null, kind }),
      })
      setTitle('')
      setContent('')
      setNotice(kind === 'plan' ? 'Plan maddesi eklendi.' : 'Not eklendi.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Not eklenemedi.')
    } finally {
      setBusy(false)
    }
  }

  async function toggleDone(note: NoteItem) {
    try {
      await request(`/api/v1/notes/${note.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: !note.done }),
      })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Güncellenemedi.')
    }
  }

  async function removeNote(note: NoteItem) {
    try {
      await request(`/api/v1/notes/${note.id}`, { method: 'DELETE' })
      setNotice('Not silindi.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Silinemedi.')
    }
  }

  return (
    <div className="notes-page">
      <Reveal motion={motion}>
        <section className="panel add-item">
          <div className="panel-head">
            <div>
              <h2>Yeni not / plan</h2>
              <p className="muted">Yalnızca sen görün; kulütle paylaşılmaz.</p>
            </div>
          </div>
          <form className="add-item-body" onSubmit={createNote}>
            <div className="field-grid">
              <label className="field wide">
                Başlık
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ne aklında?"
                  maxLength={200}
                  required
                />
              </label>
              <label className="field">
                Tür
                <select value={kind} onChange={(e) => setKind(e.target.value as NoteItem['kind'])}>
                  <option value="note">Not</option>
                  <option value="plan">Plan maddesi</option>
                </select>
              </label>
              <label className="field wide">
                Detay (isteğe bağlı)
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Ayrıntılar…"
                  rows={3}
                  maxLength={20000}
                />
              </label>
            </div>
            <div className="add-item-actions">
              <button className="primary-button" disabled={busy || !title.trim()}>
                {busy ? 'Ekleniyor…' : '＋ Ekle'}
              </button>
            </div>
          </form>
        </section>
      </Reveal>

      <Reveal motion={motion}>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Notlarım</h2>
              <p className="muted">{notes.length} kayıt</p>
            </div>
            <div className="segmented" role="tablist" aria-label="Not filtresi"
              onKeyDown={(e) => {
                // Sekme kalıbı (WCAG 2.1.1): ok tuşlarıyla gezinilebilir olmalı.
                const order = ['all', 'note', 'plan'] as const
                if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
                e.preventDefault()
                const i = order.indexOf(filter)
                const next = (i + (e.key === 'ArrowRight' ? 1 : order.length - 1)) % order.length
                setFilter(order[next])
              }}
            >
              {(['all', 'note', 'plan'] as const).map((key) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={filter === key}
                  tabIndex={filter === key ? 0 : -1}
                  className={filter === key ? 'selected' : ''}
                  onClick={() => setFilter(key)}
                >
                  {key === 'all' ? 'Tümü' : key === 'note' ? 'Notlar' : 'Planlar'}
                </button>
              ))}
            </div>
          </div>
          <div className="notes-list">
            {notes.map((n) => (
              <article key={n.id} className={`note-card${n.kind === 'plan' ? (n.done ? ' done' : ' plan') : ''}`}>
                <div className="note-main">
                  <span className="note-kind">{kindLabel[n.kind]}</span>
                  <strong className={n.done ? 'note-done' : ''}>{n.title}</strong>
                  {n.content && <p>{n.content}</p>}
                  <small className="muted">
                    {new Date(n.updated_at).toLocaleDateString('tr-TR')}
                  </small>
                </div>
                <div className="note-actions">
                  {n.kind === 'plan' && (
                    /* Yapıldı işareti: React Bits SpringCheck — yaylı tik + üstü çizili etiket. */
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
                      onChange={() => void toggleDone(n)}
                    />
                  )}
                  <button className="danger-text icon-button" onClick={() => void removeNote(n)} title="Notu sil" aria-label="Notu sil">
                    <Icon name="trash" />
                  </button>
                </div>
              </article>
            ))}
            {loaded && notes.length === 0 && (
              <p className="empty">
                <span className="empty-illustration" aria-hidden="true"><Icon name="note" size={18} /></span>
                Henüz notun yok. Yukarıdan ilk notunu ekle.
              </p>
            )}
          </div>
        </section>
      </Reveal>
    </div>
  )
}
