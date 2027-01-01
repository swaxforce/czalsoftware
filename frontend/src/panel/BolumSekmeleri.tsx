import { grupBul } from '../Sidebar'
import { Icon } from '../ui/Icon'

export function BolumSekmeleri({ view, go, staff }: any) {
  const r = grupBul(view)
  if (r.items.find((t: any) => t.view === view)?.listeden) {
    return (
      <button type="button" className="cz-geri" onClick={() => go('apps')}>
        <span aria-hidden="true">←</span>
        {' Uygulamalar'}
      </button>
    )
  }
  const i = r.items.filter((e: any) => (!e.staffOnly || staff) && !e.listeden)
  if (i.length < 2) {
    return null
  }
  const a = view === 'plans' ? 'notes' : view
  return (
    <div
      className="cz-tabs"
      role="tablist"
      aria-label={`${r.title} sayfaları`}
      onKeyDown={(e: any) => {
        const n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
        if (!n) {
          return
        }
        e.preventDefault()
        const r = i.findIndex((e: any) => e.view === a)
        go(i[(r + n + i.length) % i.length].view)
      }}
    >
      {i.map((e: any) => (
        <button
          key={e.view}
          role="tab"
          aria-selected={e.view === a}
          tabIndex={e.view === a ? 0 : -1}
          className={e.view === a ? 'on' : ''}
          onClick={() => go(e.view)}
          title={e.hint}
        >
          <Icon name={e.icon} size={15} />
          {e.label}
        </button>
      ))}
    </div>
  )
}
