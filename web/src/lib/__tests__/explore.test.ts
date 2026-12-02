import { describe, expect, it } from 'vitest'
import { workspaceFromHash } from '../../components/workspaceNav'
import { creatorSearchUrl } from '../creators'
import { buildHaystacks, EMPTY_FILTER, explore, isFilterEmpty, type ExploreFilter } from '../explore'
import type { MetricsIndex, PerfumeMetrics } from '../metrics'
import { buildVector, type Perfume, type PositioningTier, type Segment } from '../schema'

const VOCAB = ['a:woody', 'a:sweet', 'n:vanilla', 'n:oud', 'n:bergamot']
const T = Object.fromEntries(VOCAB.map((t, i) => [t, i])) as Record<string, number>
const IDF = new Float64Array(VOCAB.length).fill(1)

function perfume(id: string, terms: Record<string, number>, extra: Partial<Perfume> = {}): Perfume {
  const keys = Object.keys(terms)
  return {
    id,
    name: id,
    brand: 'Casa',
    concentration: null,
    year: 2020,
    rating: 7.5,
    votes: 100,
    pop: 0.5,
    origin: 'parfumo',
    segment: 'designer' as Segment,
    tier: 'mid_range' as PositioningTier,
    classBasis: 'house',
    ...buildVector(keys.map((k) => T[k]!), keys.map((k) => terms[k]!), IDF),
    ...extra,
  }
}

const P = [
  perfume('Ámbar Nocturno', { 'a:sweet': 10, 'n:vanilla': 3 }, { segment: 'arab', tier: 'accessible', year: 2025, votes: 40 }),
  perfume('Oud Real', { 'a:woody': 10, 'n:oud': 3 }, { segment: 'niche', tier: 'luxury_niche', year: 2019, votes: 900 }),
  perfume('Cítrico', { 'a:woody': 11, 'n:bergamot': 1 }, { year: 2010, votes: 300 }),
  perfume('Nuevo sin votos', { 'a:sweet': 10, 'n:oud': 3 }, { origin: 'supplement', rating: null, votes: 0, year: 2026, tier: null }),
]

function metric(bayes: number | null, appeal: number): PerfumeMetrics {
  return {
    bayesian: bayes,
    confidence: { value: bayes === null ? 0.5 : bayes / 10, provenance: bayes === null ? 'estimated' : 'observed' },
    massAppeal: { value: appeal, provenance: 'estimated', parts: { consensus: null, versatility: null, pleasantness: null } },
  } as unknown as PerfumeMetrics
}
const METRICS: MetricsIndex = new Map([
  ['Ámbar Nocturno', metric(7, 0.8)],
  ['Oud Real', metric(8.2, 0.3)],
  ['Cítrico', metric(7.5, 0.6)],
  ['Nuevo sin votos', metric(null, 0.9)],
])
const ctx = { haystacks: buildHaystacks(P), metrics: METRICS, affinity: new Map<string, number>() }
const run = (patch: Partial<ExploreFilter>) => explore(P, { ...EMPTY_FILTER, ...patch }, ctx).map((p) => p.id)

describe('Explorador del catálogo', () => {
  it('sin filtros devuelve todo', () => {
    expect(isFilterEmpty(EMPTY_FILTER)).toBe(true)
    expect(run({})).toHaveLength(P.length)
  })

  it('busca sin tildes ni mayúsculas', () => {
    expect(run({ query: 'ambar' })).toEqual(['Ámbar Nocturno'])
    expect(run({ query: 'CITRICO 2010' })).toEqual(['Cítrico'])
  })

  it('filtra por segmento y posicionamiento (sin tier no pasa un filtro de tier)', () => {
    expect(run({ segments: new Set(['arab', 'niche'] as const) }).sort()).toEqual(['Oud Real', 'Ámbar Nocturno'])
    expect(run({ tiers: new Set(['luxury_niche'] as const) })).toEqual(['Oud Real'])
    expect(run({ tiers: new Set(['mid_range', 'accessible'] as const) })).not.toContain('Nuevo sin votos')
  })

  it('exige acordes y notas incluidas y descarta las excluidas', () => {
    expect(run({ accords: new Set([T['a:woody']!]) }).sort()).toEqual(['Cítrico', 'Oud Real'])
    expect(run({ include: new Set([T['n:oud']!]) }).sort()).toEqual(['Nuevo sin votos', 'Oud Real'])
    expect(run({ exclude: new Set([T['n:oud']!]) }).sort()).toEqual(['Cítrico', 'Ámbar Nocturno'])
  })

  it('ordena por valoración (sin votos al final), aceptación y fecha', () => {
    expect(run({ sort: 'rating' })).toEqual(['Oud Real', 'Cítrico', 'Ámbar Nocturno', 'Nuevo sin votos'])
    expect(run({ sort: 'massAppeal' })[0]).toBe('Nuevo sin votos')
    expect(run({ sort: 'recent' })).toEqual(['Nuevo sin votos', 'Ámbar Nocturno', 'Oud Real', 'Cítrico'])
  })

  it('relevancia usa la afinidad con la colección si existe', () => {
    const affinity = new Map([['Cítrico', 0.9], ['Oud Real', 0.2]])
    expect(explore(P, EMPTY_FILTER, { ...ctx, affinity })[0]?.id).toBe('Cítrico')
  })
})

describe('Enlaces de búsqueda de creadores', () => {
  it('solo lleva nombre y marca, codificados con URLSearchParams', () => {
    const url = new URL(creatorSearchUrl('tiktok', 'Gus Fragrance', { name: 'Khamrah & Co <x>', brand: 'Lattafa' }))
    expect(url.origin).toBe('https://www.tiktok.com')
    expect(url.pathname).toBe('/search')
    expect(url.searchParams.get('q')).toBe('Gus Fragrance Lattafa Khamrah & Co <x>')
    expect([...url.searchParams.keys()]).toEqual(['q'])
  })

  it('YouTube usa search_query y recorta consultas largas', () => {
    const url = new URL(creatorSearchUrl('youtube', 'reseña perfume', { name: 'x'.repeat(400), brand: 'Casa' }))
    expect(url.origin).toBe('https://www.youtube.com')
    expect(url.searchParams.get('search_query')!.length).toBeLessThanOrEqual(200)
  })
})

describe('Anclas de las pestañas', () => {
  it('resuelve anclas nuevas y antiguas y no captura las legales', () => {
    expect(workspaceFromHash('#explorar')).toBe('explorar')
    expect(workspaceFromHash('#recomendados')).toBe('descubrir')
    expect(workspaceFromHash('#coleccion')).toBe('coleccion')
    expect(workspaceFromHash('#comparador')).toBe('comparador')
    expect(workspaceFromHash('#privacidad')).toBeNull()
    expect(workspaceFromHash('')).toBeNull()
  })
})
