import { z } from 'zod'

/**
 * Esquemas de validación del dataset que genera pipeline/build_dataset.py.
 * Todo JSON que entra a la app se valida aquí antes de usarse.
 */

export const SparseVectorSchema = z
  .strictObject({
    i: z.array(z.number().int().nonnegative()),
    w: z.array(z.number().finite()),
  })
  .refine((v) => v.i.length === v.w.length, {
    message: 'Los arreglos i y w deben tener la misma longitud',
  })

export const GenderSchema = z.enum(['women', 'men', 'unisex'])

export const PerfumeSchema = z.strictObject({
  id: z.string().min(1).max(200),
  name: z.string().min(1).max(200),
  brand: z.string().min(1).max(120),
  year: z.number().int().min(1700).max(2100).nullable(),
  gender: GenderSchema.nullable(),
  rating: z.number().min(0).max(5).nullable(),
  votes: z.number().int().nonnegative(),
  pop: z.number().min(0).max(1),
  v: SparseVectorSchema,
})

export const PerfumeDbSchema = z
  .strictObject({
    version: z.literal(1),
    generatedAt: z.string().max(40),
    license: z.string().max(80),
    source: z.string().max(200),
    weights: z.strictObject({
      top: z.number(),
      heart: z.number(),
      base: z.number(),
      accord: z.number(),
    }),
    vocab: z.array(z.string().min(1).max(80)),
    perfumes: z.array(PerfumeSchema),
  })
  .superRefine((db, ctx) => {
    const size = db.vocab.length
    for (const [n, p] of db.perfumes.entries()) {
      if (p.v.i.some((idx) => idx >= size)) {
        ctx.addIssue({
          code: 'custom',
          path: ['perfumes', n, 'v', 'i'],
          message: `Índice fuera del vocabulario (${size} términos)`,
        })
        return
      }
    }
  })

export type SparseVector = z.infer<typeof SparseVectorSchema>
export type Perfume = z.infer<typeof PerfumeSchema>
export type PerfumeDb = z.infer<typeof PerfumeDbSchema>
