import { confidence as confCfg, massAppeal as maCfg, performance as perfCfg, scaleLabels } from '../config/engineConfig'
import { SEASONS, TIMES, type ContextIndex, type ContextProfile } from './context'
import { pyramidLayers, pyramidOf } from './pyramid'
import type { Perfume, PerfumeDb } from './schema'

/**
 * Métricas analíticas de cada perfume, siempre con su procedencia (Ley 1480: información veraz).
 *
 *   observed           dato publicado por la fuente (votos y calificación de la comunidad Parfumo,
 *                      notas por capa de la ficha)
 *   estimated          cálculo o heurística documentada a partir de otros datos (nunca inventado)
 *   insufficient_data  no hay base suficiente: la interfaz dice «Sin datos» en vez de rellenar
 *
 * El dataset NO trae votos de duración, estela ni cumplidos. Por eso duración, estela e índice de
 * aceptación nunca son «observed».
 */

export type Provenance = 'observed' | 'estimated' | 'insufficient_data'

export interface Measured<T> {
  value: T | null
  provenance: Provenance
}

export interface ScaleMetric extends Measured<number> {
  /** Texto de la escala («Moderada»…); null si no hay datos. */
  label: string | null
}

export interface MassAppealParts {
  /** Consenso de la comunidad (solo con votos): observado. */
  consensus: number | null
  /** Versatilidad estimada (entropía de clima y momento). */
  versatility: number | null
  /** Agrado estimado de los acordes. */
  pleasantness: number | null
}

export interface PerfumeMetrics {
  /** Calificación bayesiana B en la escala original (0–10); null sin votos. */
  bayesian: number | null
  /** Confianza C ∈ [0, 1]; con C₀ = neutralPrior si no hay votos. */
  confidence: Measured<number>
  /** Pirámide: capas con notas / 3. «Datos parciales» si 0 < x < 1. */
  pyramid: Measured<number> & { layers: number; partial: boolean }
  longevity: ScaleMetric
  sillage: ScaleMetric
  /** Índice de aceptación M ∈ [0, 1] y sus componentes. */
  massAppeal: Measured<number> & { parts: MassAppealParts }
  /** Posicionamiento orientativo por casa. */
  positioning: Measured<NonNullable<Perfume['tier']>> & { basis: Perfume['classBasis'] }
}

export interface CatalogStats {
  /** μ: media de calificación del catálogo con votos. */
  mean: number
  /** Percentiles de B para llevarla a [0, 1]. */
  low: number
  high: number
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x))
}

export function bayesian(rating: number, votes: number, mean: number, priorVotes = confCfg.priorVotes): number {
  return (votes * rating + priorVotes * mean) / (votes + priorVotes)
}

function percentile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return 0
  const pos = Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))
  return sorted[pos]!
}

export function catalogStats(perfumes: readonly Perfume[]): CatalogStats {
  const rated = perfumes.filter((p) => p.rating !== null && p.votes > 0)
  const mean = rated.length > 0 ? rated.reduce((s, p) => s + p.rating!, 0) / rated.length : 0
  const bs = rated.map((p) => bayesian(p.rating!, p.votes, mean)).sort((a, b) => a - b)
  const low = percentile(bs, confCfg.lowPercentile)
  const high = percentile(bs, confCfg.highPercentile)
  return { mean, low, high: high > low ? high : low + 1 }
}

export function confidenceOf(p: Perfume, stats: CatalogStats): { bayesian: number | null; confidence: Measured<number> } {
  if (p.rating === null || p.votes <= 0) {
    return { bayesian: null, confidence: { value: confCfg.neutralPrior, provenance: 'estimated' } }
  }
  const b = bayesian(p.rating, p.votes, stats.mean)
  return { bayesian: b, confidence: { value: clamp01((b - stats.low) / (stats.high - stats.low)), provenance: 'observed' } }
}

/** Entropía normalizada de una distribución (valores ≥ 0): 1 = reparto uniforme. */
export function normalizedEntropy(values: readonly number[]): number {
  const total = values.reduce((a, b) => a + b, 0)
  if (total <= 0 || values.length < 2) return 0
  let h = 0
  for (const v of values) {
    const q = v / total
    if (q > 0) h -= q * Math.log(q)
  }
  return h / Math.log(values.length)
}

function weightedAccordMean(ctx: ContextProfile | undefined, table: Readonly<Record<string, number>>): number | null {
  if (!ctx || ctx.accordWeights.length === 0) return null
  let sum = 0
  let total = 0
  for (const a of ctx.accordWeights) {
    const value = Object.hasOwn(table, a.key) ? table[a.key] : undefined
    if (value === undefined) continue
    sum += a.s * value
    total += a.s
  }
  return total > 0 ? sum / total : null
}

const CONCENTRATION_RULES = perfCfg.concentrations.map((rule) => ({ re: new RegExp(rule.match), value: rule.value }))

export function concentrationStrength(concentration: string | null): number | null {
  if (!concentration) return null
  const text = concentration.toLowerCase()
  for (const rule of CONCENTRATION_RULES) if (rule.re.test(text)) return rule.value
  return null
}

function labelFor(value: number, scale: readonly { below: number; label: string }[]): string {
  return scale.find((s) => value < s.below)?.label ?? scale[scale.length - 1]!.label
}

/**
 * Duración y estela estimadas. Con concentración: mezcla concentración y composición. Sin ella, solo
 * la composición, y únicamente si hay notas por capa (si solo hay acordes, no alcanza: «Sin datos»).
 */
function performanceOf(
  p: Perfume,
  ctx: ContextProfile | undefined,
  baseShare: number | null,
): { longevity: ScaleMetric; sillage: ScaleMetric } {
  const strength = concentrationStrength(p.concentration)
  const tenacity = weightedAccordMean(ctx, perfCfg.tenacity)
  const projection = weightedAccordMean(ctx, perfCfg.projection)
  const enough = strength !== null || baseShare !== null
  if (!enough || (tenacity === null && strength === null)) {
    const none: ScaleMetric = { value: null, provenance: 'insufficient_data', label: null }
    return { longevity: none, sillage: none }
  }
  const composition =
    tenacity === null ? null
    : baseShare === null ? tenacity
    : (1 - perfCfg.baseShareWeight) * tenacity + perfCfg.baseShareWeight * baseShare
  const mix = (conc: number | null, comp: number | null) =>
    conc === null ? (comp ?? 0) : comp === null ? conc : perfCfg.concentrationShare * conc + (1 - perfCfg.concentrationShare) * comp
  const longevity = clamp01(mix(strength, composition))
  const sillage = clamp01(mix(strength, projection))
  return {
    longevity: { value: longevity, provenance: 'estimated', label: labelFor(longevity, scaleLabels.longevity) },
    sillage: { value: sillage, provenance: 'estimated', label: labelFor(sillage, scaleLabels.sillage) },
  }
}

export function massAppealOf(p: Perfume, ctx: ContextProfile | undefined, conf: Measured<number>): PerfumeMetrics['massAppeal'] {
  const consensus =
    conf.provenance === 'observed' && conf.value !== null
      ? maCfg.consensusMix.confidence * conf.value + maCfg.consensusMix.reach * p.pop
      : null
  const versatility =
    ctx && ctx.accordWeights.length > 0
      ? (normalizedEntropy(SEASONS.map((s) => ctx.season[s])) + normalizedEntropy(TIMES.map((t) => ctx.time[t]))) / 2
      : null
  const pleasantness = weightedAccordMean(ctx, maCfg.pleasantness)
  const parts: MassAppealParts = { consensus, versatility, pleasantness }
  let sum = 0
  let total = 0
  for (const key of ['consensus', 'versatility', 'pleasantness'] as const) {
    const value = parts[key]
    if (value === null) continue
    sum += maCfg.weights[key] * value
    total += maCfg.weights[key]
  }
  if (total === 0 || (versatility === null && pleasantness === null)) {
    return { value: null, provenance: 'insufficient_data', parts }
  }
  // Mezcla dato observado (consenso) con heurísticas: el índice en conjunto es una estimación.
  return { value: clamp01(sum / total), provenance: 'estimated', parts }
}

export function metricsOf(
  p: Perfume,
  ctx: ContextProfile | undefined,
  db: Pick<PerfumeDb, 'vocab'>,
  stats: CatalogStats,
): PerfumeMetrics {
  const { bayesian: b, confidence: conf } = confidenceOf(p, stats)
  const pyramid = pyramidOf(p, db)
  const layers = pyramidLayers(pyramid)
  const notes = pyramid.top.length + pyramid.heart.length + pyramid.base.length
  const baseShare = layers > 0 && notes > 0 ? pyramid.base.length / notes : null
  const perf = performanceOf(p, ctx, baseShare)
  return {
    bayesian: b,
    confidence: conf,
    pyramid: {
      value: layers / 3,
      provenance: layers === 0 ? 'insufficient_data' : 'observed',
      layers,
      partial: layers > 0 && layers < 3,
    },
    longevity: perf.longevity,
    sillage: perf.sillage,
    massAppeal: massAppealOf(p, ctx, conf),
    positioning: {
      value: p.tier,
      provenance: p.tier === null ? 'insufficient_data' : 'estimated',
      basis: p.classBasis,
    },
  }
}

export type MetricsIndex = ReadonlyMap<string, PerfumeMetrics>

export function buildMetricsIndex(
  perfumes: readonly Perfume[],
  contexts: ContextIndex,
  db: Pick<PerfumeDb, 'vocab'>,
  stats: CatalogStats,
): MetricsIndex {
  return new Map(perfumes.map((p) => [p.id, metricsOf(p, contexts.get(p.id), db, stats)]))
}
