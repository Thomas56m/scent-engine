import { composite, diversity, novelty as noveltyCfg, relevance as relevanceCfg } from '../config/engineConfig'
import type { ContextIndex, ContextProfile, SeasonId, StyleId, TimeId } from './context'
import type { MetricsIndex } from './metrics'
import { LAYER_BIT, layerOfCode, type Perfume, type SparseVector } from './schema'

/**
 * Motor de recomendación (v4). Corre por completo en el navegador. Constantes en config/engineConfig.ts.
 *
 *   Afinidad olfativa A (TF-IDF por capas, re-normalizada según las capas disponibles):
 *     u_l   = Σ_{p ∈ colección} x̂_p restringido a la capa l     (x̂ = vector TF-IDF L2 del perfume)
 *     u|L   = Σ_{l ∈ L} u_l,  con L = capas del candidato v (más las notas «sin capa» si v tiene notas)
 *     A     = (u|L · v) / (‖u|L‖ · ‖v‖)
 *   Relevancia R: A; o el encaje con el contexto (clima/momento/estilo) si no hay colección;
 *     o 0,6 · A + 0,4 · encaje si hay las dos cosas.
 *   Puntuación compuesta (todas en [0, 1]):
 *     S = w_a · R/R_max + w_c · C + w_m · M          (lib/metrics.ts: C bayesiana, M aceptación)
 *     w_c' = w_c · (1 − γ · h) y w_a' = w_a + (w_c − w_c')     h = control «Joyas ocultas»
 *   Anti-redundancia (Nivel de novedad ν): m_i = max_{c ∈ colección} cos(v_i, v_c)
 *     τ(ν) = 0,97 − 0,37 · ν; se descarta i si m_i ≥ τ; S ← S · (1 − 0,5 · ν · smoothstep(τ − 0,3, τ, m_i))
 *   Inclinación de popularidad: S ← S · exp(κ · (1 − 2h) · π_i)
 *   Selección final con MMR: λ · S(i) − (1 − λ) · max_{j ∈ elegidos} cos(v_i, v_j)
 */

export interface ContextFilter {
  season: SeasonId | null
  time: TimeId | null
  style: StyleId | null
}

export interface RecommendOptions {
  /** Cantidad de recomendaciones a devolver. */
  k: number
  /** Nivel de Novedad respecto a la colección, en [0, 1]. */
  novelty: number
  /** Balance de popularidad: 0 = clásicos, 0,5 = neutro, 1 = joyas ocultas. */
  hiddenGems: number
  /** «Compra segura»: el índice de aceptación entra a la puntuación. */
  massAppeal: boolean
  /** Balance relevancia/diversidad del MMR (1 = solo relevancia). */
  lambda: number
  /** Umbral de similitud entre recomendaciones (evita clones dentro de la lista). */
  tauPicked: number
  /** Tamaño del grupo de candidatos que entra al MMR. */
  poolSize: number
  context: ContextFilter
  /** Índices del vocabulario (notas o acordes) que el usuario no quiere. */
  excluded: ReadonlySet<number>
}

export const DEFAULT_OPTIONS: RecommendOptions = {
  k: 10,
  novelty: 0.4,
  hiddenGems: 0.6,
  massAppeal: false,
  lambda: diversity.lambda,
  tauPicked: diversity.tauPicked,
  poolSize: 150,
  context: { season: null, time: null, style: null },
  excluded: new Set(),
}

export function noveltyThreshold(novelty: number): number {
  return noveltyCfg.base - noveltyCfg.slope * clamp01(novelty)
}

/** Pesos (w_a, w_c, w_m) según «Compra segura» y el control de joyas ocultas. Suman 1. */
export function compositeWeights(massAppeal: boolean, hiddenGems: number): { affinity: number; confidence: number; massAppeal: number } {
  const base = massAppeal ? composite.massAppealOn : composite.massAppealOff
  const wc = base.confidence * (1 - composite.gemsConfidenceDrop * clamp01(hiddenGems))
  return { affinity: base.affinity + (base.confidence - wc), confidence: wc, massAppeal: base.massAppeal }
}

export interface ScoreBreakdown {
  /** Relevancia normalizada por el máximo del lote (R̂). */
  relevance: number
  confidence: number
  massAppeal: number | null
  weights: ReturnType<typeof compositeWeights>
}

export interface Recommendation {
  perfume: Perfume
  score: number
  /** Afinidad olfativa con el perfil de la colección (0 si la colección está vacía). */
  affinity: number
  /** Afinidad solo de acordes (null sin colección). */
  accordAffinity: number | null
  /** Encaje con el contexto elegido (null si no hay contexto). */
  contextFit: number | null
  /** Perfume de la colección más parecido y su similitud. */
  nearest: { perfume: Perfume; similarity: number } | null
  breakdown: ScoreBreakdown
}

type DenseMap = Map<number, number>

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x))
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

export function toMap(v: SparseVector): DenseMap {
  const map: DenseMap = new Map()
  for (let k = 0; k < v.i.length; k++) map.set(v.i[k]!, v.w[k]!)
  return map
}

function norm(v: SparseVector): number {
  let sum = 0
  for (const w of v.w) sum += w * w
  return Math.sqrt(sum)
}

function mapNorm(m: DenseMap): number {
  let sum = 0
  for (const w of m.values()) sum += w * w
  return Math.sqrt(sum)
}

function dot(a: DenseMap, b: SparseVector): number {
  let sum = 0
  for (let k = 0; k < b.i.length; k++) {
    const wa = a.get(b.i[k]!)
    if (wa !== undefined) sum += wa * b.w[k]!
  }
  return sum
}

export function cosine(a: SparseVector, b: SparseVector): number {
  const na = norm(a)
  const nb = norm(b)
  if (na === 0 || nb === 0) return 0
  const [small, large] = a.i.length <= b.i.length ? [a, b] : [b, a]
  return dot(toMap(small), large) / (na * nb)
}

/** Perfil del usuario: centroide de su colección, normalizado (L2). Se usa para el frasco y la diversidad. */
export function buildProfile(collection: readonly Perfume[]): SparseVector {
  const acc: DenseMap = new Map()
  for (const p of collection) {
    for (let k = 0; k < p.v.i.length; k++) {
      const idx = p.v.i[k]!
      acc.set(idx, (acc.get(idx) ?? 0) + p.v.w[k]!)
    }
  }
  const entries = [...acc.entries()].sort((x, y) => x[0] - y[0])
  const length = Math.sqrt(entries.reduce((s, [, w]) => s + w * w, 0))
  return {
    i: entries.map(([idx]) => idx),
    w: entries.map(([, w]) => (length > 0 ? w / length : 0)),
  }
}

const NOTE_LAYERS = LAYER_BIT.top | LAYER_BIT.heart | LAYER_BIT.base | LAYER_BIT.untiered

/**
 * Qué capas del perfil cuentan al comparar con un candidato de capas `layers`. Las notas «sin capa» del
 * perfil cuentan si el candidato tiene alguna nota; si el candidato trae notas sin capa, cuentan todas
 * las notas del perfil (no sabemos en qué capa iría cada una).
 */
export function profileMaskFor(layers: number): number {
  let mask = layers
  if (layers & NOTE_LAYERS) mask |= LAYER_BIT.untiered
  if (layers & LAYER_BIT.untiered) mask |= NOTE_LAYERS
  return mask
}

/** Perfil por capas: una mapa por capa, para restringirlo a las capas de cada candidato. */
export class LayeredProfile {
  private readonly byLayer = new Map<number, DenseMap>()
  private readonly cache = new Map<number, { map: DenseMap; norm: number }>()

  constructor(collection: readonly Perfume[]) {
    for (const p of collection) {
      for (let k = 0; k < p.v.i.length; k++) {
        const bit = LAYER_BIT[layerOfCode(p.codes[k]!)]
        let layer = this.byLayer.get(bit)
        if (!layer) {
          layer = new Map()
          this.byLayer.set(bit, layer)
        }
        const t = p.v.i[k]!
        layer.set(t, (layer.get(t) ?? 0) + p.v.w[k]!)
      }
    }
  }

  get empty(): boolean {
    return this.byLayer.size === 0
  }

  restricted(mask: number): { map: DenseMap; norm: number } {
    const hit = this.cache.get(mask)
    if (hit) return hit
    const map: DenseMap = new Map()
    for (const [bit, layer] of this.byLayer) {
      if (!(bit & mask)) continue
      for (const [t, w] of layer) map.set(t, (map.get(t) ?? 0) + w)
    }
    const out = { map, norm: mapNorm(map) }
    this.cache.set(mask, out)
    return out
  }

  /** A(u, v): afinidad re-normalizada por las capas que el candidato tiene. */
  affinity(p: Perfume): number {
    const nv = norm(p.v)
    if (nv === 0) return 0
    const { map, norm: nu } = this.restricted(profileMaskFor(p.layers))
    return nu === 0 ? 0 : clamp01(dot(map, p.v) / (nu * nv))
  }

  /** Afinidad solo de acordes («Afinidad de acordes»). null si alguno de los dos no tiene acordes. */
  accordAffinity(p: Perfume): number | null {
    if (!(p.layers & LAYER_BIT.accord)) return null
    const { map, norm: nu } = this.restricted(LAYER_BIT.accord)
    if (nu === 0) return null
    let sum = 0
    let nv = 0
    for (let k = 0; k < p.v.i.length; k++) {
      if (layerOfCode(p.codes[k]!) !== 'accord') continue
      const w = p.v.w[k]!
      nv += w * w
      sum += (map.get(p.v.i[k]!) ?? 0) * w
    }
    return nv === 0 ? null : clamp01(sum / (nu * Math.sqrt(nv)))
  }
}

/** Datos por candidato que solo dependen de la colección (se recalculan al cambiarla). */
export interface Prepared {
  perfume: Perfume
  affinity: number
  accordAffinity: number | null
  maxOwned: number
  nearest: Perfume | null
}

export interface PreparedSet {
  items: readonly Prepared[]
  collectionSize: number
}

export function prepare(perfumes: readonly Perfume[], collectionIds: ReadonlySet<string>): PreparedSet {
  const collection = perfumes.filter((p) => collectionIds.has(p.id))
  const profile = collection.length > 0 ? new LayeredProfile(collection) : null
  const owned = collection.map((p) => ({ perfume: p, map: toMap(p.v), norm: norm(p.v) }))

  const out: Prepared[] = []
  for (const perfume of perfumes) {
    if (collectionIds.has(perfume.id)) continue
    const nv = norm(perfume.v)
    if (nv === 0) continue
    let maxOwned = 0
    let nearest: Perfume | null = null
    for (const o of owned) {
      const sim = o.norm === 0 ? 0 : dot(o.map, perfume.v) / (nv * o.norm)
      if (sim > maxOwned) {
        maxOwned = sim
        nearest = o.perfume
      }
    }
    out.push({
      perfume,
      affinity: profile ? profile.affinity(perfume) : 0,
      accordAffinity: profile ? profile.accordAffinity(perfume) : null,
      maxOwned,
      nearest,
    })
  }
  return { items: out, collectionSize: collection.length }
}

function contextFit(ctx: ContextProfile | undefined, filter: ContextFilter): number | null {
  if (!ctx) return null
  const parts: number[] = []
  if (filter.season) parts.push(ctx.season[filter.season])
  if (filter.time) parts.push(ctx.time[filter.time])
  if (filter.style) parts.push(ctx.style[filter.style])
  return parts.length > 0 ? parts.reduce((a, b) => a + b, 0) / parts.length : null
}

export function rank(
  prepared: PreparedSet,
  contexts: ContextIndex,
  metrics: MetricsIndex,
  options: Partial<RecommendOptions> = {},
): Recommendation[] {
  const opts = { ...DEFAULT_OPTIONS, ...options }
  const { season, time, style } = opts.context
  const hasContext = season !== null || time !== null || style !== null
  const hasCollection = prepared.collectionSize > 0
  if (!hasCollection && !hasContext) return []

  const nov = clamp01(opts.novelty)
  const tau = noveltyThreshold(nov)
  const popExponent = composite.popularityTilt * (1 - 2 * clamp01(opts.hiddenGems))
  const weights = compositeWeights(opts.massAppeal, opts.hiddenGems)

  // 1.ª pasada: filtros duros y relevancia R.
  const survivors: { c: Prepared; fit: number | null; relevance: number }[] = []
  let maxRelevance = 0
  for (const c of prepared.items) {
    const { perfume } = c
    if (perfume.v.i.some((idx) => opts.excluded.has(idx))) continue

    const ctx = contexts.get(perfume.id)
    if (season && ctx && !ctx.seasons.includes(season)) continue
    if (time && ctx && !ctx.times.includes(time)) continue

    // Filtro anti-redundancia: descarta "duplicados olfativos" de algo que ya tienes.
    if (c.maxOwned >= tau) continue

    const fit = contextFit(ctx, opts.context)
    const relevance =
      hasCollection && fit !== null ? relevanceCfg.affinityShare * c.affinity + (1 - relevanceCfg.affinityShare) * fit
      : hasCollection ? c.affinity
      : (fit ?? 0)
    if (relevance <= 0) continue
    survivors.push({ c, fit, relevance })
    if (relevance > maxRelevance) maxRelevance = relevance
  }

  // 2.ª pasada: puntuación compuesta S.
  const candidates: Recommendation[] = []
  for (const { c, fit, relevance } of survivors) {
    const { perfume } = c
    const m = metrics.get(perfume.id)
    const conf = m?.confidence.value ?? 0.5
    const ma = m?.massAppeal.value ?? null
    const rel = maxRelevance > 0 ? relevance / maxRelevance : 0
    let score = weights.affinity * rel + weights.confidence * conf + weights.massAppeal * (ma ?? 0)
    // Penalización suave para lo que se acerca al umbral, proporcional a la novedad pedida.
    score *= 1 - noveltyCfg.penalty * nov * smoothstep(tau - noveltyCfg.band, tau, c.maxOwned)
    score *= Math.exp(popExponent * perfume.pop)
    candidates.push({
      perfume,
      score,
      affinity: c.affinity,
      accordAffinity: c.accordAffinity,
      contextFit: fit,
      nearest: c.nearest ? { perfume: c.nearest, similarity: c.maxOwned } : null,
      breakdown: { relevance: rel, confidence: conf, massAppeal: ma, weights },
    })
  }

  candidates.sort((a, b) => b.score - a.score)
  const pool = candidates
    .slice(0, opts.poolSize)
    .map((rec) => ({ rec, map: toMap(rec.perfume.v), norm: norm(rec.perfume.v), maxSim: 0 }))
  const selected: Recommendation[] = []

  // Maximal Marginal Relevance: evita que las recomendaciones se parezcan entre sí. La similitud
  // máxima de cada candidato con lo ya elegido se actualiza de forma incremental (O(k · pool)).
  while (selected.length < opts.k && pool.length > 0) {
    let bestIdx = -1
    let bestValue = -Infinity
    for (const [idx, cand] of pool.entries()) {
      if (cand.maxSim >= opts.tauPicked) continue
      const value = opts.lambda * cand.rec.score - (1 - opts.lambda) * cand.maxSim
      if (value > bestValue) {
        bestValue = value
        bestIdx = idx
      }
    }
    if (bestIdx === -1) break
    const [picked] = pool.splice(bestIdx, 1)
    if (!picked) break
    selected.push(picked.rec)
    for (const cand of pool) {
      const sim = picked.norm === 0 || cand.norm === 0 ? 0 : dot(picked.map, cand.rec.perfume.v) / (picked.norm * cand.norm)
      if (sim > cand.maxSim) cand.maxSim = sim
    }
  }
  return selected
}

/** Notas que el candidato comparte con algún perfume de la colección (dato observado), por peso. */
export function sharedNotes(candidate: Perfume, owned: readonly Perfume[], vocab: readonly string[], limit = 6): string[] {
  const ownedTerms = new Set<number>()
  for (const p of owned) for (const t of p.v.i) ownedTerms.add(t)
  const hits: { note: string; w: number }[] = []
  for (let k = 0; k < candidate.v.i.length; k++) {
    const t = candidate.v.i[k]!
    const term = vocab[t]
    if (term?.startsWith('n:') && ownedTerms.has(t)) hits.push({ note: term.slice(2), w: candidate.v.w[k]! })
  }
  return hits.sort((a, b) => b.w - a.w).slice(0, limit).map((h) => h.note)
}

export function recommend(
  perfumes: readonly Perfume[],
  collectionIds: ReadonlySet<string>,
  contexts: ContextIndex,
  metrics: MetricsIndex,
  options: Partial<RecommendOptions> = {},
): Recommendation[] {
  return rank(prepare(perfumes, collectionIds), contexts, metrics, options)
}
