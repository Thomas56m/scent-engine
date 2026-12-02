import { z } from 'zod'

/**
 * Formato de transporte (esquema v2) que genera pipeline/build_dataset.py.
 * Es compacto: diccionarios de marcas y concentraciones, tuplas posicionales y pesos enteros.
 * Todo JSON que entra a la app se valida aquí antes de usarse.
 */

const MAX_PERFUMES = 50_000
const MAX_VOCAB = 20_000

const index = z.number().int().nonnegative()

export const PerfumeTupleSchema = z.tuple([
  z.string().regex(/^[0-9a-z]{1,13}$/), // id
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
    version: z.literal(2),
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
    }),
    fields: z.array(z.string()),
    vocab: z.array(z.string().min(1).max(80)).max(MAX_VOCAB),
    brands: z.array(z.string().min(1).max(120)),
    concentrations: z.array(z.string().min(1).max(80)),
    perfumes: z.array(PerfumeTupleSchema).max(MAX_PERFUMES),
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
  })

export type PerfumeDbWire = z.infer<typeof PerfumeDbSchema>

/** Vector disperso normalizado (L2): índices del vocabulario y sus pesos. */
export interface SparseVector {
  i: readonly number[]
  w: readonly number[]
}

/** Modelo de dominio que usa el motor, ya hidratado desde el formato de transporte. */
export interface Perfume {
  id: string
  name: string
  brand: string
  concentration: string | null
  year: number | null
  rating: number | null
  votes: number
  /** Popularidad amortiguada: ln(1 + votos) / ln(1 + votos_max), en [0, 1]. */
  pop: number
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
}

/** Convierte el formato compacto en objetos listos para el motor (normaliza vectores y popularidad). */
export function hydrate(wire: PerfumeDbWire): PerfumeDb {
  const maxVotes = wire.perfumes.reduce((m, p) => Math.max(m, p[6]), 0)
  const maxLog = Math.log1p(maxVotes)
  const perfumes = wire.perfumes.map(
    ([id, name, brand, concentration, year, rating, votes, idx, weights]): Perfume => {
      const length = Math.hypot(...weights)
      return {
        id,
        name,
        brand: wire.brands[brand]!,
        concentration: concentration === null ? null : wire.concentrations[concentration]!,
        year,
        rating,
        votes,
        pop: maxLog > 0 ? Math.log1p(votes) / maxLog : 0,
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
  }
}
