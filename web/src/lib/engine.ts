import type { Perfume, SparseVector } from './schema'

/**
 * Motor de recomendación. Corre por completo en el navegador.
 *
 *   score(i)  = cos(u, v_i) / (1 + γ · pop_i)        pop_i = ln(1+n_i) / ln(1+n_max)
 *   redundante(i) ⇔ max_{c ∈ colección} cos(v_i, v_c) ≥ τ
 *   selección final con MMR: λ · score(i) − (1 − λ) · max_{j ∈ elegidos} cos(v_i, v_j)
 */

export interface RecommendOptions {
  /** Cantidad de recomendaciones a devolver. */
  k: number
  /** Fuerza de la penalización de popularidad (0 = sin penalización). */
  gamma: number
  /** Umbral de similitud a partir del cual un perfume se considera redundante. */
  tau: number
  /** Balance relevancia/diversidad del MMR (1 = solo relevancia). */
  lambda: number
  /** Tamaño del grupo de candidatos que entra al MMR. */
  poolSize: number
}

export const DEFAULT_OPTIONS: RecommendOptions = {
  k: 10,
  gamma: 0.35,
  tau: 0.85,
  lambda: 0.75,
  poolSize: 150,
}

export interface Recommendation {
  perfume: Perfume
  score: number
  similarity: number
}

type DenseMap = Map<number, number>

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

export function recommend(
  perfumes: readonly Perfume[],
  collectionIds: ReadonlySet<string>,
  options: Partial<RecommendOptions> = {},
): Recommendation[] {
  const opts = { ...DEFAULT_OPTIONS, ...options }
  const collection = perfumes.filter((p) => collectionIds.has(p.id))
  if (collection.length === 0) return []

  const profile = toMap(buildProfile(collection))
  const ownedMaps = collection.map((p) => toMap(p.v))

  const candidates: Recommendation[] = []
  for (const perfume of perfumes) {
    if (collectionIds.has(perfume.id)) continue
    const nv = norm(perfume.v)
    if (nv === 0) continue

    const similarity = dot(profile, perfume.v) / nv
    if (similarity <= 0) continue

    // Filtro anti-redundancia: descarta "duplicados olfativos" de algo que ya tienes.
    const redundant = ownedMaps.some((owned) => dot(owned, perfume.v) / nv >= opts.tau)
    if (redundant) continue

    const score = similarity / (1 + opts.gamma * perfume.pop)
    candidates.push({ perfume, score, similarity })
  }

  candidates.sort((a, b) => b.score - a.score)
  const pool = candidates.slice(0, opts.poolSize)
  const selected: Recommendation[] = []

  // Maximal Marginal Relevance: evita que las recomendaciones se parezcan entre sí.
  while (selected.length < opts.k && pool.length > 0) {
    let bestIdx = -1
    let bestValue = -Infinity
    for (const [idx, cand] of pool.entries()) {
      const maxSim = selected.reduce(
        (m, s) => Math.max(m, cosine(cand.perfume.v, s.perfume.v)),
        0,
      )
      if (maxSim >= opts.tau) continue
      const value = opts.lambda * cand.score - (1 - opts.lambda) * maxSim
      if (value > bestValue) {
        bestValue = value
        bestIdx = idx
      }
    }
    if (bestIdx === -1) break
    selected.push(...pool.splice(bestIdx, 1))
  }
  return selected
}
