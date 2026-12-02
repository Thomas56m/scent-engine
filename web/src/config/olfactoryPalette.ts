import type { AccordWeight, SeasonId, StyleId, TimeId } from '../lib/context'

/**
 * Paleta olfativa del frasco 3D: cinco tonos y las reglas para elegirlos a partir de los acordes de
 * Parfumo o de los filtros. Los colores son decorativos (el frasco, su halo y las partículas); la
 * interfaz siempre acompaña el tono con texto, nunca depende solo del color.
 */

export const MOODS = ['amber', 'citrus', 'woody', 'marine', 'floral'] as const
export type MoodId = (typeof MOODS)[number]

export interface Mood {
  label: string
  /** Color del líquido. */
  liquid: string
  /** Luz de estudio y halo detrás del frasco. */
  glow: string
  /** Partículas aromáticas. */
  particles: string
}

export const PALETTE: Record<MoodId, Mood> = {
  amber: { label: 'ámbar dorado', liquid: '#d4842a', glow: '#ff9a3d', particles: '#ffc47e' },
  citrus: { label: 'cítrico luminoso', liquid: '#f0c84a', glow: '#ffe07a', particles: '#fff0a6' },
  woody: { label: 'madera ahumada', liquid: '#7b4a2b', glow: '#c4693a', particles: '#d9a47c' },
  marine: { label: 'azul marino fresco', liquid: '#2f6e9e', glow: '#4fa6dc', particles: '#a9dcff' },
  floral: { label: 'floral aterciopelado', liquid: '#c46a8f', glow: '#f08bb4', particles: '#ffc6dd' },
}

/** A qué tono empuja cada uno de los 21 acordes de Parfumo. */
const ACCORD_MOOD: Record<string, MoodId> = {
  citrus: 'citrus',
  fruity: 'citrus',
  fresh: 'marine',
  aquatic: 'marine',
  green: 'marine',
  'fougère': 'marine',
  synthetic: 'marine',
  floral: 'floral',
  powdery: 'floral',
  sweet: 'amber',
  gourmand: 'amber',
  creamy: 'amber',
  oriental: 'amber',
  spicy: 'amber',
  resinous: 'amber',
  woody: 'woody',
  earthy: 'woody',
  chypre: 'woody',
  leathery: 'woody',
  smoky: 'woody',
  animal: 'woody',
}

const SEASON_MOOD: Record<SeasonId, MoodId> = { winter: 'amber', autumn: 'woody', spring: 'floral', summer: 'citrus' }
const STYLE_MOOD: Record<StyleId, MoodId> = {
  fresh: 'marine',
  sweet: 'amber',
  woody: 'woody',
  magnetic: 'amber',
  floral: 'floral',
}

/** Tono resuelto que recibe la escena 3D. */
export interface BottleTone {
  mood: MoodId
  label: string
  liquid: string
  glow: string
  particles: string
  /** Intensidad del halo y de las partículas, en [0, 1]. */
  intensity: number
  /** Acordes que explican el tono (para el texto accesible). */
  because: readonly string[]
}

function mix(a: string, b: string, t: number): string {
  const pa = Number.parseInt(a.slice(1), 16)
  const pb = Number.parseInt(b.slice(1), 16)
  const channel = (shift: number) => {
    const x = (pa >> shift) & 255
    const y = (pb >> shift) & 255
    return Math.round(x + (y - x) * t)
  }
  return `#${((channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).padStart(6, '0')}`
}

/** Convierte pesos por tono en un tono resuelto: el dominante, con un toque del segundo. */
function resolve(scores: Map<MoodId, number>, because: readonly string[], boost = 0): BottleTone {
  const ranked = [...scores.entries()].filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1])
  const [first, second] = ranked
  const mood = first?.[0] ?? 'amber'
  const base = PALETTE[mood]
  const total = ranked.reduce((sum, [, v]) => sum + v, 0)
  const dominance = first && total > 0 ? first[1] / total : 1
  const blend = second && first ? (0.45 * second[1]) / (first[1] + second[1]) : 0
  const other = second ? PALETTE[second[0]] : base
  return {
    mood,
    label: base.label,
    liquid: mix(base.liquid, other.liquid, blend),
    glow: mix(base.glow, other.glow, blend),
    particles: mix(base.particles, other.particles, blend),
    intensity: Math.min(1, 0.55 + 0.35 * dominance + boost),
    because,
  }
}

export const DEFAULT_TONE: BottleTone = resolve(new Map([['amber', 1]]), [])

/** Tono de un perfume (o del promedio de varios) según sus acordes. */
export function toneFromAccords(accords: readonly AccordWeight[]): BottleTone {
  const scores = new Map<MoodId, number>()
  for (const a of accords) {
    const mood = moodOfAccord(a.key)
    if (mood) scores.set(mood, (scores.get(mood) ?? 0) + a.s)
  }
  if (scores.size === 0) return DEFAULT_TONE
  const because = [...accords]
    .sort((x, y) => y.s - x.s)
    .slice(0, 2)
    .map((a) => a.label.toLowerCase())
  return resolve(scores, because)
}

/** Tono según los filtros de clima, momento y estilo (null si no hay ninguno). */
export function toneFromFilters(season: SeasonId | null, time: TimeId | null, style: StyleId | null): BottleTone | null {
  if (!season && !style && !time) return null
  const scores = new Map<MoodId, number>()
  if (season) scores.set(SEASON_MOOD[season], (scores.get(SEASON_MOOD[season]) ?? 0) + 1)
  if (style) scores.set(STYLE_MOOD[style], (scores.get(STYLE_MOOD[style]) ?? 0) + 1.2)
  if (scores.size === 0) scores.set(time === 'night' ? 'amber' : 'citrus', 1)
  return resolve(scores, [], time === 'night' ? 0.1 : 0)
}

/** Promedio de acordes de varios perfumes (perfil de la colección). */
export function averageAccords(list: readonly (readonly AccordWeight[])[]): AccordWeight[] {
  const acc = new Map<string, AccordWeight>()
  for (const accords of list) {
    for (const a of accords) {
      const prev = acc.get(a.key)
      acc.set(a.key, { key: a.key, label: a.label, s: (prev?.s ?? 0) + a.s })
    }
  }
  const n = Math.max(1, list.length)
  return [...acc.values()].map((a) => ({ ...a, s: a.s / n })).sort((x, y) => y.s - x.s)
}

export function moodOfAccord(key: string): MoodId | null {
  // Object.hasOwn: las claves vienen del dataset y no deben resolver a propiedades heredadas.
  return Object.hasOwn(ACCORD_MOOD, key) ? (ACCORD_MOOD[key] ?? null) : null
}
