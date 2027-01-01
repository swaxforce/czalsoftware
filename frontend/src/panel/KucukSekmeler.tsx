export function KucukSekmeler({ items, active, onChange, label }: any) {
  return (
    <div
      className="cl-tabs"
      role="tablist"
      aria-label={label}
      onKeyDown={(r: any) => {
        const i = r.key === 'ArrowRight' ? 1 : r.key === 'ArrowLeft' ? -1 : 0
        if (i) {
          r.preventDefault()
          onChange(items[(items.findIndex((e: any) => e.id === active) + i + items.length) % items.length].id)
        }
      }}
    >
      {items.map((e: any) => (
        <button
          key={e.id}
          role="tab"
          aria-selected={e.id === active}
          tabIndex={e.id === active ? 0 : -1}
          className={e.id === active ? 'on' : ''}
          onClick={() => onChange(e.id)}
        >
          {e.label}
        </button>
      ))}
    </div>
  )
}
