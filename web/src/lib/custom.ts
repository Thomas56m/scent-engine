import { z } from 'zod'
import { ACCORD_KEYS, type AccordKey } from './context'
import type { Perfume, PerfumeDb } from './schema'

/**
 * Fragancias personalizadas: perfumes que el usuario tiene y que no están en el catálogo. Se crean en
 * el navegador, se guardan en localStorage (lib/storage.ts) y solo cuentan para su colección: perfil,
 * detector de vacíos, frasco 3D y respaldo .json. Nunca se envían a ningún servidor. «Proponer al
 * catálogo» solo arma un enlace a GitHub que el usuario decide abrir y enviar.
 */

export const MAX_CUSTOM = 50
export const MAX_CUSTOM_ACCORDS = 10
export const MAX_CUSTOM_NOTES = 20
const MAX_NOTE_LENGTH = 40

/** Mismos pesos que pipeline/build_dataset.py (ACCORD_DECAY, ACCORD_FLOOR). */
const ACCORD_DECAY = 0.1
const ACCORD_FLOOR = 0.2

/** Caracteres invisibles de formato (bidi, ancho cero): pueden disfrazar un nombre. */
const FORMAT_CHARS = /\p{Cf}/u

/** Caracteres de control, de formato o signos de marcado: no tienen sentido en un nombre de perfume. */
function hasControlOrMarkup(text: string): boolean {
  if (FORMAT_CHARS.test(text)) return true
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0
    if (code < 32 || code === 127 || ch === '<' || ch === '>') return true
  }
  return false
}
const NOTE_RE = /^[\p{Ll}\p{N}'’&().\- ]+$/u

const Text = (max: number) =>
  z
    .string()
    .trim()
    .min(1, 'Este campo es obligatorio.')
    .max(max, `Máximo ${max} caracteres.`)
    .refine((t) => !hasControlOrMarkup(t), 'Quita los signos < y > o los caracteres de control.')

export const CustomIdSchema = z.string().regex(/^c-[0-9a-z]{10}$/)

export const CustomNoteSchema = z.string().min(1).max(MAX_NOTE_LENGTH).regex(NOTE_RE)

const unique = <T,>(list: readonly T[]) => new Set(list).size === list.length

export const CustomFragranceSchema = z.strictObject({
  id: CustomIdSchema,
  name: Text(120),
  brand: Text(120),
  accords: z
    .array(z.enum(ACCORD_KEYS))
    .min(1, 'Elige al menos un acorde.')
    .max(MAX_CUSTOM_ACCORDS, `Elige como máximo ${MAX_CUSTOM_ACCORDS} acordes.`)
    .refine(unique, 'Acordes repetidos.'),
  notes: z.array(CustomNoteSchema).max(MAX_CUSTOM_NOTES).refine(unique, 'Notas repetidas.'),
})

export type CustomFragrance = z.infer<typeof CustomFragranceSchema>

export const CustomListSchema = z
  .array(CustomFragranceSchema)
  .max(MAX_CUSTOM)
  .refine((list) => unique(list.map((c) => c.id)), 'IDs duplicados')

/** Campos del formulario «Añadir fragancia», antes de convertirse en una fragancia guardada. */
export interface CustomDraft {
  name: string
  brand: string
  accords: readonly AccordKey[]
  notesText: string
}

export type DraftField = 'name' | 'brand' | 'accords' | 'notes'
export type DraftResult = { ok: true; value: CustomFragrance } | { ok: false; errors: Partial<Record<DraftField, string>> }

/** «Vainilla, Ámbar gris» → ['vainilla', 'ámbar gris']. Sin vacíos ni repetidos. */
export function parseNotes(text: string): string[] {
  const seen = new Set<string>()
  for (const raw of text.split(/[,;\n]/)) {
    const note = raw.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
    if (note) seen.add(note)
  }
  return [...seen]
}

function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10))
  return `c-${Array.from(bytes, (b) => (b % 36).toString(36)).join('')}`
}

/** Valida el formulario con el mismo esquema que se usa al leer de localStorage y del respaldo. */
export function validateDraft(draft: CustomDraft): DraftResult {
  const notes = parseNotes(draft.notesText)
  const errors: Partial<Record<DraftField, string>> = {}
  if (notes.length > MAX_CUSTOM_NOTES) errors.notes = `Escribe como máximo ${MAX_CUSTOM_NOTES} notas.`
  const badNote = notes.find((n) => !CustomNoteSchema.safeParse(n).success)
  if (badNote) errors.notes = `«${badNote.slice(0, MAX_NOTE_LENGTH)}» no es una nota válida: usa letras y números, hasta ${MAX_NOTE_LENGTH} caracteres.`

  const parsed = CustomFragranceSchema.safeParse({ id: newId(), name: draft.name, brand: draft.brand, accords: draft.accords, notes })
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0]
      if ((field === 'name' || field === 'brand' || field === 'accords' || field === 'notes') && !errors[field]) {
        errors[field] = issue.message
      }
    }
  }
  if (Object.keys(errors).length > 0 || !parsed.success) return { ok: false, errors }
  return { ok: true, value: parsed.data }
}

/** Clave para detectar duplicados: misma marca y nombre sin importar mayúsculas ni tildes. */
export function customKey(c: Pick<CustomFragrance, 'brand' | 'name'>): string {
  const n = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
  return `${n(c.brand)}|${n(c.name)}`
}

/**
 * Convierte una fragancia personalizada en un Perfume del motor. Los acordes pesan igual que en el
 * pipeline (decaen según el orden elegido). Las notas van con el peso «sin capa» (weights.untiered):
 * no sabemos si son de salida, corazón o fondo, así que no aparecen en la pirámide. Las notas que no
 * existen en el vocabulario del catálogo se guardan, pero no cuentan para el cálculo.
 */
export function customToPerfume(
  c: CustomFragrance,
  termIndex: ReadonlyMap<string, number>,
  db: Pick<PerfumeDb, 'weights' | 'weightScale'>,
): Perfume {
  const entries = new Map<number, number>()
  c.accords.forEach((accord, rank) => {
    const idx = termIndex.get(`a:${accord}`)
    if (idx !== undefined) {
      entries.set(idx, Math.round(db.weights.accord * Math.max(ACCORD_FLOOR, 1 - ACCORD_DECAY * rank) * db.weightScale))
    }
  })
  for (const note of c.notes) {
    const idx = termIndex.get(`n:${note}`)
    if (idx !== undefined && !entries.has(idx)) entries.set(idx, Math.round(db.weights.untiered * db.weightScale))
  }
  const sorted = [...entries.entries()].sort((a, b) => a[0] - b[0])
  const raw = sorted.map(([, w]) => w)
  const length = Math.hypot(...raw)
  return {
    id: c.id,
    name: c.name,
    brand: c.brand,
    concentration: null,
    year: null,
    rating: null,
    votes: 0,
    pop: 0,
    origin: 'custom',
    v: { i: sorted.map(([i]) => i), w: raw.map((w) => (length > 0 ? w / length : 0)) },
    raw,
  }
}

/** Notas que el catálogo reconoce (cuentan para el cálculo). */
export function knownNotes(c: Pick<CustomFragrance, 'notes'>, termIndex: ReadonlyMap<string, number>): string[] {
  return c.notes.filter((n) => termIndex.has(`n:${n}`))
}

/**
 * Enlace a «nuevo issue» de GitHub con la propuesta lista para revisar. No envía nada: abre GitHub
 * con el título y el texto rellenos y es el usuario quien decide enviarlo desde su cuenta. El bloque
 * JSON sigue el formato de pipeline/data/supplements.json; le faltan a propósito las fuentes y la fecha
 * de curaduría, que se completan en la revisión manual.
 */
export function proposalUrl(c: CustomFragrance, repoUrl: string): string {
  const entry = {
    brand: c.brand,
    name: c.name,
    year: null,
    concentration: null,
    accords: c.accords,
    notes: { top: [], heart: [], base: [] },
    otherNotes: c.notes,
    sources: [],
    curatedAt: 'AAAA-MM-DD',
  }
  const body = [
    'Propuesta enviada desde «Añadir fragancia» de Scent Engine.',
    '',
    'La revisión es manual: el perfume entra al catálogo solo si se puede comprobar con fuentes públicas, y saldrá como «suplemento curado», sin calificación ni votos.',
    '',
    '**Antes de enviar**',
    '- Añade en `sources` al menos un enlace público que respalde los datos (ficha del fabricante, Parfumo u otra).',
    '- Si los conoces, completa el año, la concentración y en qué capa (`top`, `heart`, `base`) va cada nota.',
    '- No incluyas datos personales: este reporte es público.',
    '',
    'Entrada para `pipeline/data/supplements.json`:',
    '',
    '```json',
    JSON.stringify(entry, null, 2),
    '```',
  ].join('\n')
  const params = new URLSearchParams({ title: `Propuesta de suplemento: ${c.brand} ${c.name}`, body })
  return `${repoUrl}/issues/new?${params.toString()}`
}
