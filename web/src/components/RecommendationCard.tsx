import { memo } from 'react'
import { Gem, Moon, SunMedium } from 'lucide-react'
import { SEASON_LABELS, type ContextProfile } from '../lib/context'
import type { Recommendation } from '../lib/engine'
import { count, percent } from '../lib/format'
import { TIER_LABELS, TIERS, type Pyramid } from '../lib/pyramid'
import { TierGlyph } from './Art'

/** Umbral orientativo: el pipeline exige ≥ 30 votos; la mediana del dataset ronda 84. */
const FEW_VOTES = 100
const NOTES_PER_TIER = 4

interface Props {
  rec: Recommendation
  rank: number
  ctx: ContextProfile | undefined
  pyramid: Pyramid
  ratingScale: number
  hasCollection: boolean
}

function Score({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-semibold">{label}</span>
        <span className="text-muted">{hint}</span>
      </dt>
      <dd className="flex items-center gap-2">
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken" aria-hidden>
          <span
            className="block h-full origin-left rounded-full bg-accent transition-transform duration-500 ease-out-soft"
            style={{ transform: `scaleX(${Math.min(1, Math.max(0, value))})` }}
          />
        </span>
        <span className="w-12 text-right text-sm font-semibold tabular-nums">{percent(value)}</span>
      </dd>
    </div>
  )
}

/** Ficha editorial de una recomendación. */
export const RecommendationCard = memo(function RecommendationCard({ rec, rank, ctx, pyramid, ratingScale, hasCollection }: Props) {
  const p = rec.perfume
  const titleId = `rec-${p.id}`
  const details = [p.concentration, p.year].filter(Boolean).join(' · ')
  const novelty = rec.nearest ? 1 - rec.nearest.similarity : null

  return (
    <article
      aria-labelledby={titleId}
      className="group animate-rise flex h-full flex-col gap-5 rounded-[1.75rem] border border-line bg-surface p-6 transition-[transform,border-color,box-shadow] duration-300 ease-out-soft motion-safe:hover:-translate-y-1 hover:border-line-strong hover:shadow-[0_18px_40px_-24px_rgb(22_18_15/0.45)] focus-within:border-line-strong"
    >
      <header className="flex items-start justify-between gap-4">
        <span className="font-display-tight text-5xl text-accent tabular-nums" aria-hidden>
          {String(rank).padStart(2, '0')}
        </span>
        <div className="text-right">
          {p.rating !== null ? (
            <p className="font-display text-3xl leading-none tabular-nums">
              {p.rating.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
              <span className="text-base text-muted">/{ratingScale}</span>
            </p>
          ) : (
            <p className="text-sm text-muted">Sin calificación</p>
          )}
          <p className="mt-1 text-xs text-muted">
            Comunidad Parfumo · {count(p.votes)} votos
          </p>
        </div>
      </header>

      <div>
        <p className="eyebrow text-muted">
          <span className="sr-only">Puesto {rank}. Marca: </span>
          {p.brand}
        </p>
        <h3 id={titleId} className="mt-1.5 font-display text-2xl leading-tight text-balance">
          {p.name}
        </h3>
        {details && <p className="mt-1 text-sm text-muted">{details}</p>}
      </div>

      {ctx && ctx.accords.length > 0 && (
        <div>
          <h4 className="sr-only">Acordes principales</h4>
          <ol className="flex flex-wrap gap-1.5" aria-label="Acordes principales, de mayor a menor peso">
            {ctx.accords.slice(0, 3).map((a, n) => (
              <li
                key={a}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${n === 0 ? 'bg-ink text-canvas' : 'bg-accent-soft text-ink'}`}
              >
                {a}
              </li>
            ))}
          </ol>
        </div>
      )}

      <div>
        <h4 className="eyebrow mb-2 text-muted">Pirámide olfativa</h4>
        <dl className="flex flex-col gap-1.5 text-sm">
          {TIERS.map((tier) => {
            const notes = pyramid[tier]
            const shown = notes.slice(0, NOTES_PER_TIER)
            const extra = notes.length - shown.length
            return (
              <div key={tier} className="grid grid-cols-[6.25rem_1fr] items-baseline gap-2">
                <dt className="flex items-center gap-1.5 font-semibold">
                  <TierGlyph tier={tier} className="h-3 w-3.5 shrink-0 translate-y-px" />
                  {TIER_LABELS[tier]}
                </dt>
                <dd className="text-muted">
                  {shown.length === 0 ? 'Sin datos' : shown.join(', ')}
                  {extra > 0 && <span> y {extra} más</span>}
                </dd>
              </div>
            )
          })}
        </dl>
      </div>

      <dl className="mt-auto flex flex-col gap-3 border-t border-line pt-4">
        {hasCollection && <Score label="Similitud" value={rec.affinity} hint="con tu colección" />}
        {novelty !== null && <Score label="Novedad" value={novelty} hint="frente a lo que ya tienes" />}
        {rec.contextFit !== null && <Score label="Encaje" value={rec.contextFit} hint="con tu contexto (estimado)" />}
      </dl>

      {ctx && (
        <ul className="flex flex-wrap items-center gap-1.5 text-xs" aria-label="Uso estimado a partir de los acordes">
          <li className="pr-0.5 text-muted">Uso estimado:</li>
          {ctx.seasons.map((s) => (
            <li key={s} className="rounded-full border border-line-strong px-2.5 py-0.5">
              {SEASON_LABELS[s]}
            </li>
          ))}
          {ctx.times.map((t) => (
            <li key={t} className="flex items-center gap-1 rounded-full border border-line-strong px-2.5 py-0.5">
              {t === 'day' ? <SunMedium className="size-3" aria-hidden /> : <Moon className="size-3" aria-hidden />}
              {t === 'day' ? 'Día' : 'Noche'}
            </li>
          ))}
          {p.votes < FEW_VOTES && (
            <li className="flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 font-semibold">
              <Gem className="size-3" aria-hidden /> Poco conocido
            </li>
          )}
        </ul>
      )}

      {rec.nearest && (
        <p className="text-xs text-muted">
          Lo más parecido en tu colección: <span className="text-ink">{rec.nearest.perfume.name}</span> (
          {percent(rec.nearest.similarity)} de similitud)
        </p>
      )}
    </article>
  )
})
