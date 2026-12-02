import { layerOfCode, type Perfume, type PerfumeDb } from './schema'

/**
 * Pirámide olfativa reconstruida desde los códigos de capa del perfume (esquema v4).
 *
 * El pipeline guarda cada nota con el código de su capa (salida, corazón o fondo) y, si una nota figura
 * en varias capas, conserva la más profunda. Las notas «sin capa» (suplementos con otherNotes y
 * fragancias personalizadas) no se colocan en la pirámide. Los nombres de las notas se muestran tal
 * como los publica la fuente (en inglés).
 */

export const TIERS = ['top', 'heart', 'base'] as const
export type Tier = (typeof TIERS)[number]

export const TIER_LABELS: Record<Tier, string> = { top: 'Salida', heart: 'Corazón', base: 'Fondo' }

export type Pyramid = Record<Tier, string[]>

function display(note: string): string {
  return note.charAt(0).toUpperCase() + note.slice(1)
}

export function pyramidOf(p: Perfume, db: Pick<PerfumeDb, 'vocab'>): Pyramid {
  const out: Pyramid = { top: [], heart: [], base: [] }
  for (let k = 0; k < p.v.i.length; k++) {
    const term = db.vocab[p.v.i[k]!]
    if (!term?.startsWith('n:')) continue
    const layer = layerOfCode(p.codes[k]!)
    if (layer === 'top' || layer === 'heart' || layer === 'base') out[layer].push(display(term.slice(2)))
  }
  return out
}

/** Notas sin capa conocida (se muestran aparte, nunca en la pirámide). */
export function untieredNotes(p: Perfume, db: Pick<PerfumeDb, 'vocab'>): string[] {
  const out: string[] = []
  for (let k = 0; k < p.v.i.length; k++) {
    const term = db.vocab[p.v.i[k]!]
    if (term?.startsWith('n:') && layerOfCode(p.codes[k]!) === 'untiered') out.push(display(term.slice(2)))
  }
  return out
}

export function isEmptyPyramid(p: Pyramid): boolean {
  return TIERS.every((t) => p[t].length === 0)
}

/** Capas de la pirámide con al menos una nota (0 a 3). */
export function pyramidLayers(p: Pyramid): number {
  return TIERS.filter((t) => p[t].length > 0).length
}
