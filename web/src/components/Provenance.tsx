import { CircleCheck, CircleDashed, Sigma } from 'lucide-react'
import { provenanceLabels } from '../config/siteConfig'
import { percent } from '../lib/format'
import type { Provenance } from '../lib/metrics'

const ICONS = { observed: CircleCheck, estimated: Sigma, insufficient_data: CircleDashed } as const

/** Procedencia de un dato: icono + texto (nunca solo color). */
export function ProvenanceBadge({ provenance, className = '' }: { provenance: Provenance; className?: string }) {
  const Icon = ICONS[provenance]
  const copy = provenanceLabels[provenance]
  return (
    <span className={`inline-flex items-center gap-1 text-xs text-muted ${className}`} title={copy.long}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {copy.short}
    </span>
  )
}

interface MetricRowProps {
  label: string
  hint?: string
  /** Valor en [0, 1] para la barra; null = sin datos. */
  value: number | null
  provenance: Provenance
  /** Texto en lugar del porcentaje («Moderada»…). */
  valueText?: string | null
}

/** Fila de métrica: etiqueta, barra, valor en texto y procedencia. */
export function MetricRow({ label, hint, value, provenance, valueText }: MetricRowProps) {
  // Sin valor, la insignia de procedencia ya dice «Sin datos»: aquí basta un guion.
  return (
    <div className="flex flex-col gap-1.5">
      <dt className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className="text-sm font-semibold">{label}</span>
        <ProvenanceBadge provenance={provenance} />
      </dt>
      <dd className="flex flex-col gap-1">
        <span className="flex items-center gap-3">
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken" aria-hidden>
            <span
              className={`block h-full origin-left rounded-full transition-transform duration-500 ease-out-soft ${provenance === 'observed' ? 'bg-accent' : 'bg-line-strong'}`}
              style={{ transform: `scaleX(${value === null ? 0 : Math.min(1, Math.max(0, value))})` }}
            />
          </span>
          <span className="min-w-[5.5rem] text-right text-sm font-semibold tabular-nums">
            {value === null ? <span aria-hidden>—</span> : (valueText ?? percent(value))}
          </span>
        </span>
        {hint && <span className="text-xs text-muted">{hint}</span>}
      </dd>
    </div>
  )
}
