import type { ContextIndex, ContextProfile, SeasonId, StyleId, TimeId } from './context'
import type { Perfume, SparseVector } from './schema'

/**
 * Motor de recomendación. Corre por completo en el navegador.
 *
 *   afinidad(i)  = cos(u, v_i)                         u = centroide L2 de la colección
 *   contexto(i)  = media de las afinidades estimadas para estación / momento / estilo elegidos
 *   relevancia   = 0,6 · afinidad + 0,4 · contexto      (solo afinidad o solo contexto si falta uno)
 *
 *   Anti-redundancia (Nivel de Novedad ν ∈ [0, 1]):
 *     m_i = max_{c ∈ colección} cos(v_i, v_c)
 *     τ(ν) = 0,97 − 0,37 · ν                            se descarta i si m_i ≥ τ
 *     relevancia ← relevancia · (1 − 0,5 · ν · smoothstep(τ − 0,3, τ, m_i))
 *
 *   Popularidad amortiguada (balance clásicos ↔ joyas ocultas h ∈ [0, 1], 0,5 = neutro):
 *     π_i = ln(1 + n_i) / ln(1 + n_max)
 *     score = relevancia · exp(κ · (1 − 2h) · π_i)       κ = 1,5
 *
 *   Selección final con MMR: λ · score(i) − (1 − λ) · max_{j ∈ elegidos} cos(v_i, v_j)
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
  lambda: 0.75,
  tauPicked: 0.85,
  poolSize: 150,
  context: { season: null, time: null, style: null },
  excluded: new Set(),
}

const POP_STRENGTH = 1.5
const AFFINITY_WEIGHT = 0.6

export function noveltyThreshold(novelty: number): number {
  return 0.97 - 0.37 * clamp01(novelty)
}

export interface Recommendation {
  perfume: Perfume
  score: number
  /** Afinidad con el perfil de la colección (0 si la colección está vacía). */
  affinity: number
  /** Encaje con el contexto elegido (null si no hay contexto). */
  contextFit: number | null
  /** Perfume de la colección más parecido y su similitud. */
  nearest: { perfume: Perfume; similarity: number } | null
}

type DenseMap = Map<number, number>

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x))
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

function toMap(v: SparseVector): DenseMap {
  const map: DenseMap = new Map()
  for (let k = 0; k < v.i.length; k++) map.set(v.i[k]!, v.w[k]!)
  return map
}

function norm(v: SparseVector): number {
  let sum = 0
  for (const w of v.w) sum += w * w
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

/** Perfil del usuario: centroide de su colección, normalizado (L2). */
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

/** Datos por candidato que solo dependen de la colección (se recalculan al cambiarla). */
export interface Prepared {
  perfume: Perfume
  affinity: number
  maxOwned: number
  nearest: Perfume | null
}

export interface PreparedSet {
  items: readonly Prepared[]
  collectionSize: number
}

export function prepare(perfumes: readonly Perfume[], collectionIds: ReadonlySet<string>): PreparedSet {
  const collection = perfumes.filter((p) => collectionIds.has(p.id))
  const profile = collection.length > 0 ? toMap(buildProfile(collection)) : null
  const owned = collection.map((p) => ({ perfume: p, map: toMap(p.v) }))

  const out: Prepared[] = []
  for (const perfume of perfumes) {
    if (collectionIds.has(perfume.id)) continue
    const nv = norm(perfume.v)
    if (nv === 0) continue
    let maxOwned = 0
    let nearest: Perfume | null = null
    for (const o of owned) {
      const sim = dot(o.map, perfume.v) / nv
      if (sim > maxOwned) {
        maxOwned = sim
        nearest = o.perfume
      }
    }
    out.push({ perfume, affinity: profile ? dot(profile, perfume.v) / nv : 0, maxOwned, nearest })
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
  options: Partial<RecommendOptions> = {},
): Recommendation[] {
  const opts = { ...DEFAULT_OPTIONS, ...options }
  const { season, time, style } = opts.context
  const hasContext = season !== null || time !== null || style !== null
  const hasCollection = prepared.collectionSize > 0
  if (!hasCollection && !hasContext) return []

  const novelty = clamp01(opts.novelty)
  const tau = noveltyThreshold(novelty)
  const popExponent = POP_STRENGTH * (1 - 2 * clamp01(opts.hiddenGems))

  const candidates: Recommendation[] = []
  for (const c of prepared.items) {
    const { perfume } = c
    if (perfume.v.i.some((idx) => opts.excluded.has(idx))) continue

    const ctx = contexts.get(perfume.id)
    if (season && ctx && !ctx.seasons.includes(season)) continue
    if (time && ctx && !ctx.times.includes(time)) continue

    // Filtro anti-redundancia: descarta "duplicados olfativos" de algo que ya tienes.
    if (c.maxOwned >= tau) continue

    const fit = contextFit(ctx, opts.context)
    let relevance =
      hasCollection && fit !== null ? AFFINITY_WEIGHT * c.affinity + (1 - AFFINITY_WEIGHT) * fit
      : hasCollection ? c.affinity
      : (fit ?? 0)
    if (relevance <= 0) continue

    // Penalización suave para lo que se acerca al umbral, proporcional a la novedad pedida.
    relevance *= 1 - 0.5 * novelty * smoothstep(tau - 0.3, tau, c.maxOwned)

    const score = relevance * Math.exp(popExponent * perfume.pop)
    candidates.push({
      perfume,
      score,
      affinity: c.affinity,
      contextFit: fit,
      nearest: c.nearest ? { perfume: c.nearest, similarity: c.maxOwned } : null,
    })
  }

  candidates.sort((a, b) => b.score - a.score)
  const pool = candidates.slice(0, opts.poolSize).map((rec) => ({ rec, map: toMap(rec.perfume.v), maxSim: 0 }))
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
    const pickedNorm = norm(picked.rec.perfume.v)
    for (const cand of pool) {
      const candNorm = norm(cand.rec.perfume.v)
      const sim = pickedNorm === 0 || candNorm === 0 ? 0 : dot(picked.map, cand.rec.perfume.v) / (pickedNorm * candNorm)
      if (sim > cand.maxSim) cand.maxSim = sim
    }
  }
  return selected
}

export function recommend(
  perfumes: readonly Perfume[],
  collectionIds: ReadonlySet<string>,
  contexts: ContextIndex,
  options: Partial<RecommendOptions> = {},
): Recommendation[] {
  return rank(prepare(perfumes, collectionIds), contexts, options)
}
