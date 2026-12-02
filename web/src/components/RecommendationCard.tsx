import { memo } from 'react'
import { Eye, Gem, Moon, SunMedium } from 'lucide-react'
import { metricCopy, origins, results, showcase } from '../config/siteConfig'
import { SEASON_LABELS, type ContextProfile } from '../lib/context'
import type { Recommendation } from '../lib/engine'
import { count, percent } from '../lib/format'
import type { PerfumeMetrics } from '../lib/metrics'
import { TIER_LABELS, TIERS, type Pyramid } from '../lib/pyramid'
import { TierGlyph } from './Art'
import { CardActions, PerfumeChips } from './PerfumeMeta'

const NOTES_PER_TIER = 4

interface Props {
  rec: Recommendation
  rank: number
  ctx: ContextProfile | undefined
  pyramid: Pyramid
  metrics: PerfumeMetrics | undefined
  ratingScale: number
  hasCollection: boolean
  /** Este perfume es el que se ve ahora en el frasco 3D. */
  shown: boolean
  pinned: boolean
  onShow: (id: string, returnTo: string) => void
  onOpen: (id: string, returnTo: string) => void
  onTogglePin: (id: string) => boolean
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
export const RecommendationCard = memo(function RecommendationCard({
  rec,
  rank,
  ctx,
  pyramid,
  metrics,
  ratingScale,
  hasCollection,
  shown,
  pinned,
  onShow,
  onOpen,
  onTogglePin,
}: Props) {
  const p = rec.perfume
  const titleId = `rec-${p.id}`
  const details = [p.concentration, p.year].filter(Boolean).join(' · ')
  const novelty = rec.nearest ? 1 - rec.nearest.similarity : null
  const buttonId = `show-${p.id}`

  return (
    <article
      aria-labelledby={titleId}
      className="group animate-rise flex h-full flex-col gap-5 rounded-[1.75rem] border border-line bg-surface p-6 transition-[transform,border-color,box-shadow] duration-300 ease-out-soft motion-safe:hover:-translate-y-1 hover:border-line-strong hover:shadow-[0_24px_60px_-30px_var(--se-glow)] focus-within:border-line-strong"
    >
      <header className="flex items-start justify-between gap-4">
        <span className="font-display-tight text-5xl text-accent tabular-nums" aria-hidden>
          {String(rank).padStart(2, '0')}
        </span>
        <div className="text-right">
          {p.origin === 'supplement' ? (
            <>
              <p className="text-sm font-semibold">{origins.supplement}</p>
              <p className="mt-1 max-w-[12rem] text-xs text-muted">{origins.supplementDetail}</p>
            </>
          ) : p.rating !== null ? (
            <p className="font-display text-3xl leading-none tabular-nums">
              {p.rating.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
              <span className="text-base text-muted">/{ratingScale}</span>
            </p>
          ) : (
            <p className="text-sm text-muted">Sin calificación</p>
          )}
          {p.origin !== 'supplement' && (
            <p className="mt-1 text-xs text-muted">
              Comunidad Parfumo · {count(p.votes)} votos
            </p>
          )}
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

      <PerfumeChips perfume={p} metrics={metrics} />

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
        {rec.accordAffinity !== null && (
          <Score label={metricCopy.accordAffinity.label} value={rec.accordAffinity} hint="solo acordes" />
        )}
        {novelty !== null && <Score label="Novedad" value={novelty} hint="frente a lo que ya tienes" />}
        {rec.contextFit !== null && <Score label="Encaje" value={rec.contextFit} hint="con tu contexto (estimado)" />}
        {metrics && metrics.massAppeal.value !== null && (
          <Score label={metricCopy.massAppeal.label} value={metrics.massAppeal.value} hint="estimado" />
        )}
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
          {p.origin === 'parfumo' && p.votes < results.fewVotes && (
            <li className="flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 font-semibold">
              <Gem className="size-3" aria-hidden /> Poco conocido
            </li>
          )}
        </ul>
      )}

      <button
        id={buttonId}
        type="button"
        onClick={() => onShow(p.id, buttonId)}
        aria-pressed={shown}
        aria-label={`${showcase.viewInBottle}: ${p.name}, de ${p.brand}`}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line-strong px-4 text-sm font-semibold transition-colors hover:border-ink aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent"
      >
        <Eye className="size-4" aria-hidden />
        {shown ? showcase.viewingInBottle : showcase.viewInBottle}
      </button>
      <CardActions perfume={p} pinned={pinned} onOpen={onOpen} onTogglePin={onTogglePin} />

      {rec.nearest && (
        <p className="text-xs text-muted">
          Lo más parecido en tu colección: <span className="text-ink">{rec.nearest.perfume.name}</span> (
          {percent(rec.nearest.similarity)} de similitud)
        </p>
      )}
    </article>
  )
})
