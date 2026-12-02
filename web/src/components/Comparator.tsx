import { useMemo } from 'react'
import { Eye } from 'lucide-react'
import { averageAccords, moodOfAccord, PALETTE } from '../config/olfactoryPalette'
import { origins, results, sections, showcase } from '../config/siteConfig'
import type { AccordWeight, ContextIndex, ContextProfile } from '../lib/context'
import type { Recommendation } from '../lib/engine'
import { count, percent } from '../lib/format'
import { pyramidOf, TIER_LABELS, TIERS, type Pyramid } from '../lib/pyramid'
import type { Perfume, PerfumeDb } from '../lib/schema'
import type { BottleSelection } from '../hooks/useBottleTone'

const MAX_ACCORD_ROWS = 7
const NOTES_PER_TIER = 3

interface Column {
  key: 'profile' | 'best' | 'gem'
  eyebrow: string
  title: string
  subtitle: string
  accords: readonly AccordWeight[]
  pyramid: Pyramid | null
  similarity: number | null
  novelty: number | null
  rating: string
  selection: Exclude<BottleSelection, null>
}

interface Props {
  owned: readonly Perfume[]
  ownedProfiles: readonly ContextProfile[]
  recommendations: readonly Recommendation[]
  contexts: ContextIndex
  db: Pick<PerfumeDb, 'vocab' | 'weights' | 'weightScale' | 'ratingScale'>
  selection: BottleSelection
  onShow: (selection: Exclude<BottleSelection, null>) => void
}

function ratingText(r: number | null, votes: number, scale: number): string {
  if (r === null) return 'Sin calificación'
  return `${r.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}/${scale} · ${count(votes)} votos`
}

/** Notas más repetidas por capa en la colección. */
function profilePyramid(pyramids: readonly Pyramid[]): Pyramid {
  const out: Pyramid = { top: [], heart: [], base: [] }
  for (const tier of TIERS) {
    const freq = new Map<string, number>()
    for (const p of pyramids) for (const note of p[tier]) freq.set(note, (freq.get(note) ?? 0) + 1)
    out[tier] = [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([note]) => note)
  }
  return out
}

function Bar({ value, accordKey }: { value: number; accordKey: string }) {
  const mood = moodOfAccord(accordKey)
  const color = mood ? PALETTE[mood].glow : 'var(--se-accent)'
  return (
    <span className="flex items-center gap-3">
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken" aria-hidden>
        <span
          className="block h-full origin-left rounded-full transition-transform duration-700 ease-out-soft"
          style={{ transform: `scaleX(${Math.min(1, Math.max(0, value))})`, backgroundColor: color, boxShadow: `0 0 14px ${color}` }}
        />
      </span>
      <span className="w-12 text-right text-sm tabular-nums">{value > 0 ? percent(value) : '—'}</span>
    </span>
  )
}

/** Comparador lado a lado: tu perfil, la mejor coincidencia y la mejor joya oculta. */
export function Comparator({ owned, ownedProfiles, recommendations, contexts, db, selection, onShow }: Props) {
  const columns = useMemo((): Column[] => {
    const cols: Column[] = []
    if (owned.length > 0) {
      const ratings = owned.map((p) => p.rating).filter((r): r is number => r !== null)
      const mean = ratings.length > 0 ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null
      cols.push({
        key: 'profile',
        eyebrow: 'Tu perfil actual',
        title: owned.length === 1 ? '1 perfume' : `${owned.length} perfumes`,
        subtitle: 'Promedio de tu colección',
        accords: averageAccords(ownedProfiles.map((p) => p.accordWeights)),
        pyramid: profilePyramid(owned.map((p) => pyramidOf(p, db))),
        similarity: null,
        novelty: null,
        rating: mean === null ? 'Sin calificación' : `${mean.toLocaleString('es-CO', { maximumFractionDigits: 1 })}/${db.ratingScale} de media`,
        selection: { kind: 'profile', returnTo: 'cmp-btn-profile' },
      })
    }
    const fromRec = (key: 'best' | 'gem', eyebrow: string, rec: Recommendation): Column => ({
      key,
      eyebrow,
      title: rec.perfume.name,
      subtitle: rec.perfume.brand,
      accords: contexts.get(rec.perfume.id)?.accordWeights ?? [],
      pyramid: pyramidOf(rec.perfume, db),
      similarity: owned.length > 0 ? rec.affinity : null,
      novelty: rec.nearest ? 1 - rec.nearest.similarity : null,
      rating:
        rec.perfume.origin === 'supplement'
          ? `${origins.supplement} · sin votos de Parfumo`
          : ratingText(rec.perfume.rating, rec.perfume.votes, db.ratingScale),
      selection: { kind: 'perfume', id: rec.perfume.id, returnTo: `cmp-btn-${key}` },
    })
    const best = recommendations[0]
    if (best) cols.push(fromRec('best', 'Mejor coincidencia', best))
    // Joya oculta: pocos votos en Parfumo. Un suplemento curado no cuenta: no tiene votos, no es «poco conocido».
    const gem = recommendations.find((r) => r !== best && r.perfume.origin === 'parfumo' && r.perfume.votes < results.fewVotes)
    if (gem) cols.push(fromRec('gem', 'Joya oculta', gem))
    return cols
  }, [owned, ownedProfiles, recommendations, contexts, db])

  const accordRows = useMemo(() => {
    const keys = new Map<string, string>()
    for (const col of columns) {
      for (const a of col.accords.slice(0, col.key === 'profile' ? 4 : 3)) keys.set(a.key, a.label)
    }
    const valueOf = (col: Column, key: string) => col.accords.find((a) => a.key === key)?.s ?? 0
    return [...keys.entries()]
      .map(([key, label]) => ({ key, label, values: columns.map((c) => valueOf(c, key)) }))
      .sort((a, b) => Math.max(...b.values) - Math.max(...a.values))
      .slice(0, MAX_ACCORD_ROWS)
  }, [columns])

  const isShown = (col: Column) =>
    selection !== null &&
    selection.kind === col.selection.kind &&
    (selection.kind === 'profile' || (col.selection.kind === 'perfume' && selection.id === col.selection.id))

  return (
    <section id="comparador" aria-labelledby="compare-title" className="flex flex-col gap-6">
      <header className="flex flex-col gap-3 border-b border-line-strong pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow text-accent">{sections.compare.eyebrow}</p>
          <h2 id="compare-title" className="font-display-tight mt-2 text-5xl sm:text-6xl">
            {sections.compare.title}
          </h2>
        </div>
        <p className="max-w-lg text-sm text-muted">{sections.compare.description}</p>
      </header>

      {columns.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-line-strong px-6 py-10 text-center text-muted">
          Añade perfumes a tu colección o elige un filtro y aquí verás la comparación.
        </p>
      ) : (
        <div
          role="region"
          aria-label="Tabla comparativa (se puede desplazar en horizontal)"
          tabIndex={0}
          className="overflow-x-auto rounded-[1.75rem] border border-line bg-surface"
        >
          <table className="w-full min-w-[44rem] table-fixed border-collapse text-left">
            <caption className="sr-only">
              Comparación de acordes, puntajes y pirámide olfativa entre {columns.map((c) => c.eyebrow.toLowerCase()).join(', ')}
            </caption>
            <colgroup>
              <col className="w-40" />
              {columns.map((c) => (
                <col key={c.key} />
              ))}
            </colgroup>
            <thead>
              <tr className="align-top">
                <td className="p-5" />
                {columns.map((c) => (
                  <th key={c.key} scope="col" className="border-l border-line p-5 font-normal">
                    <span className="eyebrow block text-accent">{c.eyebrow}</span>
                    <span className="mt-2 block font-display text-2xl leading-tight text-balance">{c.title}</span>
                    <span className="mt-1 block text-sm text-muted">{c.subtitle}</span>
                    <button
                      id={`cmp-btn-${c.key}`}
                      type="button"
                      onClick={() => onShow(c.selection)}
                      aria-pressed={isShown(c)}
                      aria-label={`${showcase.viewInBottle}: ${c.eyebrow}, ${c.title}`}
                      className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-full border border-line-strong px-4 text-xs font-semibold transition-colors hover:border-ink aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent"
                    >
                      <Eye className="size-4" aria-hidden />
                      {isShown(c) ? showcase.viewingInBottle : showcase.viewInBottle}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="text-sm">
              <tr>
                <th scope="rowgroup" colSpan={columns.length + 1} className="eyebrow border-t border-line px-5 pt-5 pb-2 text-left text-muted">
                  Acordes principales
                </th>
              </tr>
              {accordRows.map((row) => (
                <tr key={row.key}>
                  <th scope="row" className="px-5 py-2 font-semibold">
                    {row.label}
                  </th>
                  {row.values.map((v, n) => (
                    <td key={columns[n]?.key ?? n} className="border-l border-line px-5 py-2">
                      <Bar value={v} accordKey={row.key} />
                    </td>
                  ))}
                </tr>
              ))}

              <tr>
                <th scope="rowgroup" colSpan={columns.length + 1} className="eyebrow border-t border-line px-5 pt-5 pb-2 text-left text-muted">
                  Puntajes y comunidad
                </th>
              </tr>
              <tr>
                <th scope="row" className="px-5 py-2 font-semibold">
                  Similitud
                </th>
                {columns.map((c) => (
                  <td key={c.key} className="border-l border-line px-5 py-2 tabular-nums">
                    {c.similarity === null ? <span className="text-muted">—</span> : percent(c.similarity)}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row" className="px-5 py-2 font-semibold">
                  Novedad
                </th>
                {columns.map((c) => (
                  <td key={c.key} className="border-l border-line px-5 py-2 tabular-nums">
                    {c.novelty === null ? <span className="text-muted">—</span> : percent(c.novelty)}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row" className="px-5 py-2 font-semibold">
                  Comunidad Parfumo
                </th>
                {columns.map((c) => (
                  <td key={c.key} className="border-l border-line px-5 py-2 tabular-nums">
                    {c.rating}
                  </td>
                ))}
              </tr>

              <tr>
                <th scope="rowgroup" colSpan={columns.length + 1} className="eyebrow border-t border-line px-5 pt-5 pb-2 text-left text-muted">
                  Pirámide olfativa
                </th>
              </tr>
              {TIERS.map((tier) => (
                <tr key={tier} className="align-top">
                  <th scope="row" className="px-5 py-2 font-semibold">
                    {TIER_LABELS[tier]}
                  </th>
                  {columns.map((c) => {
                    const notes = c.pyramid?.[tier] ?? []
                    return (
                      <td key={c.key} className="border-l border-line px-5 py-2 text-muted">
                        {notes.length === 0 ? 'Sin datos' : notes.slice(0, NOTES_PER_TIER).join(', ')}
                      </td>
                    )
                  })}
                </tr>
              ))}
              <tr>
                <td colSpan={columns.length + 1} className="px-5 pt-3 pb-5 text-xs text-muted">
                  En tu perfil, las notas más repetidas de tu colección. Nombres de notas en inglés, como en la fuente.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
