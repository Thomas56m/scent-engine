import { useDeferredValue, useId, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, Plus, Search } from 'lucide-react'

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
}

/** Autocompletado accesible (patrón combobox de WAI-ARIA) con navegación por teclado. */
export function Combobox({ label, placeholder, maxLength = 80, getOptions, onSelect, activeLabel, inactiveLabel }: Props) {
  const id = useId()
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
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
        <input
          id={id}
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && options.length > 0}
          aria-controls={listId}
          aria-activedescendant={open && options[current] ? `${id}-opt-${current}` : undefined}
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
          className="w-full rounded-lg border border-stone-300 bg-white py-2 pr-3 pl-9 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-600/30 dark:border-stone-700 dark:bg-stone-900"
        />
      </div>
      <ul
        id={listId}
        role="listbox"
        aria-label="Sugerencias"
        hidden={!open || options.length === 0}
        className="max-h-80 divide-y divide-stone-200 overflow-y-auto rounded-lg border border-stone-200 bg-white dark:divide-stone-800 dark:border-stone-800 dark:bg-stone-900"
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
            className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 ${n === current ? 'bg-stone-100 dark:bg-stone-800' : ''}`}
          >
            <span className="min-w-0">
              <span className="block truncate">{o.primary}</span>
              {o.secondary && <span className="block truncate text-xs text-stone-500">{o.secondary}</span>}
            </span>
            {o.active ? (
              <span className="flex shrink-0 items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
                <Check className="size-4" aria-hidden /> {activeLabel}
              </span>
            ) : (
              <span className="flex shrink-0 items-center gap-1 text-xs text-amber-700 dark:text-amber-500">
                <Plus className="size-4" aria-hidden /> {inactiveLabel}
              </span>
            )}
          </li>
        ))}
      </ul>
      {open && options.length === 0 && <p className="text-sm text-stone-500">Sin resultados para “{deferred.trim()}”.</p>}
    </div>
  )
}
