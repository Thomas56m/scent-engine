import { z } from 'zod'

/**
 * Formato de transporte (esquema v3) que genera pipeline/build_dataset.py.
 * Es compacto: diccionarios de marcas y concentraciones, tuplas posicionales y pesos enteros.
 * Todo JSON que entra a la app se valida aquí antes de usarse.
 */

const MAX_PERFUMES = 50_000
const MAX_VOCAB = 20_000

const index = z.number().int().nonnegative()
const PerfumeId = z.string().regex(/^[0-9a-z]{1,13}$/)

/** Rótulo con el que la interfaz marca los suplementos curados (Ley 1480: origen claro). */
export const SUPPLEMENT_ORIGIN = 'suplemento curado'

export const PerfumeTupleSchema = z.tuple([
  PerfumeId, // id
  z.string().min(1).max(200), // nombre
  index, // marca (índice en brands)
  index.nullable(), // concentración (índice en concentrations)
  z.number().int().min(1700).max(2100).nullable(), // año
  z.number().min(0).max(10).nullable(), // rating
  z.number().int().nonnegative(), // votos
  z.array(index).min(1).max(200), // índices del vector
  z.array(z.number().int().positive().max(10_000)).min(1).max(200), // pesos enteros
])

export const PerfumeDbSchema = z
  .strictObject({
    version: z.literal(3),
    generatedAt: z.string().max(40),
    license: z.string().max(80),
    source: z.string().max(300),
    sourceUrl: z.url({ protocol: /^https$/ }),
    ratingScale: z.number().positive().max(100),
    weightScale: z.number().int().positive(),
    weights: z.strictObject({
      top: z.number(),
      heart: z.number(),
      base: z.number(),
      accord: z.number(),
      untiered: z.number(),
    }),
    fields: z.array(z.string()),
    vocab: z.array(z.string().min(1).max(80)).max(MAX_VOCAB),
    brands: z.array(z.string().min(1).max(120)),
    concentrations: z.array(z.string().min(1).max(80)),
    perfumes: z.array(PerfumeTupleSchema).max(MAX_PERFUMES),
    /** Suplementos curados: añadidos a mano desde fichas públicas, sin votos ni calificación. */
    supplements: z.strictObject({
      origin: z.literal(SUPPLEMENT_ORIGIN),
      note: z.string().max(300),
      ids: z.array(PerfumeId).max(1_000),
    }),
  })
  .superRefine((db, ctx) => {
    const ids = new Set<string>()
    for (const [n, p] of db.perfumes.entries()) {
      const [id, , brand, concentration, , rating, , idx, weights] = p
      const problem =
        ids.has(id) ? 'id duplicado'
        : brand >= db.brands.length ? 'marca fuera de rango'
        : concentration !== null && concentration >= db.concentrations.length ? 'concentración fuera de rango'
        : rating !== null && rating > db.ratingScale ? 'rating fuera de escala'
        : idx.length !== weights.length ? 'índices y pesos con distinta longitud'
        : idx.some((i) => i >= db.vocab.length) ? 'índice fuera del vocabulario'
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
  v: SparseVector
  /** Pesos enteros originales (peso × weightScale): permiten reconstruir la pirámide olfativa. */
  raw: readonly number[]
}

export interface PerfumeDb {
  generatedAt: string
  license: string
  source: string
  sourceUrl: string
  ratingScale: number
  weightScale: number
  weights: PerfumeDbWire['weights']
  vocab: readonly string[]
  perfumes: readonly Perfume[]
  supplementNote: string
}

/** Convierte el formato compacto en objetos listos para el motor (normaliza vectores y popularidad). */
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
  const perfumes = wire.perfumes.map(
    ([id, name, brand, concentration, year, rating, votes, idx, weights]): Perfume => {
      const length = Math.hypot(...weights)
      const supplement = supplements.has(id)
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
        v: { i: idx, w: weights.map((w) => w / length) },
        raw: weights,
      }
    },
  )
  return {
    generatedAt: wire.generatedAt,
    license: wire.license,
    source: wire.source,
    sourceUrl: wire.sourceUrl,
    ratingScale: wire.ratingScale,
    weightScale: wire.weightScale,
    weights: wire.weights,
    vocab: wire.vocab,
    perfumes,
    supplementNote: wire.supplements.note,
  }
}
