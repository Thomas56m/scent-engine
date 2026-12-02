import { z } from 'zod'
import { SEASONS, STYLES, TIMES } from './context'

/** Esquemas compartidos por localStorage y por el respaldo .json. */

export const MAX_COLLECTION = 500
export const MAX_BLACKLIST = 100

/** IDs estables que genera el pipeline (base36, 40 bits). */
export const PerfumeIdSchema = z.string().regex(/^[0-9a-z]{1,13}$/)

export const CollectionSchema = z
  .array(PerfumeIdSchema)
  .max(MAX_COLLECTION)
  .refine((ids) => new Set(ids).size === ids.length, 'IDs duplicados')

/** Términos del vocabulario: "a:<acorde>" o "n:<nota>". Se guardan como texto, no como índice. */
export const VocabTermSchema = z.string().regex(/^[an]:/).min(3).max(82)

export const PreferencesSchema = z.strictObject({
  season: z.enum(SEASONS).nullable(),
  time: z.enum(TIMES).nullable(),
  style: z.enum(STYLES).nullable(),
  novelty: z.number().min(0).max(1),
  hiddenGems: z.number().min(0).max(1),
  /** «Compra segura». Opcional al leer: las preferencias y respaldos anteriores no lo traen. */
  massAppeal: z.boolean().default(false),
  blacklist: z
    .array(VocabTermSchema)
    .max(MAX_BLACKLIST)
    .refine((terms) => new Set(terms).size === terms.length, 'Términos duplicados'),
})

export type Preferences = z.infer<typeof PreferencesSchema>

export const DEFAULT_PREFERENCES: Preferences = {
  season: null,
  time: null,
  style: null,
  novelty: 0.4,
  hiddenGems: 0.6,
  massAppeal: false,
  blacklist: [],
}
