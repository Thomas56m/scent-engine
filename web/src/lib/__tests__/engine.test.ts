import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { composite, confidence as confCfg, layerWeights } from '../../config/engineConfig'
import { buildContextIndex } from '../context'
import { customToPerfume } from '../custom'
import { compositeWeights, LayeredProfile, noveltyThreshold, prepare, rank, sharedNotes } from '../engine'
import { bayesian, buildMetricsIndex, catalogStats, confidenceOf, massAppealOf, normalizedEntropy } from '../metrics'
import { pyramidOf } from '../pyramid'
import {
  buildVector,
  computeIdf,
  hydrate,
  LAYER_BIT,
  layerWeightOf,
  PerfumeDbSchema,
  type Perfume,
  type Segment,
} from '../schema'

// Vocabulario de juguete: notas y acordes.
const VOCAB = ['a:woody', 'a:sweet', 'a:fresh', 'a:animal', 'a:citrus', 'n:vanilla', 'n:musk', 'n:bergamot', 'n:oud', 'n:lemon']
const T = Object.fromEntries(VOCAB.map((t, i) => [t, i])) as Record<string, number>
const IDF = new Float64Array(VOCAB.length).fill(1)

function perfume(id: string, terms: Record<string, number>, extra: Partial<Perfume> = {}): Perfume {
  const keys = Object.keys(terms)
  const built = buildVector(keys.map((k) => T[k]!), keys.map((k) => terms[k]!), IDF)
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
    tier: 'mid_range',
    classBasis: 'house',
    ...built,
    ...extra,
  }
}

describe('TF-IDF por capas', () => {
  it('IDF(t) = ln((N + 1) / (df + 1)) + 1', () => {
    const idf = computeIdf(3, [[0, 1], [0], [0, 2]])
    expect(idf[0]).toBeCloseTo(Math.log(4 / 4) + 1)
    expect(idf[1]).toBeCloseTo(Math.log(4 / 2) + 1)
    expect(idf[2]).toBeCloseTo(Math.log(4 / 2) + 1)
  })

  it('aplica los pesos de capa configurados', () => {
    expect(layerWeightOf(1)).toBe(layerWeights.top)
    expect(layerWeightOf(2)).toBe(layerWeights.heart)
    expect(layerWeightOf(3)).toBe(layerWeights.base)
    expect(layerWeightOf(4)).toBe(layerWeights.untiered)
    expect(layerWeightOf(10)).toBeCloseTo(layerWeights.accord)
    expect(layerWeightOf(12)).toBeCloseTo(layerWeights.accord * 0.8)
    expect(layerWeightOf(39)).toBeCloseTo(layerWeights.accord * 0.2) // tope inferior
    expect(layerWeights.base).toBeGreaterThan(layerWeights.heart)
    expect(layerWeights.heart).toBeGreaterThan(layerWeights.top)
  })

  it('normaliza el vector (L2) y registra las capas presentes', () => {
    const p = perfume('x', { 'n:vanilla': 3, 'n:bergamot': 1, 'a:sweet': 10 })
    expect(Math.hypot(...p.v.w)).toBeCloseTo(1)
    expect(p.layers).toBe(LAYER_BIT.base | LAYER_BIT.top | LAYER_BIT.accord)
    expect([...p.v.i]).toEqual([...p.v.i].sort((a, b) => a - b))
  })

  it('re-normaliza por capas: una pirámide incompleta no se castiga por lo que falta', () => {
    const owned = perfume('owned', { 'a:woody': 10, 'a:sweet': 11, 'n:vanilla': 3, 'n:musk': 3, 'n:bergamot': 1 })
    const accordsOnly = perfume('acc', { 'a:woody': 10, 'a:sweet': 11 })
    const profile = new LayeredProfile([owned])
    // Con un coseno simple la similitud quedaría limitada por la masa de notas del perfil.
    expect(profile.affinity(accordsOnly)).toBeCloseTo(1, 5)
    const unrelated = perfume('far', { 'a:fresh': 10, 'n:lemon': 1 })
    expect(profile.affinity(unrelated)).toBe(0)
    expect(profile.accordAffinity(accordsOnly)).toBeCloseTo(1, 5)
  })

  it('las notas sin capa del perfil cuentan contra notas con capa', () => {
    const custom = perfume('c', { 'n:vanilla': 4, 'a:sweet': 10 })
    const candidate = perfume('cand', { 'n:vanilla': 3, 'a:sweet': 10 })
    expect(new LayeredProfile([custom]).affinity(candidate)).toBeGreaterThan(0.95)
  })
})

describe('Confianza bayesiana (C)', () => {
  it('encoge hacia la media con pocos votos', () => {
    expect(bayesian(10, 1, 7.4, 40)).toBeCloseTo((10 + 40 * 7.4) / 41)
    expect(bayesian(9, 5000, 7.4, 40)).toBeGreaterThan(8.9)
  })

  it('usa el prior neutro C₀ sin votos y nunca inventa una calificación', () => {
    const stats = catalogStats([perfume('a', { 'a:woody': 10 }), perfume('b', { 'a:sweet': 10 }, { rating: 8.5, votes: 300 })])
    const supplement = perfume('s', { 'a:woody': 10 }, { rating: null, votes: 0, origin: 'supplement' })
    const out = confidenceOf(supplement, stats)
    expect(out.bayesian).toBeNull()
    expect(out.confidence).toEqual({ value: confCfg.neutralPrior, provenance: 'estimated' })
    const rated = confidenceOf(perfume('r', { 'a:woody': 10 }, { rating: 8.5, votes: 300 }), stats)
    expect(rated.confidence.provenance).toBe('observed')
    expect(rated.confidence.value).toBeGreaterThanOrEqual(0)
    expect(rated.confidence.value).toBeLessThanOrEqual(1)
  })
})

describe('Índice de aceptación (M), gradual', () => {
  const perfumes = [
    perfume('fresh', { 'a:fresh': 10, 'a:citrus': 11 }),
    perfume('animal', { 'a:animal': 10, 'a:woody': 11 }),
    perfume('woodyOud', { 'a:woody': 10, 'a:sweet': 11, 'n:oud': 3 }),
  ]
  const contexts = buildContextIndex(perfumes, VOCAB)
  const neutral = { value: 0.5, provenance: 'estimated' as const }

  it('puntúa en proporción, sin vetos binarios', () => {
    const [fresh = 0, animal = 0, oud = 0] = perfumes.map((p) => massAppealOf(p, contexts.get(p.id), neutral).value ?? 0)
    expect(animal).toBeGreaterThan(0)
    expect(fresh).toBeGreaterThan(animal)
    expect(oud).toBeGreaterThan(animal)
  })

  it('entropía normalizada: 1 si es uniforme y 0 si se concentra', () => {
    expect(normalizedEntropy([1, 1, 1, 1])).toBeCloseTo(1)
    expect(normalizedEntropy([1, 0, 0, 0])).toBe(0)
  })

  it('sin acordes ni votos no hay datos suficientes', () => {
    const p = perfume('bare', { 'n:musk': 3 }, { rating: null, votes: 0 })
    const out = massAppealOf(p, buildContextIndex([p], VOCAB).get('bare'), neutral)
    expect(out.provenance).toBe('insufficient_data')
    expect(out.value).toBeNull()
  })
})

describe('Puntuación compuesta S', () => {
  it('los pesos suman 1 y «Joyas ocultas» baja w_c de forma continua', () => {
    for (const on of [true, false]) {
      let prev = Infinity
      for (const h of [0, 0.25, 0.5, 0.75, 1]) {
        const w = compositeWeights(on, h)
        expect(w.affinity + w.confidence + w.massAppeal).toBeCloseTo(1)
        expect(w.confidence).toBeLessThan(prev)
        prev = w.confidence
      }
    }
    expect(compositeWeights(false, 0.5).massAppeal).toBe(0)
    expect(compositeWeights(true, 0)).toEqual(composite.massAppealOn)
  })

  it('umbral de novedad τ(ν) = 0,97 − 0,37ν', () => {
    expect(noveltyThreshold(0)).toBeCloseTo(0.97)
    expect(noveltyThreshold(1)).toBeCloseTo(0.6)
  })
})

describe('rank()', () => {
  const owned = perfume('owned', { 'a:woody': 10, 'a:sweet': 11, 'n:vanilla': 3 })
  const clone = perfume('clone', { 'a:woody': 10, 'a:sweet': 11, 'n:vanilla': 3 })
  const close = perfume('close', { 'a:woody': 10, 'a:sweet': 11, 'n:musk': 3 })
  const crowd = perfume('crowd', { 'a:woody': 10, 'a:fresh': 11, 'n:bergamot': 1 }, { rating: 8.8, votes: 2000, pop: 0.95 })
  const niche = perfume('niche', { 'a:woody': 10, 'a:animal': 11, 'n:oud': 3 }, { rating: 6.2, votes: 20, pop: 0.1 })
  const far = perfume('far', { 'a:citrus': 10, 'n:lemon': 1 })
  const all = [owned, clone, close, crowd, niche, far]
  const contexts = buildContextIndex(all, VOCAB)
  const metrics = buildMetricsIndex(all, contexts, { vocab: VOCAB }, catalogStats(all))
  const prepared = prepare(all, new Set(['owned']))

  it('descarta duplicados olfativos y lo que no se parece', () => {
    const ids = rank(prepared, contexts, metrics, { k: 10, novelty: 0.4 }).map((r) => r.perfume.id)
    expect(ids).not.toContain('clone')
    expect(ids).not.toContain('owned')
    expect(ids).not.toContain('far')
    expect(ids).toContain('close')
  })

  it('respeta la lista negra', () => {
    const ids = rank(prepared, contexts, metrics, { k: 10, excluded: new Set([T['n:musk']!]) }).map((r) => r.perfume.id)
    expect(ids).not.toContain('close')
  })

  it('«Compra segura» y la confianza favorecen lo valorado; «Joyas ocultas» lo contrario', () => {
    const safe = rank(prepared, contexts, metrics, { k: 10, massAppeal: true, hiddenGems: 0 })
    const gems = rank(prepared, contexts, metrics, { k: 10, massAppeal: false, hiddenGems: 1 })
    const pos = (list: typeof safe, id: string) => list.findIndex((r) => r.perfume.id === id)
    expect(pos(safe, 'crowd')).toBeLessThan(pos(safe, 'niche'))
    expect(pos(gems, 'niche')).toBeLessThan(pos(gems, 'crowd'))
  })

  it('cada recomendación trae su desglose en [0, 1]', () => {
    for (const r of rank(prepared, contexts, metrics, { k: 10, massAppeal: true })) {
      expect(r.breakdown.relevance).toBeGreaterThanOrEqual(0)
      expect(r.breakdown.relevance).toBeLessThanOrEqual(1)
      expect(r.breakdown.confidence).toBeLessThanOrEqual(1)
      expect(r.affinity).toBeLessThanOrEqual(1)
    }
  })

  it('notas en común: solo las que existen en la colección', () => {
    expect(sharedNotes(close, [owned], VOCAB)).toEqual([])
    expect(sharedNotes(clone, [owned], VOCAB)).toEqual(['vanilla'])
  })
})

describe('Pirámide y procedencia', () => {
  it('reconstruye la pirámide desde los códigos y marca datos parciales', () => {
    const p = perfume('p', { 'n:bergamot': 1, 'n:vanilla': 3, 'n:musk': 4, 'a:sweet': 10 })
    expect(pyramidOf(p, { vocab: VOCAB })).toEqual({ top: ['Bergamot'], heart: [], base: ['Vanilla'] })
    const m = buildMetricsIndex([p], buildContextIndex([p], VOCAB), { vocab: VOCAB }, catalogStats([p])).get('p')!
    expect(m.pyramid.partial).toBe(true)
    expect(m.pyramid.provenance).toBe('observed')
    expect(m.longevity.provenance).toBe('estimated')
  })

  it('sin pirámide ni concentración, duración y estela quedan sin datos', () => {
    const p = perfume('acc', { 'a:woody': 10 })
    const m = buildMetricsIndex([p], buildContextIndex([p], VOCAB), { vocab: VOCAB }, catalogStats([p])).get('acc')!
    expect(m.pyramid.provenance).toBe('insufficient_data')
    expect(m.longevity).toEqual({ value: null, provenance: 'insufficient_data', label: null })
  })

  it('las fragancias personalizadas usan códigos sin capa y el IDF del catálogo', () => {
    const termIndex = new Map(VOCAB.map((t, i) => [t, i]))
    const p = customToPerfume({ id: 'c-0123456789', name: 'Mía', brand: 'Yo', accords: ['sweet', 'woody'], notes: ['vanilla', 'xyz'] }, termIndex, { idf: IDF })
    expect(p.layers).toBe(LAYER_BIT.untiered | LAYER_BIT.accord)
    expect(p.v.i).toHaveLength(3)
    expect(p.segment).toBeNull()
    expect(p.rating).toBeNull()
  })
})

describe('Contrato de datos', () => {
  it('perfumes_db.json generado por el pipeline pasa el esquema zod v4', () => {
    const raw = JSON.parse(readFileSync(fileURLToPath(new URL('../../../public/data/perfumes_db.json', import.meta.url)), 'utf8'))
    const parsed = PerfumeDbSchema.safeParse(raw)
    expect(parsed.success, parsed.success ? '' : JSON.stringify(parsed.error.issues.slice(0, 3))).toBe(true)
    if (!parsed.success) return
    const db = hydrate(parsed.data)
    expect(db.perfumes.length).toBeGreaterThan(10_000)
    // Los suplementos nunca traen calificación ni votos.
    for (const p of db.perfumes.filter((x) => x.origin === 'supplement')) {
      expect(p.rating).toBeNull()
      expect(p.votes).toBe(0)
    }
    // Ninguna URL externa en el catálogo.
    expect(JSON.stringify(raw)).not.toMatch(/https?:\/\/(?!huggingface\.co\/datasets)/)
  })

  it('rechaza el formato antiguo (v3) y campos desconocidos', () => {
    expect(PerfumeDbSchema.safeParse({ version: 3 }).success).toBe(false)
  })
})
