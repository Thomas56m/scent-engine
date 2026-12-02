import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Ban, Check, Plus, Search, X } from 'lucide-react'
import { explorer as copy, results, segmentLabels, tierLabels } from '../config/siteConfig'
import { accordLabel, ACCORD_KEYS, type ContextIndex } from '../lib/context'
import { buildHaystacks, EMPTY_FILTER, explore, isFilterEmpty, type ExploreFilter, type ExploreSort } from '../lib/explore'
import { count } from '../lib/format'
import type { MetricsIndex } from '../lib/metrics'
import { SEGMENTS, TIERS, type Perfume } from '../lib/schema'
import { normalize, search, type SearchEntry } from '../lib/search'
import { CatalogCard } from './CatalogCard'
import { Combobox, type ComboboxOption } from './Combobox'
import { Pagination } from './Pagination'
import { field, iconButton, pillQuiet, scrollToElement } from './ui'

const PAGE_SIZE = results.pageSize
const DEBOUNCE_MS = 250
const MAX_NOTE_FILTERS = 20

interface Props {
  perfumes: readonly Perfume[]
  vocab: readonly string[]
  termIndex: ReadonlyMap<string, number>
  contexts: ContextIndex
  metrics: MetricsIndex
  affinity: ReadonlyMap<string, number>
  ratingScale: number
  ownedIds: ReadonlySet<string>
  pins: readonly string[]
  onOpen: (id: string, returnTo: string) => void
  onTogglePin: (id: string) => boolean
}

function toggled<T>(set: ReadonlySet<T>, value: T): Set<T> {
  const next = new Set(set)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}

/** Grupo de píldoras de selección múltiple (casillas nativas, accesibles por teclado). */
function PillGroup<T extends string>({
  legend,
  options,
  selected,
  onToggle,
}: {
  legend: string
  options: readonly { value: T; label: string; srLabel?: string }[]
  selected: ReadonlySet<T>
  onToggle: (value: T) => void
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong px-4 text-sm transition-colors duration-150 select-none hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:text-canvas has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-accent"
          >
            <input type="checkbox" className="sr-only" checked={selected.has(o.value)} onChange={() => onToggle(o.value)} />
            {selected.has(o.value) && <Check className="size-3.5" aria-hidden />}
            <span aria-hidden={o.srLabel ? true : undefined}>{o.label}</span>
            {o.srLabel && <span className="sr-only">{o.srLabel}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/**
 * Explorador del catálogo completo: búsqueda con espera (debounce), facetas, notas incluidas o
 * excluidas y orden. Independiente de la colección. Pagina de 12 en 12.
 */
export function Explorer(props: Props) {
  const { perfumes, vocab, termIndex, contexts, metrics, affinity } = props
  const [filter, setFilter] = useState<ExploreFilter>(EMPTY_FILTER)
  const [queryInput, setQueryInput] = useState('')
  const [page, setPage] = useState(1)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const sectionRef = useRef<HTMLElement>(null)
  const searchId = useId()
  const sortId = useId()

  // Búsqueda con espera: no se recalcula el catálogo en cada tecla.
  useEffect(() => {
    const t = window.setTimeout(() => {
      setFilter((f) => (f.query === queryInput ? f : { ...f, query: queryInput }))
      setPage(1)
    }, DEBOUNCE_MS)
    return () => window.clearTimeout(t)
  }, [queryInput])

  const update = useCallback((patch: Partial<ExploreFilter>) => {
    setFilter((f) => ({ ...f, ...patch }))
    setPage(1)
  }, [])

  const haystacks = useMemo(() => buildHaystacks(perfumes), [perfumes])
  const found = useMemo(
    () => explore(perfumes, filter, { haystacks, metrics, affinity }),
    [perfumes, filter, haystacks, metrics, affinity],
  )

  // Autocompletado de notas: las más frecuentes primero.
  const noteIndex = useMemo(() => {
    const freq = new Array<number>(vocab.length).fill(0)
    for (const p of perfumes) for (const i of p.v.i) freq[i] = (freq[i] ?? 0) + 1
    const out: SearchEntry<string>[] = []
    vocab.forEach((term, i) => {
      if (!term.startsWith('n:')) return
      out.push({ item: term, primary: normalize(term.slice(2)), haystack: normalize(term.slice(2)), weight: freq[i] ?? 0 })
    })
    return out
  }, [vocab, perfumes])

  const termOf = useCallback((i: number) => vocab[i] ?? '', [vocab])
  const noteOptions = useCallback(
    (active: ReadonlySet<number>) =>
      (q: string): ComboboxOption[] =>
        search(noteIndex, q).map((term) => ({ key: term, primary: term.slice(2), active: active.has(termIndex.get(term) ?? -1) })),
    [noteIndex, termIndex],
  )
  const toggleNote = (key: 'include' | 'exclude', term: string) => {
    const idx = termIndex.get(term)
    if (idx === undefined) return
    const current = filter[key]
    if (!current.has(idx) && current.size >= MAX_NOTE_FILTERS) return
    update({ [key]: toggled(current, idx) })
  }

  const total = found.length
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const current = Math.min(page, pageCount)
  const from = total === 0 ? 0 : (current - 1) * PAGE_SIZE + 1
  const to = Math.min(total, current * PAGE_SIZE)
  const visible = found.slice(from - 1, to)
  const pinned = new Set(props.pins)

  const goTo = (next: number) => {
    const clamped = Math.min(pageCount, Math.max(1, next))
    if (clamped === current) return
    setPage(clamped)
    scrollToElement(sectionRef.current)
    headingRef.current?.focus({ preventScroll: true })
  }

  const clearAll = () => {
    setQueryInput('')
    setFilter((f) => ({ ...EMPTY_FILTER, sort: f.sort }))
    setPage(1)
  }

  const chosenNotes = (key: 'include' | 'exclude') =>
    [...filter[key]].map((i) => (
      <li
        key={i}
        className={`flex items-center gap-1 rounded-full border py-1 pr-1 pl-4 text-sm ${key === 'exclude' ? 'border-danger text-danger' : 'border-line-strong'}`}
      >
        {termOf(i).slice(2)}
        <button
          type="button"
          onClick={() => update({ [key]: toggled(filter[key], i) })}
          className={iconButton}
          aria-label={`Quitar el filtro ${key === 'exclude' ? 'que excluye' : 'que exige'} ${termOf(i).slice(2)}`}
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </li>
    ))

  return (
    <section ref={sectionRef} aria-labelledby="explorer-title" className="flex flex-col gap-8 pt-10">
      <header className="flex flex-col gap-3 border-b border-line-strong pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow text-accent">{copy.eyebrow}</p>
          <h2 id="explorer-title" ref={headingRef} tabIndex={-1} className="font-display-tight mt-2 text-5xl outline-none sm:text-7xl">
            {copy.title}
          </h2>
        </div>
        <p className="max-w-md text-sm text-muted">{copy.description}</p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-7 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:self-start lg:overflow-y-auto lg:pr-2">
          <div className="flex flex-col gap-2">
            <label htmlFor={searchId} className="text-sm font-semibold">
              {copy.search}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input
                id={searchId}
                type="search"
                value={queryInput}
                maxLength={80}
                onChange={(e) => setQueryInput(e.target.value.slice(0, 80))}
                placeholder={copy.searchPlaceholder}
                autoComplete="off"
                spellCheck={false}
                className={field}
              />
            </div>
          </div>

          <PillGroup
            legend={copy.category}
            options={SEGMENTS.map((s) => ({ value: s, label: segmentLabels[s] }))}
            selected={filter.segments}
            onToggle={(s) => update({ segments: toggled(filter.segments, s) })}
          />
          <div className="flex flex-col gap-2">
            <PillGroup
              legend={copy.tier}
              options={TIERS.map((t) => ({ value: t, label: tierLabels[t].symbol, srLabel: tierLabels[t].label }))}
              selected={filter.tiers}
              onToggle={(t) => update({ tiers: toggled(filter.tiers, t) })}
            />
            <p className="text-xs text-muted">Orientativo por casa: no es un precio.</p>
          </div>
          <PillGroup
            legend={copy.accords}
            options={ACCORD_KEYS.map((a) => ({ value: String(termIndex.get(`a:${a}`) ?? -1), label: accordLabel(a) })).filter((o) => o.value !== '-1')}
            selected={new Set([...filter.accords].map(String))}
            onToggle={(v) => update({ accords: toggled(filter.accords, Number(v)) })}
          />

          <div className="flex flex-col gap-3">
            <Combobox
              label={
                <span className="flex items-center gap-1.5">
                  <Plus className="size-4" aria-hidden /> {copy.include}
                </span>
              }
              placeholder="Ej.: vanilla, oud, bergamot…"
              getOptions={noteOptions(filter.include)}
              onSelect={(term) => toggleNote('include', term)}
              activeLabel="Quitar"
              inactiveLabel="Incluir"
            />
            {filter.include.size > 0 && <ul className="flex flex-wrap gap-2" aria-label="Notas que debe tener">{chosenNotes('include')}</ul>}
          </div>
          <div className="flex flex-col gap-3">
            <Combobox
              label={
                <span className="flex items-center gap-1.5">
                  <Ban className="size-4" aria-hidden /> {copy.exclude}
                </span>
              }
              placeholder="Ej.: patchouli, oud…"
              getOptions={noteOptions(filter.exclude)}
              onSelect={(term) => toggleNote('exclude', term)}
              activeLabel="Quitar"
              inactiveLabel="Excluir"
            />
            {filter.exclude.size > 0 && <ul className="flex flex-wrap gap-2" aria-label="Notas excluidas">{chosenNotes('exclude')}</ul>}
            <p className="text-xs text-muted">Las notas van en inglés, como en la fuente.</p>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted tabular-nums" role="status" aria-live="polite">
              {total > 0
                ? `Mostrando ${from}–${to} de ${count(total)} fragancias${pageCount > 1 ? ` · página ${current} de ${pageCount}` : ''}`
                : copy.empty}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {!isFilterEmpty(filter) || queryInput ? (
                <button type="button" onClick={clearAll} className={pillQuiet}>
                  <X className="size-4" aria-hidden /> {copy.clear}
                </button>
              ) : null}
              <label htmlFor={sortId} className="text-sm text-muted">
                {copy.sort}
              </label>
              <select
                id={sortId}
                value={filter.sort}
                onChange={(e) => update({ sort: e.target.value as ExploreSort })}
                className="min-h-11 cursor-pointer rounded-full border border-line-strong bg-surface px-4 text-sm"
              >
                {(Object.keys(copy.sorts) as ExploreSort[]).map((k) => (
                  <option key={k} value={k}>
                    {copy.sorts[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {filter.sort === 'relevance' && <p className="-mt-3 text-xs text-muted">{copy.relevanceNote(affinity.size > 0)}</p>}

          {total > 0 && (
            <>
              <ol start={from} className="grid gap-5 sm:grid-cols-2 2xl:grid-cols-3" aria-label={`Fragancias ${from} a ${to}`}>
                {visible.map((p, n) => (
                  <li key={p.id} className="min-w-0">
                    <CatalogCard
                      perfume={p}
                      rank={from + n}
                      ctx={contexts.get(p.id)}
                      metrics={metrics.get(p.id)}
                      ratingScale={props.ratingScale}
                      owned={props.ownedIds.has(p.id)}
                      pinned={pinned.has(p.id)}
                      onOpen={props.onOpen}
                      onTogglePin={props.onTogglePin}
                    />
                  </li>
                ))}
              </ol>
              <Pagination page={current} pageCount={pageCount} onChange={goTo} label="Paginación del explorador" />
            </>
          )}
        </div>
      </div>
    </section>
  )
}

