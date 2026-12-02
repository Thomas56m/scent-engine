import type { PerfumeDb, Perfume } from './schema'

/**
 * Pirámide olfativa reconstruida desde el vector del perfume.
 *
 * El pipeline asigna a cada nota el peso de su capa (salida, corazón o fondo, ver `db.weights`) y,
 * si una nota figura en varias capas, conserva el mayor. Por eso el peso entero de cada nota
 * identifica su capa sin ambigüedad; una nota repetida aparece en la capa más profunda.
 * Los nombres de las notas se muestran tal como los publica la fuente (en inglés).
 */

export const TIERS = ['top', 'heart', 'base'] as const
export type Tier = (typeof TIERS)[number]

export const TIER_LABELS: Record<Tier, string> = { top: 'Salida', heart: 'Corazón', base: 'Fondo' }

export type Pyramid = Record<Tier, string[]>

function display(note: string): string {
  return note.charAt(0).toUpperCase() + note.slice(1)
}

export function pyramidOf(p: Perfume, db: Pick<PerfumeDb, 'vocab' | 'weights' | 'weightScale'>): Pyramid {
  const byWeight = new Map<number, Tier>(TIERS.map((t) => [Math.round(db.weights[t] * db.weightScale), t]))
  const out: Pyramid = { top: [], heart: [], base: [] }
  for (let k = 0; k < p.v.i.length; k++) {
    const term = db.vocab[p.v.i[k]!]
    if (!term?.startsWith('n:')) continue
    const tier = byWeight.get(p.raw[k]!)
    if (tier) out[tier].push(display(term.slice(2)))
  }
  return out
}

export function isEmptyPyramid(p: Pyramid): boolean {
  return TIERS.every((t) => p[t].length === 0)
}
