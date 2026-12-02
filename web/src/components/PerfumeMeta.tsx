import { PanelRightOpen, Pin, PinOff } from 'lucide-react'
import { comparatorCopy, detailCopy, metricCopy, segmentLabels, tierLabels } from '../config/siteConfig'
import type { PerfumeMetrics } from '../lib/metrics'
import type { Perfume } from '../lib/schema'

/** Segmento, posicionamiento ($) y aviso de datos parciales. El posicionamiento lleva su aclaración. */
export function PerfumeChips({ perfume, metrics }: { perfume: Perfume; metrics: PerfumeMetrics | undefined }) {
  const tier = perfume.tier ? tierLabels[perfume.tier] : null
  return (
    <ul className="flex flex-wrap gap-1.5 text-xs" aria-label="Segmento y posicionamiento orientativo">
      {perfume.segment && (
        <li className="rounded-full border border-line-strong px-2.5 py-0.5">
          {segmentLabels[perfume.segment]}
          {perfume.classBasis === 'heuristic' && <span className="text-muted"> (estimado)</span>}
        </li>
      )}
      {tier && (
        <li className="rounded-full border border-line-strong px-2.5 py-0.5" title="Posicionamiento orientativo por casa, no es un precio">
          <span aria-hidden className="font-semibold tabular-nums">
            {tier.symbol}
          </span>
          <span className="sr-only">Posicionamiento orientativo: {tier.label}</span>
        </li>
      )}
      {metrics?.pyramid.partial && <li className="rounded-full bg-sunken px-2.5 py-0.5 text-muted">{metricCopy.pyramid.partial}</li>}
      {metrics?.pyramid.provenance === 'insufficient_data' && (
        <li className="rounded-full bg-sunken px-2.5 py-0.5 text-muted">{metricCopy.pyramid.none}</li>
      )}
    </ul>
  )
}

interface ActionsProps {
  perfume: Perfume
  pinned: boolean
  onOpen: (id: string, returnTo: string) => void
  onTogglePin: (id: string) => boolean
}

/** «Ver detalle» y «Comparar». */
export function CardActions({ perfume: p, pinned, onOpen, onTogglePin }: ActionsProps) {
  const openId = `detail-${p.id}`
  return (
    <div className="flex flex-wrap gap-2">
      <button
        id={openId}
        type="button"
        onClick={() => onOpen(p.id, openId)}
        aria-haspopup="dialog"
        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-ink px-4 text-sm font-semibold text-canvas transition-colors hover:bg-accent hover:text-on-accent"
      >
        <PanelRightOpen className="size-4" aria-hidden /> {detailCopy.open}
        <span className="sr-only">
          {' '}
          de {p.name}, de {p.brand}
        </span>
      </button>
      <button
        type="button"
        onClick={() => onTogglePin(p.id)}
        aria-pressed={pinned}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line-strong px-4 text-sm font-semibold transition-colors hover:border-ink aria-pressed:border-accent aria-pressed:text-accent"
      >
        {pinned ? <PinOff className="size-4" aria-hidden /> : <Pin className="size-4" aria-hidden />}
        {pinned ? comparatorCopy.pinned : comparatorCopy.pin}
        <span className="sr-only">{comparatorCopy.pinSuffix(p.name)}</span>
      </button>
    </div>
  )
}
