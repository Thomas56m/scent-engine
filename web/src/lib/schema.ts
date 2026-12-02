import { z } from 'zod'
import { accordDecay, layerWeights } from '../config/engineConfig'

/**
 * Formato de transporte (esquema v4) que genera pipeline/build_dataset.py.
 * Es compacto: diccionarios de marcas y concentraciones, tuplas posicionales y, por cada término
 * (nota o acorde), un código de capa en vez de un peso. Los pesos TF-IDF se calculan aquí, en el
 * navegador, con las constantes de config/engineConfig.ts. Todo JSON que entra a la app se valida
 * aquí antes de usarse.
 */

const MAX_PERFUMES = 50_000
const MAX_VOCAB = 20_000

const index = z.number().int().nonnegative()
const PerfumeId = z.string().regex(/^[0-9a-z]{1,13}$/)

/** Rótulo con el que la interfaz marca los suplementos curados (Ley 1480: origen claro). */
export const SUPPLEMENT_ORIGIN = 'suplemento curado'

export const SEGMENTS = ['designer', 'niche', 'arab', 'classic'] as const
export const TIERS = ['accessible', 'mid_range', 'luxury_niche'] as const
export const CLASS_BASES = ['house', 'manual', 'heuristic'] as const
export const CREATORS = ['gus-fragrance', 'el-veritas'] as const
export const CREATOR_TAGS = ['reviewed'] as const

export type Segment = (typeof SEGMENTS)[number]
export type PositioningTier = (typeof TIERS)[number]
export type ClassBasis = (typeof CLASS_BASES)[number]
export type CreatorId = (typeof CREATORS)[number]

/** Códigos de capa: 1 salida, 2 corazón, 3 fondo, 4 sin capa; acordes 10 + posición (máx. 39). */
export const LAYER_CODES = { top: 1, heart: 2, base: 3, untiered: 4, accordBase: 10, accordMax: 39 } as const

export const PerfumeTupleSchema = z.tuple([
  PerfumeId, // id
  z.string().min(1).max(200), // nombre
  index, // marca (índice en brands)
  index.nullable(), // concentración (índice en concentrations)
  z.number().int().min(1700).max(2100).nullable(), // año
  z.number().min(0).max(10).nullable(), // rating
  z.number().int().nonnegative(), // votos
  z.array(index).min(1).max(200), // índices del vocabulario
  z.array(z.number().int().min(1).max(LAYER_CODES.accordMax)).min(1).max(200), // códigos de capa
  z.number().int().min(0).max(SEGMENTS.length - 1), // segmento
  z.number().int().min(0).max(TIERS.length - 1).nullable(), // posicionamiento orientativo
  z.number().int().min(0).max(CLASS_BASES.length - 1), // base de la clasificación
])

export const PerfumeDbSchema = z
  .strictObject({
    version: z.literal(4),
    generatedAt: z.string().max(40),
    license: z.string().max(80),
    source: z.string().max(300),
    sourceUrl: z.url({ protocol: /^https$/ }),
    ratingScale: z.number().positive().max(100),
    minVotes: z.number().int().nonnegative().max(10_000),
    layerCodes: z.strictObject({
      top: z.literal(LAYER_CODES.top),
      heart: z.literal(LAYER_CODES.heart),
      base: z.literal(LAYER_CODES.base),
      untiered: z.literal(LAYER_CODES.untiered),
      accordBase: z.literal(LAYER_CODES.accordBase),
      accordMax: z.literal(LAYER_CODES.accordMax),
    }),
    fields: z.array(z.string().max(20)).max(20),
    segments: z.tuple([z.literal('designer'), z.literal('niche'), z.literal('arab'), z.literal('classic')]),
    tiers: z.tuple([z.literal('accessible'), z.literal('mid_range'), z.literal('luxury_niche')]),
    bases: z.tuple([z.literal('house'), z.literal('manual'), z.literal('heuristic')]),
    vocab: z.array(z.string().min(3).max(82).regex(/^[an]:/)).max(MAX_VOCAB),
    brands: z.array(z.string().min(1).max(120)),
    concentrations: z.array(z.string().min(1).max(80)),
    perfumes: z.array(PerfumeTupleSchema).max(MAX_PERFUMES),
    /** Suplementos curados: añadidos a mano desde fichas públicas, sin votos ni calificación. */
    supplements: z.strictObject({
      origin: z.literal(SUPPLEMENT_ORIGIN),
      note: z.string().max(300),
      ids: z.array(PerfumeId).max(1_000),
    }),
    /** Etiquetas curadas de creadores: [id, creador, etiqueta]. Sin URLs, citas ni calificaciones. */
    creatorPicks: z.strictObject({
      creators: z.tuple([z.literal('gus-fragrance'), z.literal('el-veritas')]),
      tags: z.tuple([z.literal('reviewed')]),
      picks: z
        .array(z.tuple([PerfumeId, z.number().int().min(0).max(CREATORS.length - 1), z.number().int().min(0).max(CREATOR_TAGS.length - 1)]))
        .max(2_000),
    }),
  })
  .superRefine((db, ctx) => {
    const ids = new Set<string>()
    for (const [n, p] of db.perfumes.entries()) {
      const [id, , brand, concentration, , rating, , idx, codes] = p
      const problem =
        ids.has(id) ? 'id duplicado'
        : brand >= db.brands.length ? 'marca fuera de rango'
        : concentration !== null && concentration >= db.concentrations.length ? 'concentración fuera de rango'
        : rating !== null && rating > db.ratingScale ? 'rating fuera de escala'
        : idx.length !== codes.length ? 'índices y códigos con distinta longitud'
        : idx.some((i) => i >= db.vocab.length) ? 'índice fuera del vocabulario'
        : idx.some((i, k) => {
            const term = db.vocab[i] ?? ''
            const code = codes[k] ?? 0
            // Notas con código 1–4; acordes con 10 o más. Un término no puede cambiar de tipo.
            return term.startsWith('a:') ? code < LAYER_CODES.accordBase : code > LAYER_CODES.untiered
          }) ? 'código de capa incoherente con el término'
        : null
      if (problem) {
        ctx.addIssue({ code: 'custom', path: ['perfumes', n], message: problem })
        return
      }
      ids.add(id)
    }
    const byId = new Map(db.perfumes.map((p) => [p[0], p]))
    for (const [n, id] of db.supplements.ids.entries()) {
      const p = byId.get(id)
      const problem =
        !p ? 'suplemento sin perfume'
        : p[5] !== null || p[6] !== 0 ? 'un suplemento no puede traer calificación ni votos'
        : null
      if (problem) ctx.addIssue({ code: 'custom', path: ['supplements', 'ids', n], message: problem })
    }
    for (const [n, pick] of db.creatorPicks.picks.entries()) {
      if (!byId.has(pick[0])) ctx.addIssue({ code: 'custom', path: ['creatorPicks', 'picks', n], message: 'etiqueta sin perfume' })
    }
  })

export type PerfumeDbWire = z.infer<typeof PerfumeDbSchema>

/** Vector disperso normalizado (L2): índices del vocabulario y sus pesos. */
export interface SparseVector {
  i: readonly number[]
  w: readonly number[]
}

/**
 * De dónde sale un perfume: el dataset de Parfumo, un suplemento curado del catálogo o una fragancia
 * personalizada que el usuario creó en su navegador (lib/custom.ts).
 */
export type PerfumeOrigin = 'parfumo' | 'supplement' | 'custom'

/** Capas presentes en un perfume, como máscara de bits. */
export const LAYER_BIT = { top: 1, heart: 2, base: 4, untiered: 8, accord: 16 } as const
export type LayerName = keyof typeof LAYER_BIT

/** Modelo de dominio que usa el motor, ya hidratado desde el formato de transporte. */
export interface Perfume {
  id: string
  name: string
  brand: string
  concentration: string | null
  year: number | null
  rating: number | null
  votes: number
  /**
   * Popularidad amortiguada: ln(1 + votos) / ln(1 + votos_max), en [0, 1]. Los suplementos curados
   * no tienen votos y reciben la mediana del catálogo: ni se premian como «joya oculta» ni se hunden.
   */
  pop: number
  origin: PerfumeOrigin
  /** Segmento por casa; null en las fragancias personalizadas (no las clasificamos). */
  segment: Segment | null
  /** Posicionamiento orientativo por casa; null si no hay datos para clasificarlo. */
  tier: PositioningTier | null
  classBasis: ClassBasis
  /** Vector TF-IDF ponderado por capa, normalizado (L2). Índices ordenados. */
  v: SparseVector
  /** Código de capa de cada término de `v` (mismo orden). */
  codes: readonly number[]
  /** Capas presentes (LAYER_BIT). */
  layers: number
}

export interface PerfumeDb {
  generatedAt: string
  license: string
  source: string
  sourceUrl: string
  ratingScale: number
  minVotes: number
  vocab: readonly string[]
  /** IDF de cada término del vocabulario, calculado sobre el catálogo. */
  idf: Float64Array
  perfumes: readonly Perfume[]
  supplementNote: string
  /** Etiquetas curadas de creadores por ID de perfume. */
  creatorPicks: ReadonlyMap<string, readonly CreatorId[]>
}

export function layerOfCode(code: number): LayerName {
  if (code >= LAYER_CODES.accordBase) return 'accord'
  return code === LAYER_CODES.top ? 'top' : code === LAYER_CODES.heart ? 'heart' : code === LAYER_CODES.base ? 'base' : 'untiered'
}

/** Peso de un término antes del IDF: peso de su capa y, si es un acorde, decaimiento por posición. */
export function layerWeightOf(code: number): number {
  const layer = layerOfCode(code)
  if (layer !== 'accord') return layerWeights[layer]
  const rank = code - LAYER_CODES.accordBase
  return layerWeights.accord * Math.max(accordDecay.floor, 1 - accordDecay.step * rank)
}

/** IDF(t) = ln((N + 1) / (df(t) + 1)) + 1, sobre los perfumes del catálogo. */
export function computeIdf(vocabSize: number, docs: readonly (readonly number[])[]): Float64Array {
  const df = new Float64Array(vocabSize)
  for (const terms of docs) for (const t of terms) df[t] = (df[t] ?? 0) + 1
  const n = docs.length
  const idf = new Float64Array(vocabSize)
  for (let t = 0; t < vocabSize; t++) idf[t] = Math.log((n + 1) / ((df[t] ?? 0) + 1)) + 1
  return idf
}

/** Construye el vector TF-IDF por capas (L2) de una lista de términos con su código. */
export function buildVector(
  terms: readonly number[],
  codes: readonly number[],
  idf: Float64Array,
): { v: SparseVector; codes: number[]; layers: number } {
  const order = terms.map((_, k) => k).sort((a, b) => terms[a]! - terms[b]!)
  const i: number[] = []
  const raw: number[] = []
  const sortedCodes: number[] = []
  let layers = 0
  for (const k of order) {
    const t = terms[k]!
    const code = codes[k]!
    i.push(t)
    sortedCodes.push(code)
    raw.push(layerWeightOf(code) * (idf[t] ?? 1))
    layers |= LAYER_BIT[layerOfCode(code)]
  }
  const length = Math.hypot(...raw)
  return { v: { i, w: raw.map((w) => (length > 0 ? w / length : 0)) }, codes: sortedCodes, layers }
}

/** Convierte el formato compacto en objetos listos para el motor (TF-IDF por capas y popularidad). */
export function hydrate(wire: PerfumeDbWire): PerfumeDb {
  const supplements = new Set(wire.supplements.ids)
  const maxVotes = wire.perfumes.reduce((m, p) => Math.max(m, p[6]), 0)
  const maxLog = Math.log1p(maxVotes)
  const popOf = (votes: number) => (maxLog > 0 ? Math.log1p(votes) / maxLog : 0)
  const catalogPops = wire.perfumes
    .filter((p) => !supplements.has(p[0]))
    .map((p) => popOf(p[6]))
    .sort((a, b) => a - b)
  const medianPop = catalogPops[Math.floor(catalogPops.length / 2)] ?? 0
  const idf = computeIdf(wire.vocab.length, wire.perfumes.map((p) => p[7]))

  const perfumes = wire.perfumes.map(
    ([id, name, brand, concentration, year, rating, votes, idx, codes, segment, tier, basis]): Perfume => {
      const supplement = supplements.has(id)
      const built = buildVector(idx, codes, idf)
      return {
        id,
        name,
        brand: wire.brands[brand]!,
        concentration: concentration === null ? null : wire.concentrations[concentration]!,
        year,
        rating,
        votes,
        pop: supplement ? medianPop : popOf(votes),
        origin: supplement ? 'supplement' : 'parfumo',
        segment: SEGMENTS[segment]!,
        tier: tier === null ? null : TIERS[tier]!,
        classBasis: CLASS_BASES[basis]!,
        v: built.v,
        codes: built.codes,
        layers: built.layers,
      }
    },
  )

  const picks = new Map<string, CreatorId[]>()
  for (const [id, creator] of wire.creatorPicks.picks) {
    const list = picks.get(id) ?? []
    const c = CREATORS[creator]!
    if (!list.includes(c)) list.push(c)
    picks.set(id, list)
  }

  return {
    generatedAt: wire.generatedAt,
    license: wire.license,
    source: wire.source,
    sourceUrl: wire.sourceUrl,
    ratingScale: wire.ratingScale,
    minVotes: wire.minVotes,
    vocab: wire.vocab,
    idf,
    perfumes,
    supplementNote: wire.supplements.note,
    creatorPicks: picks,
  }
}
