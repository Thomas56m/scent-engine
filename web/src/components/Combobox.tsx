import { useDeferredValue, useId, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, Plus, Search } from 'lucide-react'
import { field } from './ui'

export interface ComboboxOption {
  key: string
  primary: string
  secondary?: string
  /** Ya está seleccionado (en la colección o en la lista negra). */
  active?: boolean
}

interface Props {
  label: ReactNode
  placeholder: string
  maxLength?: number
  getOptions: (query: string) => ComboboxOption[]
  onSelect: (key: string) => void
  activeLabel: string
  inactiveLabel: string
  /** Texto de ayuda bajo la etiqueta (se asocia con aria-describedby). */
  hint?: string
  inputId?: string
}

/** Autocompletado accesible (patrón combobox de WAI-ARIA) con navegación por teclado. */
export function Combobox({ label, placeholder, maxLength = 80, getOptions, onSelect, activeLabel, inactiveLabel, hint, inputId }: Props) {
  const autoId = useId()
  const id = inputId ?? autoId
  const hintId = `${id}-hint`
  const listId = `${id}-list`
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const deferred = useDeferredValue(query)
  const options = useMemo(() => getOptions(deferred), [getOptions, deferred])
  const open = deferred.trim().length >= 2
  const current = Math.min(cursor, Math.max(0, options.length - 1))

  const choose = (key: string) => {
    onSelect(key)
    setQuery('')
    setCursor(0)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (options.length === 0) return
      e.preventDefault()
      const delta = e.key === 'ArrowDown' ? 1 : -1
      setCursor((current + delta + options.length) % options.length)
    } else if (e.key === 'Enter') {
      const option = options[current]
      if (open && option) {
        e.preventDefault()
        choose(option.key)
      }
    } else if (e.key === 'Escape') {
      setQuery('')
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {hint && (
        <p id={hintId} className="-mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          id={id}
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && options.length > 0}
          aria-controls={listId}
          aria-activedescendant={open && options[current] ? `${id}-opt-${current}` : undefined}
          aria-describedby={hint ? hintId : undefined}
          autoComplete="off"
          spellCheck={false}
          maxLength={maxLength}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value.slice(0, maxLength))
            setCursor(0)
          }}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          className={field}
        />
      </div>
      <ul
        id={listId}
        role="listbox"
        aria-label="Sugerencias"
        hidden={!open || options.length === 0}
        className="max-h-80 divide-y divide-line overflow-y-auto rounded-3xl border border-line-strong bg-surface p-1"
      >
        {options.map((o, n) => (
          <li
            key={o.key}
            id={`${id}-opt-${n}`}
            role="option"
            aria-selected={n === current}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(o.key)}
            onMouseEnter={() => setCursor(n)}
            className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-2 transition-colors duration-150 ${n === current ? 'bg-accent-soft' : ''}`}
          >
            <span className="min-w-0">
              <span className="block truncate">{o.primary}</span>
              {o.secondary && <span className="block truncate text-sm text-muted">{o.secondary}</span>}
            </span>
            {o.active ? (
              <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-ok">
                <Check className="size-4" aria-hidden /> {activeLabel}
              </span>
            ) : (
              <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-accent">
                <Plus className="size-4" aria-hidden /> {inactiveLabel}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="sr-only" aria-live="polite">
        {open ? (options.length === 0 ? `Sin resultados para ${deferred.trim()}` : `${options.length} sugerencias. Usa las flechas para recorrerlas y Enter para elegir.`) : ''}
      </p>
      {open && options.length === 0 && <p className="text-sm text-muted">Sin resultados para “{deferred.trim()}”.</p>}
    </div>
  )
}
