import { Gem, Info, Moon, Sparkles, SunMedium } from 'lucide-react'
import { SEASON_LABELS, type ContextIndex } from '../lib/context'
import type { Recommendation } from '../lib/engine'
import { count, percent, perfumeLabel } from '../lib/format'

interface Props {
  items: readonly Recommendation[]
  contexts: ContextIndex
  ratingScale: number
  hasCollection: boolean
  hasContext: boolean
  onOpenLegal: () => void
}

/** Umbral orientativo: el pipeline exige ≥ 30 votos; la mediana del dataset ronda 84. */
const FEW_VOTES = 100

export function Recommendations({ items, contexts, ratingScale, hasCollection, hasContext, onOpenLegal }: Props) {
  return (
    <section aria-labelledby="recs-title" className="flex flex-col gap-3">
      <h2 id="recs-title" className="flex items-center gap-2 text-lg font-semibold">
        <Sparkles className="size-5 text-amber-600" aria-hidden /> Recomendados para ti
      </h2>
      <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          Sugerencias estadísticas y orientativas, sin relación comercial con las marcas. Antes de comprar, prueba una
          muestra o decant en tu piel: cualquier perfume puede causar irritación o alergias.{' '}
          <button type="button" onClick={onOpenLegal} className="underline">
            Más información
          </button>
        </span>
      </p>

      {!hasCollection && !hasContext ? (
        <p className="text-sm text-stone-500">Añade perfumes a tu colección o elige un clima, momento o estilo.</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-stone-500">
          Ningún perfume cumple todos los filtros. Prueba a bajar el nivel de novedad o a quitar notas de la lista negra.
        </p>
      ) : (
        <ol className="flex flex-col gap-2">
          {items.map((r, n) => {
            const ctx = contexts.get(r.perfume.id)
            const p = r.perfume
            return (
              <li key={p.id} className="flex flex-col gap-2 rounded-xl border border-stone-200 bg-white px-4 py-3 dark:border-stone-800 dark:bg-stone-900">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">
                      <span className="mr-1.5 text-stone-400 tabular-nums">{n + 1}.</span>
                      {perfumeLabel(p)}
                    </p>
                    <p className="text-sm text-stone-500">{p.brand}</p>
                  </div>
                  <div className="shrink-0 text-right text-sm tabular-nums">
                    {hasCollection && <p>{percent(r.affinity)} afinidad</p>}
                    {r.contextFit !== null && <p className="text-stone-500">{percent(r.contextFit)} contexto</p>}
                  </div>
                </div>

                {ctx && (
                  <ul className="flex flex-wrap gap-1.5 text-xs" aria-label="Características estimadas">
                    {ctx.accords.slice(0, 3).map((a) => (
                      <li key={a} className="rounded-full bg-stone-100 px-2 py-0.5 dark:bg-stone-800">
                        {a}
                      </li>
                    ))}
                    {ctx.seasons.map((s) => (
                      <li key={s} className="rounded-full border border-stone-200 px-2 py-0.5 text-stone-600 dark:border-stone-700 dark:text-stone-400">
                        {SEASON_LABELS[s]}
                      </li>
                    ))}
                    {ctx.times.map((t) => (
                      <li key={t} className="flex items-center gap-1 rounded-full border border-stone-200 px-2 py-0.5 text-stone-600 dark:border-stone-700 dark:text-stone-400">
                        {t === 'day' ? <SunMedium className="size-3" aria-hidden /> : <Moon className="size-3" aria-hidden />}
                        {t === 'day' ? 'Día' : 'Noche'}
                      </li>
                    ))}
                    {p.votes < FEW_VOTES && (
                      <li className="flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-violet-800 dark:bg-violet-950 dark:text-violet-300">
                        <Gem className="size-3" aria-hidden /> Poco conocido
                      </li>
                    )}
                  </ul>
                )}

                <p className="text-xs text-stone-500">
                  {p.rating !== null && (
                    <>
                      {p.rating.toLocaleString('es-CO')}/{ratingScale} en Parfumo ·{' '}
                    </>
                  )}
                  {count(p.votes)} votos
                  {r.nearest && (
                    <>
                      {' '}
                      · Más parecido en tu colección: {r.nearest.perfume.name} ({percent(r.nearest.similarity)})
                    </>
                  )}
                </p>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
