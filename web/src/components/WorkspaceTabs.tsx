import { useRef, type KeyboardEvent } from 'react'
import { workspaces, type WorkspaceId } from '../config/siteConfig'
import { panelId, tabId } from './workspaceNav'

interface Props {
  active: WorkspaceId
  onSelect: (id: WorkspaceId) => void
  /** Número junto a la pestaña (p. ej. fragancias fijadas en el comparador). */
  badges?: Partial<Record<WorkspaceId, number>>
}

/**
 * Pestañas de los espacios de trabajo (patrón ARIA tabs con activación automática): Tab entra a la
 * pestaña activa; flechas, Inicio y Fin se mueven entre pestañas.
 */
export function WorkspaceTabs({ active, onSelect, badges = {} }: Props) {
  const refs = useRef(new Map<WorkspaceId, HTMLButtonElement>())

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = workspaces.length - 1
    const target =
      e.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
      : e.key === 'ArrowLeft' ? (index === 0 ? last : index - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : null
    if (target === null) return
    e.preventDefault()
    const next = workspaces[target]
    if (!next) return
    onSelect(next.id)
    refs.current.get(next.id)?.focus()
  }

  return (
    <div className="relative z-20 -mx-5 border-b border-line bg-canvas/90 px-5 backdrop-blur-md sm:sticky sm:top-16 sm:-mx-8 sm:px-8">
      <div role="tablist" aria-label="Espacios de trabajo" className="no-scrollbar grid grid-cols-2 gap-1 py-2 sm:flex sm:overflow-x-auto">
        {workspaces.map((w, n) => {
          const selected = w.id === active
          const badge = badges[w.id]
          return (
            <button
              key={w.id}
              ref={(el) => {
                if (el) refs.current.set(w.id, el)
                else refs.current.delete(w.id)
              }}
              id={tabId(w.id)}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={panelId(w.id)}
              tabIndex={selected ? 0 : -1}
              onClick={() => onSelect(w.id)}
              onKeyDown={(e) => onKeyDown(e, n)}
              title={w.hint}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold whitespace-nowrap text-muted transition-colors duration-150 hover:bg-sunken hover:text-ink aria-selected:bg-ink aria-selected:text-canvas"
            >
              {w.label}
              {badge !== undefined && badge > 0 && (
                <span className="rounded-full bg-accent px-2 text-xs leading-5 text-on-accent tabular-nums">
                  {badge}
                  <span className="sr-only"> fijadas</span>
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
