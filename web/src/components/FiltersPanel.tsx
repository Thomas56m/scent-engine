import { useCallback, useMemo } from 'react'
import { Ban, Flower2, Leaf, Moon, Snowflake, Sun, SunMedium, X } from 'lucide-react'
import {
  SEASON_LABELS,
  SEASONS,
  STYLE_LABELS,
  STYLES,
  TIME_LABELS,
  TIMES,
  vocabLabel,
  type SeasonId,
  type TimeId,
} from '../lib/context'
import { noveltyThreshold } from '../lib/engine'
import { MAX_BLACKLIST, type Preferences } from '../lib/prefs'
import type { Perfume } from '../lib/schema'
import { normalize, search, type SearchEntry } from '../lib/search'
import { ChoiceGroup } from './ChoiceGroup'
import { Combobox, type ComboboxOption } from './Combobox'
import { iconButton, panel } from './ui'

interface Props {
  prefs: Preferences
  onChange: (patch: Partial<Preferences>) => void
  vocab: readonly string[]
  perfumes: readonly Perfume[]
}

const SEASON_ICONS = { winter: Snowflake, autumn: Leaf, spring: Flower2, summer: Sun } satisfies Record<SeasonId, unknown>
const TIME_ICONS = { day: SunMedium, night: Moon } satisfies Record<TimeId, unknown>

function noveltyText(v: number): string {
  if (v < 0.25) return 'Baja: acepta perfumes parecidos a los que ya tienes.'
  if (v < 0.65) return 'Media: descarta casi-duplicados y penaliza lo muy parecido.'
  return 'Alta: prioriza perfumes claramente distintos a tu colección.'
}

function gemsText(v: number): string {
  if (v < 0.4) return 'Favorece clásicos muy votados.'
  if (v <= 0.6) return 'Equilibrio entre clásicos y perfumes menos conocidos.'
  return 'Favorece joyas ocultas con pocos votos.'
}

export function FiltersPanel({ prefs, onChange, vocab, perfumes }: Props) {
  // Frecuencia de cada nota/acorde: las más comunes salen primero en el autocompletado.
  const index = useMemo(() => {
    const freq = new Array<number>(vocab.length).fill(0)
    for (const p of perfumes) for (const i of p.v.i) freq[i] = (freq[i] ?? 0) + 1
    return vocab.map(
      (term, i): SearchEntry<string> => ({
        item: term,
        primary: normalize(term.slice(2)),
        haystack: normalize(`${vocabLabel(term)} ${term.slice(2)}`),
        weight: (term.startsWith('a:') ? 1e6 : 0) + (freq[i] ?? 0),
      }),
    )
  }, [vocab, perfumes])

  const blacklist = useMemo(() => new Set(prefs.blacklist), [prefs.blacklist])
  const full = prefs.blacklist.length >= MAX_BLACKLIST

  const getOptions = useCallback(
    (q: string): ComboboxOption[] =>
      search(index, q).map((term) => ({ key: term, primary: vocabLabel(term), active: blacklist.has(term) })),
    [index, blacklist],
  )

  const toggleTerm = (term: string) => {
    if (blacklist.has(term)) onChange({ blacklist: prefs.blacklist.filter((t) => t !== term) })
    else if (!full) onChange({ blacklist: [...prefs.blacklist, term] })
  }

  return (
    <section aria-labelledby="filters-title" className={`${panel} flex flex-col gap-8 p-6 sm:p-8`}>
      <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow text-accent">III. Contexto</p>
          <h2 id="filters-title" className="font-display-tight mt-2 text-4xl sm:text-5xl">
            Afinar la búsqueda
          </h2>
        </div>
        <p className="max-w-md text-sm text-muted">
          Clima, momento del día y estilo no vienen de la fuente: son estimaciones calculadas a partir de los acordes
          principales de cada perfume.
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="flex flex-col gap-7">
          <ChoiceGroup
            legend="Estación o clima"
            note="(estimado)"
            value={prefs.season}
            onChange={(season) => onChange({ season })}
            choices={SEASONS.map((id) => ({ value: id, label: SEASON_LABELS[id], icon: SEASON_ICONS[id] }))}
          />
          <ChoiceGroup
            legend="Momento del día"
            note="(estimado)"
            value={prefs.time}
            onChange={(time) => onChange({ time })}
            choices={TIMES.map((id) => ({ value: id, label: TIME_LABELS[id], icon: TIME_ICONS[id] }))}
          />
        </div>

        <div className="flex flex-col gap-7">
          <ChoiceGroup
            legend="Perfil o estilo"
            note="(estimado)"
            value={prefs.style}
            onChange={(style) => onChange({ style })}
            choices={STYLES.map((id) => ({ value: id, label: STYLE_LABELS[id] }))}
          />
          <div className="flex flex-col gap-3">
            <Combobox
              label={
                <span className="flex items-center gap-1.5">
                  <Ban className="size-4" aria-hidden /> Lista negra: notas o acordes que no quieres
                </span>
              }
              hint="Las notas aparecen con su nombre original en inglés, como en la fuente."
              placeholder="Ej.: oud, vanilla, patchouli, dulce…"
              getOptions={getOptions}
              onSelect={toggleTerm}
              activeLabel="Quitar"
              inactiveLabel={full ? 'Límite' : 'Excluir'}
            />
            {prefs.blacklist.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label={`Notas y acordes excluidos (${prefs.blacklist.length})`}>
                {prefs.blacklist.map((term) => (
                  <li key={term} className="flex items-center gap-1 rounded-full border border-danger py-1 pr-1 pl-4 text-sm text-danger">
                    {vocabLabel(term)}
                    <button
                      type="button"
                      onClick={() => toggleTerm(term)}
                      className={iconButton}
                      aria-label={`Volver a permitir ${vocabLabel(term)}`}
                    >
                      <X className="size-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-7">
          <label className="flex flex-col gap-2">
            <span className="flex justify-between text-sm font-semibold">
              Nivel de novedad <span className="font-display text-2xl leading-none tabular-nums">{Math.round(prefs.novelty * 100)}</span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(prefs.novelty * 100)}
              onChange={(e) => onChange({ novelty: Number(e.target.value) / 100 })}
              aria-valuetext={noveltyText(prefs.novelty)}
              className="h-11 w-full cursor-pointer accent-accent"
            />
            <span className="text-sm text-muted">
              {noveltyText(prefs.novelty)} Umbral de coseno: {noveltyThreshold(prefs.novelty).toFixed(2)}.
            </span>
          </label>
          <label className="flex flex-col gap-2">
            <span className="flex justify-between text-sm font-semibold">
              <span>Clásicos</span>
              <span>Joyas ocultas</span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(prefs.hiddenGems * 100)}
              onChange={(e) => onChange({ hiddenGems: Number(e.target.value) / 100 })}
              aria-label="Balance entre clásicos y joyas ocultas"
              aria-valuetext={gemsText(prefs.hiddenGems)}
              className="h-11 w-full cursor-pointer accent-accent"
            />
            <span className="text-sm text-muted">{gemsText(prefs.hiddenGems)} Popularidad en escala logarítmica.</span>
          </label>
        </div>
      </div>
    </section>
  )
}
