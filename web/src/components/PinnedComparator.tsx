import type { ReactNode } from 'react'
import { PanelRightOpen, PinOff, Trash2 } from 'lucide-react'
import { moodOfAccord, PALETTE } from '../config/olfactoryPalette'
import { comparatorCopy, detailCopy, metricCopy, origins, positioning, segmentLabels, tierLabels } from '../config/siteConfig'
import type { ContextIndex } from '../lib/context'
import { count, percent } from '../lib/format'
import type { MetricsIndex, Provenance } from '../lib/metrics'
import { pyramidOf, TIER_LABELS, TIERS } from '../lib/pyramid'
import type { Perfume, PerfumeDb } from '../lib/schema'
import { BottleSilhouette } from './BottleSilhouette'
import { ProvenanceBadge } from './Provenance'
import { iconButton, pillQuiet } from './ui'

interface Props {
  pinned: readonly Perfume[]
  contexts: ContextIndex
  metrics: MetricsIndex
  db: Pick<PerfumeDb, 'vocab' | 'ratingScale'>
  onUnpin: (id: string) => void
  onClear: () => void
  onOpen: (id: string, returnTo: string) => void
}

const MAX_ACCORD_ROWS = 8

function Cell({ children, provenance }: { children: ReactNode; provenance?: Provenance }) {
  return (
    <td className="border-l border-line px-5 py-3 align-top">
      <span className="block">{children}</span>
      {provenance && <ProvenanceBadge provenance={provenance} className="mt-1" />}
    </td>
  )
}

function SectionRow({ title, span }: { title: string; span: number }) {
  return (
    <tr>
      <th scope="rowgroup" colSpan={span} className="eyebrow border-t border-line px-5 pt-5 pb-2 text-left text-muted">
        {title}
      </th>
    </tr>
  )
}

/** Comparador de hasta 3 fragancias fijadas desde cualquier parte de la app. */
export function PinnedComparator({ pinned, contexts, metrics, db, onUnpin, onClear, onOpen }: Props) {
  const span = pinned.length + 1
  const accordKeys = new Map<string, string>()
  for (const p of pinned) for (const a of contexts.get(p.id)?.accordWeights.slice(0, 5) ?? []) accordKeys.set(a.key, a.label)
  const accordRows = [...accordKeys.entries()].slice(0, MAX_ACCORD_ROWS)
  const pyramids = pinned.map((p) => pyramidOf(p, db))

  return (
    <section aria-labelledby="pinned-title" className="flex flex-col gap-6 pt-10">
      <header className="flex flex-col gap-3 border-b border-line-strong pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow text-accent">{comparatorCopy.eyebrow}</p>
          <h2 id="pinned-title" tabIndex={-1} className="font-display-tight mt-2 text-5xl outline-none sm:text-7xl">
            {comparatorCopy.title}
          </h2>
        </div>
        <div className="flex flex-col items-start gap-2 lg:items-end">
          <p className="max-w-md text-sm text-muted">{comparatorCopy.description}</p>
          <p className="text-sm tabular-nums" role="status" aria-live="polite">
            {pinned.length} de {comparatorCopy.max} fijadas
          </p>
        </div>
      </header>

      {pinned.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-line-strong px-6 py-10 text-center text-muted">{comparatorCopy.empty}</p>
      ) : (
        <>
          <div
            role="region"
            aria-label="Tabla comparativa de las fragancias fijadas (se puede desplazar en horizontal)"
            tabIndex={0}
            className="overflow-x-auto rounded-[1.75rem] border border-line bg-surface"
          >
            <table className="w-full min-w-[40rem] table-fixed border-collapse text-left text-sm">
              <caption className="sr-only">Comparación de {pinned.map((p) => p.name).join(', ')}</caption>
              <colgroup>
                <col className="w-44" />
                {pinned.map((p) => (
                  <col key={p.id} />
                ))}
              </colgroup>
              <thead>
                <tr className="align-top">
                  <td className="p-5" />
                  {pinned.map((p) => {
                    const openId = `cmp-open-${p.id}`
                    return (
                      <th key={p.id} scope="col" className="border-l border-line p-5 font-normal">
                        <BottleSilhouette segment={p.segment} accords={contexts.get(p.id)?.accordWeights ?? []} label="" className="mb-3 h-20 w-16" />
                        <span className="eyebrow block text-muted">{p.brand}</span>
                        <span className="mt-1 block font-display text-xl leading-tight text-balance">{p.name}</span>
                        <span className="mt-3 flex flex-wrap gap-1">
                          <button
                            id={openId}
                            type="button"
                            onClick={() => onOpen(p.id, openId)}
                            aria-haspopup="dialog"
                            aria-label={detailCopy.openLabel(p.name, p.brand)}
                            className={`${iconButton} size-10 border border-line-strong`}
                          >
                            <PanelRightOpen className="size-4" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => onUnpin(p.id)}
                            aria-label={comparatorCopy.unpinLabel(p.name)}
                            className={`${iconButton} size-10 border border-line-strong`}
                          >
                            <PinOff className="size-4" aria-hidden />
                          </button>
                        </span>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                <SectionRow title="Ficha" span={span} />
                <tr>
                  <th scope="row" className="px-5 py-3 font-semibold">
                    Segmento
                  </th>
                  {pinned.map((p) => (
                    <Cell key={p.id} provenance={p.classBasis === 'heuristic' && p.origin !== 'custom' ? 'estimated' : undefined}>
                      {p.segment ? segmentLabels[p.segment] : positioning.unknown}
                    </Cell>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className="px-5 py-3 font-semibold">
                    Posicionamiento
                    <span className="mt-1 block text-xs font-normal text-muted">Orientativo por casa, no es un precio</span>
                  </th>
                  {pinned.map((p) => (
                    <Cell key={p.id} provenance={p.tier ? metrics.get(p.id)?.positioning.provenance : undefined}>
                      {p.tier ? `${tierLabels[p.tier].symbol} · ${tierLabels[p.tier].label}` : positioning.unknown}
                    </Cell>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className="px-5 py-3 font-semibold">
                    Comunidad Parfumo
                  </th>
                  {pinned.map((p) => (
                    <Cell key={p.id}>
                      {p.origin === 'supplement'
                        ? origins.supplement
                        : p.origin === 'custom'
                          ? origins.custom
                          : p.rating === null
                            ? 'Sin calificación'
                            : `${p.rating.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}/${db.ratingScale} · ${count(p.votes)} votos`}
                    </Cell>
                  ))}
                </tr>

                <SectionRow title="Métricas" span={span} />
                {(
                  [
                    ['longevity', metricCopy.longevity.label],
                    ['sillage', metricCopy.sillage.label],
                    ['massAppeal', metricCopy.massAppeal.label],
                    ['confidence', metricCopy.confidence.label],
                  ] as const
                ).map(([key, label]) => (
                  <tr key={key}>
                    <th scope="row" className="px-5 py-3 font-semibold">
                      {label}
                    </th>
                    {pinned.map((p) => {
                      const m = metrics.get(p.id)
                      const metric = m?.[key]
                      const text =
                        !metric || metric.value === null
                          ? 'Sin datos'
                          : 'label' in metric && metric.label
                            ? metric.label
                            : percent(metric.value)
                      return (
                        <Cell key={p.id} provenance={metric?.provenance}>
                          <span className="tabular-nums">{text}</span>
                        </Cell>
                      )
                    })}
                  </tr>
                ))}

                {accordRows.length > 0 && <SectionRow title="Acordes principales" span={span} />}
                {accordRows.map(([key, label]) => {
                  const mood = moodOfAccord(key)
                  return (
                    <tr key={key}>
                      <th scope="row" className="px-5 py-2 font-semibold">
                        {label}
                      </th>
                      {pinned.map((p) => {
                        const s = contexts.get(p.id)?.accordWeights.find((a) => a.key === key)?.s ?? 0
                        return (
                          <td key={p.id} className="border-l border-line px-5 py-2">
                            <span className="flex items-center gap-2">
                              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken" aria-hidden>
                                <span
                                  className="block h-full origin-left rounded-full"
                                  style={{ transform: `scaleX(${s})`, backgroundColor: mood ? PALETTE[mood].glow : undefined }}
                                />
                              </span>
                              <span className="w-10 text-right text-xs text-muted tabular-nums">{s === 0 ? '—' : `${Math.round(s * 100)} %`}</span>
                            </span>
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}

                <SectionRow title="Pirámide olfativa" span={span} />
                {TIERS.map((tier) => (
                  <tr key={tier} className="align-top">
                    <th scope="row" className="px-5 py-2 font-semibold">
                      {TIER_LABELS[tier]}
                    </th>
                    {pinned.map((p, n) => {
                      const notes = pyramids[n]?.[tier] ?? []
                      return (
                        <td key={p.id} className="border-l border-line px-5 py-2 text-muted">
                          {notes.length === 0 ? 'Sin datos en la fuente' : notes.slice(0, 5).join(', ')}
                        </td>
                      )
                    })}
                  </tr>
                ))}
                <tr>
                  <th scope="row" className="px-5 pt-2 pb-5 font-semibold">
                    Estado
                  </th>
                  {pinned.map((p) => {
                    const m = metrics.get(p.id)
                    return (
                      <Cell key={p.id} provenance={m?.pyramid.provenance}>
                        {m?.pyramid.partial ? metricCopy.pyramid.partial : m?.pyramid.layers === 3 ? metricCopy.pyramid.complete : metricCopy.pyramid.none}
                      </Cell>
                    )
                  })}
                </tr>
              </tbody>
            </table>
          </div>
          <div className="flex justify-end">
            <button type="button" onClick={onClear} className={pillQuiet}>
              <Trash2 className="size-4" aria-hidden /> {comparatorCopy.clear}
            </button>
          </div>
        </>
      )}
    </section>
  )
}
