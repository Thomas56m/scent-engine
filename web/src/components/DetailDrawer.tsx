import { useEffect, useRef } from 'react'
import { Check, ExternalLink, Eye, Moon, Pin, PinOff, Plus, SunMedium, X } from 'lucide-react'
import { moodOfAccord, PALETTE } from '../config/olfactoryPalette'
import {
  comparatorCopy,
  creators,
  detailCopy,
  metricCopy,
  origins,
  positioning,
  segmentLabels,
  showcase,
  tierLabels,
} from '../config/siteConfig'
import { SEASON_LABELS, type ContextProfile } from '../lib/context'
import { creatorSearchUrl } from '../lib/creators'
import { sharedNotes } from '../lib/engine'
import { count } from '../lib/format'
import type { PerfumeMetrics } from '../lib/metrics'
import { pyramidOf, TIER_LABELS, TIERS, untieredNotes } from '../lib/pyramid'
import type { CreatorId, Perfume, PerfumeDb } from '../lib/schema'
import { TierGlyph } from './Art'
import { BottleSilhouette } from './BottleSilhouette'
import { MetricRow, ProvenanceBadge } from './Provenance'
import { iconButton, pillGhost, pillPrimary } from './ui'

interface Props {
  perfume: Perfume | null
  ctx: ContextProfile | undefined
  metrics: PerfumeMetrics | undefined
  db: Pick<PerfumeDb, 'vocab' | 'ratingScale'>
  owned: readonly Perfume[]
  affinity: number | null
  accordAffinity: number | null
  creatorTags: readonly CreatorId[]
  inCollection: boolean
  pinned: boolean
  onToggleCollection: (id: string) => void
  onTogglePin: (id: string) => boolean
  onShow: (id: string) => void
  onClose: () => void
}

function ratingLine(p: Perfume, scale: number): string {
  if (p.origin === 'supplement') return `${origins.supplement} · ${origins.supplementDetail}`
  if (p.origin === 'custom') return `${origins.custom} · ${origins.customDetail}`
  if (p.rating === null) return 'Sin calificación'
  const r = p.rating.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  return `${r}/${scale} · Comunidad Parfumo · ${count(p.votes)} votos`
}

/**
 * Detalle de un perfume en un panel lateral sobre <dialog> nativo (showModal): atrapa el foco, cierra con
 * Escape y devuelve el foco al botón que lo abrió. Cada métrica lleva su procedencia.
 */
export function DetailDrawer(props: Props) {
  const { perfume: p, ctx, metrics: m, db, owned, onClose } = props
  const ref = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const open = p !== null

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  useEffect(() => {
    if (p) titleRef.current?.focus({ preventScroll: true })
  }, [p])

  const pyramid = p ? pyramidOf(p, db) : null
  const loose = p ? untieredNotes(p, db) : []
  const shared = p && owned.length > 0 ? sharedNotes(p, owned, db.vocab) : []
  const details = p ? [p.concentration, p.year].filter(Boolean).join(' · ') : ''
  const tier = p?.tier ? tierLabels[p.tier] : null

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="detail-title"
      className="drawer m-0 ml-auto h-dvh max-h-dvh w-full max-w-[34rem] overflow-hidden border-l border-line bg-surface p-0 text-ink shadow-2xl"
    >
      {p && m && pyramid && (
        <div className="flex h-full flex-col">
          <header className="flex items-start justify-between gap-4 border-b border-line px-6 pt-6 pb-4">
            <div className="min-w-0">
              <p className="eyebrow text-accent">{p.brand}</p>
              <h2 id="detail-title" ref={titleRef} tabIndex={-1} className="font-display-tight mt-2 text-4xl text-balance outline-none">
                {p.name}
              </h2>
              {details && <p className="mt-1 text-sm text-muted">{details}</p>}
            </div>
            <button type="button" onClick={onClose} className={`${iconButton} size-11`} aria-label={detailCopy.close}>
              <X className="size-5" aria-hidden />
            </button>
          </header>

          <div className="flex flex-1 flex-col gap-8 overflow-y-auto px-6 py-6">
            <div className="flex items-center gap-5">
              <BottleSilhouette
                segment={p.segment}
                accords={ctx?.accordWeights ?? []}
                label={`Silueta ilustrativa de frasco ${p.segment ? segmentLabels[p.segment].toLowerCase() : ''}, teñida según sus acordes`}
                className="h-36 w-28 shrink-0"
              />
              <dl className="flex min-w-0 flex-col gap-3 text-sm">
                <div>
                  <dt className="eyebrow text-muted">Comunidad</dt>
                  <dd className="mt-1">{ratingLine(p, db.ratingScale)}</dd>
                </div>
                <div>
                  <dt className="eyebrow text-muted">Segmento</dt>
                  <dd className="mt-1 flex flex-wrap items-center gap-2">
                    {p.segment ? segmentLabels[p.segment] : positioning.unknown}
                    {p.classBasis === 'heuristic' && p.origin !== 'custom' && <ProvenanceBadge provenance="estimated" />}
                  </dd>
                </div>
                <div>
                  <dt className="eyebrow text-muted">Posicionamiento</dt>
                  <dd className="mt-1 flex flex-wrap items-center gap-2">
                    {tier ? (
                      <>
                        <span className="font-semibold tabular-nums">{tier.symbol}</span> {tier.label}
                      </>
                    ) : (
                      positioning.unknown
                    )}
                    {tier && <ProvenanceBadge provenance={m.positioning.provenance} />}
                  </dd>
                  <dd className="mt-1 text-xs text-muted">{positioning.disclaimer}</dd>
                </div>
              </dl>
            </div>

            <div className="flex flex-wrap gap-2">
              {p.origin !== 'custom' && (
                <button
                  type="button"
                  onClick={() => props.onToggleCollection(p.id)}
                  aria-pressed={props.inCollection}
                  className={props.inCollection ? pillGhost : pillPrimary}
                >
                  {props.inCollection ? <Check className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}
                  {props.inCollection ? detailCopy.inCollection : detailCopy.addToCollection}
                </button>
              )}
              <button
                type="button"
                onClick={() => props.onTogglePin(p.id)}
                aria-pressed={props.pinned}
                className={pillGhost}
              >
                {props.pinned ? <PinOff className="size-4" aria-hidden /> : <Pin className="size-4" aria-hidden />}
                {props.pinned ? comparatorCopy.pinned : comparatorCopy.pin}
                <span className="sr-only">{comparatorCopy.pinSuffix(p.name)}</span>
              </button>
              <button type="button" onClick={() => props.onShow(p.id)} className={pillGhost}>
                <Eye className="size-4" aria-hidden /> {showcase.viewInBottle}
              </button>
            </div>

            <section aria-labelledby="detail-metrics">
              <h3 id="detail-metrics" className="eyebrow mb-4 text-muted">
                Métricas
              </h3>
              <dl className="flex flex-col gap-5">
                {props.affinity !== null && (
                  <MetricRow label={metricCopy.affinity.label} hint={metricCopy.affinity.hint} value={props.affinity} provenance="estimated" />
                )}
                {props.accordAffinity !== null && (
                  <MetricRow
                    label={metricCopy.accordAffinity.label}
                    hint={metricCopy.accordAffinity.hint}
                    value={props.accordAffinity}
                    provenance="estimated"
                  />
                )}
                <MetricRow
                  label={metricCopy.longevity.label}
                  hint={metricCopy.longevity.hint}
                  value={m.longevity.value}
                  provenance={m.longevity.provenance}
                  valueText={m.longevity.label}
                />
                <MetricRow
                  label={metricCopy.sillage.label}
                  hint={metricCopy.sillage.hint}
                  value={m.sillage.value}
                  provenance={m.sillage.provenance}
                  valueText={m.sillage.label}
                />
                <MetricRow
                  label={metricCopy.massAppeal.label}
                  hint={metricCopy.massAppeal.hint}
                  value={m.massAppeal.value}
                  provenance={m.massAppeal.provenance}
                />
                <MetricRow
                  label={metricCopy.confidence.label}
                  hint={m.confidence.provenance === 'observed' ? metricCopy.confidence.hint : 'Sin votos: usamos un valor neutro, ni alto ni bajo.'}
                  value={m.confidence.value}
                  provenance={m.confidence.provenance}
                />
              </dl>
              <ul className="mt-4 flex flex-col gap-1 text-xs text-muted" aria-label="Componentes del índice de aceptación">
                {(['consensus', 'versatility', 'pleasantness'] as const).map((k) => {
                  const v = m.massAppeal.parts[k]
                  return (
                    <li key={k} className="flex justify-between gap-3">
                      <span>{metricCopy.massAppeal.parts[k]}</span>
                      <span className="tabular-nums">{v === null ? 'Sin datos' : `${Math.round(v * 100)} %`}</span>
                    </li>
                  )
                })}
              </ul>
            </section>

            {owned.length > 0 && p.origin !== 'custom' && (
              <section aria-labelledby="detail-shared">
                <h3 id="detail-shared" className="eyebrow mb-2 text-muted">
                  {metricCopy.sharedNotes.label}
                </h3>
                <p className="text-sm">
                  {shared.length > 0 ? shared.join(', ') : 'Ninguna nota en común con tu colección.'}
                </p>
                <p className="mt-1 text-xs text-muted">{metricCopy.sharedNotes.hint}</p>
              </section>
            )}

            <section aria-labelledby="detail-pyramid">
              <h3 id="detail-pyramid" className="eyebrow mb-3 flex flex-wrap items-center gap-2 text-muted">
                Pirámide olfativa
                {m.pyramid.partial && (
                  <span className="rounded-full border border-line-strong px-2 py-0.5 text-xs tracking-normal normal-case">
                    {metricCopy.pyramid.partial}
                  </span>
                )}
                <ProvenanceBadge provenance={m.pyramid.provenance} className="tracking-normal normal-case" />
              </h3>
              <dl className="flex flex-col gap-2 text-sm">
                {TIERS.map((tierId) => (
                  <div key={tierId} className="grid grid-cols-[6.25rem_1fr] items-baseline gap-2">
                    <dt className="flex items-center gap-1.5 font-semibold">
                      <TierGlyph tier={tierId} className="h-3 w-3.5 shrink-0 translate-y-px" />
                      {TIER_LABELS[tierId]}
                    </dt>
                    <dd className="text-muted">{pyramid[tierId].length === 0 ? 'Sin datos en la fuente' : pyramid[tierId].join(', ')}</dd>
                  </div>
                ))}
                {loose.length > 0 && (
                  <div className="grid grid-cols-[6.25rem_1fr] items-baseline gap-2">
                    <dt className="font-semibold">Sin capa</dt>
                    <dd className="text-muted">{loose.join(', ')}</dd>
                  </div>
                )}
              </dl>
              <p className="mt-2 text-xs text-muted">Nombres de notas en inglés, como en la fuente.</p>
            </section>

            {ctx && ctx.accordWeights.length > 0 && (
              <section aria-labelledby="detail-accords">
                <h3 id="detail-accords" className="eyebrow mb-3 text-muted">
                  Acordes principales
                </h3>
                <ul className="flex flex-col gap-2 text-sm">
                  {ctx.accordWeights.slice(0, 7).map((a) => {
                    const mood = moodOfAccord(a.key)
                    return (
                      <li key={a.key} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-3">
                        <span>{a.label}</span>
                        <span className="h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden>
                          <span
                            className="block h-full origin-left rounded-full"
                            style={{ transform: `scaleX(${a.s})`, backgroundColor: mood ? PALETTE[mood].glow : undefined }}
                          />
                        </span>
                        <span className="text-right text-xs text-muted tabular-nums">{Math.round(a.s * 100)} %</span>
                      </li>
                    )
                  })}
                </ul>
                <p className="mt-2 text-xs text-muted">Peso de cada acorde respecto al primero de la lista de la fuente.</p>
                <ul className="mt-4 flex flex-wrap items-center gap-1.5 text-xs" aria-label="Uso estimado a partir de los acordes">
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
                </ul>
              </section>
            )}

            {p.origin !== 'custom' && (
              <section aria-labelledby="detail-creators">
                <h3 id="detail-creators" className="eyebrow mb-3 text-muted">
                  {detailCopy.creatorsTitle}
                </h3>
                {props.creatorTags.length > 0 && (
                  <p className="mb-3 text-sm">
                    {detailCopy.creatorTag}{' '}
                    {props.creatorTags.map((id) => creators.find((c) => c.id === id)?.name ?? id).join(' y ')}.
                  </p>
                )}
                <ul className="flex flex-col gap-2">
                  {creators.map((c) => (
                    <li key={c.id}>
                      <a
                        href={creatorSearchUrl(c.kind, c.query, p)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline decoration-line-strong underline-offset-4 hover:decoration-accent"
                      >
                        {c.link(p.name)}
                        <ExternalLink className="size-3.5" aria-hidden />
                        <span className="sr-only"> (se abre en una pestaña nueva)</span>
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-muted">{detailCopy.creatorsNote}</p>
              </section>
            )}
          </div>
        </div>
      )}
    </dialog>
  )
}
