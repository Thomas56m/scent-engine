import type { MetricsIndex } from './metrics'
import { normalize } from './search'
import type { Perfume, PositioningTier, Segment } from './schema'

/**
 * Explorador del catálogo: filtros por facetas y orden. Funciones puras; la interfaz pagina el
 * resultado de 12 en 12 (nunca scroll infinito).
 */

export type ExploreSort = 'relevance' | 'massAppeal' | 'rating' | 'recent'

export interface ExploreFilter {
  query: string
  segments: ReadonlySet<Segment>
  tiers: ReadonlySet<PositioningTier>
  /** Índices de acordes (a:…) que deben estar todos. */
  accords: ReadonlySet<number>
  /** Índices de notas (n:…) que deben estar todas. */
  include: ReadonlySet<number>
  /** Índices de notas o acordes que no pueden estar. */
  exclude: ReadonlySet<number>
  sort: ExploreSort
}

export const EMPTY_FILTER: ExploreFilter = {
  query: '',
  segments: new Set(),
  tiers: new Set(),
  accords: new Set(),
  include: new Set(),
  exclude: new Set(),
  sort: 'relevance',
}

export function isFilterEmpty(f: ExploreFilter): boolean {
  return f.query.trim() === '' && f.segments.size === 0 && f.tiers.size === 0 && f.accords.size === 0 && f.include.size === 0 && f.exclude.size === 0
}

/** Texto buscable precalculado (nombre, marca y año sin tildes). */
export function buildHaystacks(perfumes: readonly Perfume[]): ReadonlyMap<string, string> {
  return new Map(perfumes.map((p) => [p.id, normalize(`${p.name} ${p.brand} ${p.year ?? ''}`)]))
}

export function explore(
  perfumes: readonly Perfume[],
  filter: ExploreFilter,
  ctx: {
    haystacks: ReadonlyMap<string, string>
    metrics: MetricsIndex
    /** Afinidad con la colección por ID (para «Relevancia»); vacía si no hay colección. */
    affinity: ReadonlyMap<string, number>
  },
): Perfume[] {
  const tokens = normalize(filter.query).split(/\s+/).filter(Boolean)
  const out = perfumes.filter((p) => {
    if (filter.segments.size > 0 && (p.segment === null || !filter.segments.has(p.segment))) return false
    if (filter.tiers.size > 0 && (p.tier === null || !filter.tiers.has(p.tier))) return false
    if (tokens.length > 0) {
      const hay = ctx.haystacks.get(p.id) ?? ''
      if (!tokens.every((t) => hay.includes(t))) return false
    }
    if (filter.accords.size > 0 || filter.include.size > 0 || filter.exclude.size > 0) {
      const terms = new Set(p.v.i)
      for (const t of filter.accords) if (!terms.has(t)) return false
      for (const t of filter.include) if (!terms.has(t)) return false
      for (const t of filter.exclude) if (terms.has(t)) return false
    }
    return true
  })

  const bayes = (p: Perfume) => ctx.metrics.get(p.id)?.bayesian ?? -1
  const conf = (p: Perfume) => ctx.metrics.get(p.id)?.confidence.value ?? 0
  const appeal = (p: Perfume) => ctx.metrics.get(p.id)?.massAppeal.value ?? -1
  const tie = (a: Perfume, b: Perfume) => b.votes - a.votes || a.name.localeCompare(b.name, 'es')
  const by: Record<ExploreSort, (a: Perfume, b: Perfume) => number> = {
    relevance:
      ctx.affinity.size > 0
        ? (a, b) => (ctx.affinity.get(b.id) ?? 0) - (ctx.affinity.get(a.id) ?? 0) || tie(a, b)
        : (a, b) => conf(b) * (0.5 + 0.5 * b.pop) - conf(a) * (0.5 + 0.5 * a.pop) || tie(a, b),
    massAppeal: (a, b) => appeal(b) - appeal(a) || tie(a, b),
    // Sin votos (suplementos) van al final: no tienen valoración y no se les inventa una.
    rating: (a, b) => bayes(b) - bayes(a) || tie(a, b),
    recent: (a, b) => (b.year ?? -1) - (a.year ?? -1) || tie(a, b),
  }
  return out.sort(by[filter.sort])
}
