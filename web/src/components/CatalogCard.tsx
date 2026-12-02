import { memo } from 'react'
import { origins } from '../config/siteConfig'
import type { ContextProfile } from '../lib/context'
import { count } from '../lib/format'
import type { PerfumeMetrics } from '../lib/metrics'
import type { Perfume } from '../lib/schema'
import { BottleSilhouette } from './BottleSilhouette'
import { CardActions, PerfumeChips } from './PerfumeMeta'

interface Props {
  perfume: Perfume
  rank: number
  ctx: ContextProfile | undefined
  metrics: PerfumeMetrics | undefined
  ratingScale: number
  owned: boolean
  pinned: boolean
  onOpen: (id: string, returnTo: string) => void
  onTogglePin: (id: string) => boolean
}

/** Tarjeta editorial del explorador del catálogo. */
export const CatalogCard = memo(function CatalogCard({ perfume: p, rank, ctx, metrics, ratingScale, owned, pinned, onOpen, onTogglePin }: Props) {
  const titleId = `cat-${p.id}`
  const details = [p.concentration, p.year].filter(Boolean).join(' · ')
  return (
    <article
      aria-labelledby={titleId}
      className="animate-rise flex h-full flex-col gap-4 rounded-[1.75rem] border border-line bg-surface p-5 transition-[border-color,transform] duration-300 ease-out-soft hover:border-line-strong focus-within:border-line-strong motion-safe:hover:-translate-y-0.5"
    >
      <div className="flex items-start gap-4">
        <BottleSilhouette segment={p.segment} accords={ctx?.accordWeights ?? []} label="" className="h-20 w-16 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow truncate text-muted">
            <span className="sr-only">Resultado {rank}. Marca: </span>
            {p.brand}
          </p>
          <h3 id={titleId} className="mt-1 font-display text-xl leading-tight text-balance">
            {p.name}
          </h3>
          {details && <p className="mt-0.5 text-sm text-muted">{details}</p>}
        </div>
      </div>

      <PerfumeChips perfume={p} metrics={metrics} />

      {ctx && ctx.accords.length > 0 && (
        <p className="text-sm text-muted">
          <span className="sr-only">Acordes principales: </span>
          {ctx.accords.slice(0, 3).join(' · ')}
        </p>
      )}

      <p className="mt-auto text-xs text-muted">
        {p.origin === 'supplement'
          ? `${origins.supplement} · sin votos de Parfumo`
          : p.rating !== null
            ? `${p.rating.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}/${ratingScale} · Comunidad Parfumo · ${count(p.votes)} votos`
            : 'Sin calificación'}
        {owned && ' · en tu colección'}
      </p>

      <CardActions perfume={p} pinned={pinned} onOpen={onOpen} onTogglePin={onTogglePin} />
    </article>
  )
})
