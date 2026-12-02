import { accordDecay } from '../config/engineConfig'
import { LAYER_CODES, type Perfume } from './schema'

/**
 * Contexto de uso estimado a partir de los acordes principales de cada perfume.
 *
 * El dataset de Parfumo no trae estación, momento del día ni estilo; esta capa los ESTIMA con una
 * tabla de afinidades por acorde (heurística documentada y transparente). Por veracidad (Ley 1480
 * de 2011) la interfaz los presenta siempre como estimaciones, no como datos oficiales.
 *
 *   fit_d(p) = Σ_a s_a · afinidad_d(a) / Σ_a s_a        s_a = peso del acorde / peso del 1.er acorde
 *
 * Un perfume "encaja" en una estación si su afinidad está a menos de SEASON_MARGIN de su mejor
 * estación, y en un momento del día si no queda a más de TIME_MARGIN del otro.
 */

export const SEASONS = ['winter', 'autumn', 'spring', 'summer'] as const
export const TIMES = ['day', 'night'] as const
export const STYLES = ['fresh', 'sweet', 'woody', 'magnetic', 'floral'] as const
export const FAMILIES = [
  'citrusFresh',
  'floral',
  'fruitySweet',
  'woody',
  'amberSpicy',
  'leatherSmoky',
  'aromatic',
] as const

export type SeasonId = (typeof SEASONS)[number]
export type TimeId = (typeof TIMES)[number]
export type StyleId = (typeof STYLES)[number]
export type FamilyId = (typeof FAMILIES)[number]

export const SEASON_LABELS: Record<SeasonId, string> = {
  winter: 'Invierno / frío',
  autumn: 'Otoño',
  spring: 'Primavera',
  summer: 'Verano / calor',
}

export const TIME_LABELS: Record<TimeId, string> = { day: 'Día', night: 'Noche' }

export const STYLE_LABELS: Record<StyleId, string> = {
  fresh: 'Fresco / limpio',
  sweet: 'Dulce / juvenil',
  woody: 'Amaderado / maduro',
  magnetic: 'Magnético / nocturno',
  floral: 'Floral / romántico',
}

export const FAMILY_LABELS: Record<FamilyId, string> = {
  citrusFresh: 'Cítricos y frescos',
  floral: 'Florales y atalcados',
  fruitySweet: 'Frutales y gourmand',
  woody: 'Amaderados y chipre',
  amberSpicy: 'Ámbar y especias',
  leatherSmoky: 'Cuero y ahumados',
  aromatic: 'Aromáticos y modernos',
}

/** Estilo que mejor rellena cada familia (para el botón "buscar" del detector de vacíos). */
export const FAMILY_STYLE: Record<FamilyId, StyleId> = {
  citrusFresh: 'fresh',
  floral: 'floral',
  fruitySweet: 'sweet',
  woody: 'woody',
  amberSpicy: 'magnetic',
  leatherSmoky: 'magnetic',
  aromatic: 'fresh',
}

interface AccordInfo {
  label: string
  /** Afinidad por estación: invierno, otoño, primavera, verano. */
  season: readonly [number, number, number, number]
  /** Afinidad por momento: día, noche. */
  time: readonly [number, number]
  style: Partial<Record<StyleId, number>>
  family: FamilyId
}

/**
 * Vocabulario estándar: los 21 acordes de Parfumo. Debe coincidir con ALLOWED_ACCORDS de
 * pipeline/supplements.py (lo comprueban las pruebas del pipeline).
 */
export const ACCORD_KEYS = [
  'citrus', 'fresh', 'aquatic', 'green', 'floral', 'powdery', 'fruity', 'sweet', 'gourmand', 'creamy', 'woody',
  'earthy', 'chypre', 'oriental', 'spicy', 'resinous', 'leathery', 'smoky', 'animal', 'fougère', 'synthetic',
] as const
export type AccordKey = (typeof ACCORD_KEYS)[number]

/** Valores en [0, 1]; heurística revisable, no dato de la fuente. */
const ACCORDS: Record<AccordKey, AccordInfo> = {
  citrus: { label: 'Cítrico', season: [0.1, 0.3, 0.75, 1], time: [1, 0.2], style: { fresh: 1 }, family: 'citrusFresh' },
  fresh: { label: 'Fresco', season: [0.15, 0.35, 0.75, 1], time: [0.95, 0.3], style: { fresh: 1 }, family: 'citrusFresh' },
  aquatic: { label: 'Acuático', season: [0.05, 0.2, 0.6, 1], time: [0.95, 0.25], style: { fresh: 1 }, family: 'citrusFresh' },
  green: { label: 'Verde', season: [0.15, 0.45, 0.95, 0.7], time: [0.9, 0.25], style: { fresh: 0.8, floral: 0.2 }, family: 'citrusFresh' },
  floral: { label: 'Floral', season: [0.3, 0.5, 1, 0.6], time: [0.75, 0.5], style: { floral: 1, sweet: 0.3 }, family: 'floral' },
  powdery: { label: 'Atalcado', season: [0.65, 0.7, 0.75, 0.3], time: [0.6, 0.6], style: { floral: 0.7, woody: 0.3, sweet: 0.3 }, family: 'floral' },
  fruity: { label: 'Frutal', season: [0.25, 0.45, 0.85, 0.8], time: [0.75, 0.5], style: { sweet: 1, floral: 0.3 }, family: 'fruitySweet' },
  sweet: { label: 'Dulce', season: [0.85, 0.75, 0.45, 0.2], time: [0.4, 0.85], style: { sweet: 1, magnetic: 0.4 }, family: 'fruitySweet' },
  gourmand: { label: 'Gourmand', season: [1, 0.8, 0.3, 0.1], time: [0.3, 0.9], style: { sweet: 0.9, magnetic: 0.4 }, family: 'fruitySweet' },
  creamy: { label: 'Cremoso', season: [0.8, 0.75, 0.5, 0.25], time: [0.5, 0.75], style: { sweet: 0.6, floral: 0.3, woody: 0.2 }, family: 'fruitySweet' },
  woody: { label: 'Amaderado', season: [0.75, 0.95, 0.5, 0.35], time: [0.55, 0.75], style: { woody: 1 }, family: 'woody' },
  earthy: { label: 'Terroso', season: [0.6, 0.95, 0.55, 0.25], time: [0.55, 0.6], style: { woody: 0.9 }, family: 'woody' },
  chypre: { label: 'Chipre', season: [0.5, 0.85, 0.7, 0.45], time: [0.7, 0.6], style: { woody: 0.9, floral: 0.2 }, family: 'woody' },
  oriental: { label: 'Oriental / ámbar', season: [1, 0.8, 0.3, 0.1], time: [0.2, 1], style: { magnetic: 1, sweet: 0.2 }, family: 'amberSpicy' },
  spicy: { label: 'Especiado', season: [0.9, 0.9, 0.35, 0.15], time: [0.35, 0.9], style: { magnetic: 0.8, woody: 0.3 }, family: 'amberSpicy' },
  resinous: { label: 'Resinoso', season: [0.95, 0.85, 0.3, 0.1], time: [0.3, 0.9], style: { magnetic: 0.8, woody: 0.5 }, family: 'amberSpicy' },
  leathery: { label: 'Cuero', season: [0.85, 0.9, 0.35, 0.15], time: [0.35, 0.9], style: { magnetic: 0.7, woody: 0.7 }, family: 'leatherSmoky' },
  smoky: { label: 'Ahumado', season: [0.9, 0.95, 0.25, 0.1], time: [0.3, 0.9], style: { magnetic: 0.6, woody: 0.6 }, family: 'leatherSmoky' },
  animal: { label: 'Animal', season: [0.8, 0.7, 0.35, 0.15], time: [0.2, 1], style: { magnetic: 0.9 }, family: 'leatherSmoky' },
  'fougère': { label: 'Fougère', season: [0.5, 0.65, 0.8, 0.6], time: [0.8, 0.5], style: { fresh: 0.6, woody: 0.4 }, family: 'aromatic' },
  synthetic: { label: 'Sintético', season: [0.4, 0.45, 0.7, 0.7], time: [0.7, 0.6], style: { fresh: 0.5 }, family: 'aromatic' },
}

const SEASON_MARGIN = 0.08
const TIME_MARGIN = 0.05
/** Una familia está presente si uno de sus acordes figura entre los 3 primeros (s ≥ 0,8). */
const FAMILY_PRESENT = 0.8

export interface ContextProfile {
  season: Readonly<Record<SeasonId, number>>
  time: Readonly<Record<TimeId, number>>
  style: Readonly<Record<StyleId, number>>
  family: Readonly<Record<FamilyId, number>>
  /** Estaciones y momentos en los que encaja (estimado). */
  seasons: readonly SeasonId[]
  times: readonly TimeId[]
  /** Etiquetas de los acordes principales, en orden de importancia. */
  accords: readonly string[]
  /** Acordes con su clave de Parfumo y su peso relativo al primero (s ∈ (0, 1]). */
  accordWeights: readonly AccordWeight[]
}

export interface AccordWeight {
  key: string
  label: string
  s: number
}

export type ContextIndex = ReadonlyMap<string, ContextProfile>

function zeros<K extends string>(keys: readonly K[]): Record<K, number> {
  return Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Busca un acorde sin resolver propiedades heredadas (las claves vienen del dataset o del usuario). */
function accordInfo(key: string): AccordInfo | undefined {
  return Object.hasOwn(ACCORDS, key) ? ACCORDS[key as AccordKey] : undefined
}

export function accordLabel(key: string): string {
  return accordInfo(key)?.label ?? capitalize(key)
}

/** Etiqueta legible de un término del vocabulario ("a:sweet" → "Acorde: Dulce"). */
export function vocabLabel(term: string): string {
  if (term.startsWith('a:')) return `Acorde: ${accordLabel(term.slice(2))}`
  if (term.startsWith('n:')) return `Nota: ${term.slice(2)}`
  return term
}

function profileOf(p: Perfume, vocab: readonly string[]): ContextProfile {
  // El peso relativo de cada acorde sale de su posición en la lista de la fuente (código de capa), no
  // del peso TF-IDF: el IDF sirve para comparar perfumes, no para decidir qué acorde manda en uno.
  const found: { key: string; w: number }[] = []
  for (let k = 0; k < p.v.i.length; k++) {
    const term = vocab[p.v.i[k]!]
    const code = p.codes[k] ?? 0
    if (term?.startsWith('a:') && code >= LAYER_CODES.accordBase) {
      found.push({ key: term.slice(2), w: Math.max(accordDecay.floor, 1 - accordDecay.step * (code - LAYER_CODES.accordBase)) })
    }
  }
  found.sort((x, y) => y.w - x.w)
  const top = found[0]?.w ?? 0

  const season = zeros(SEASONS)
  const time = zeros(TIMES)
  const style = zeros(STYLES)
  const family = zeros(FAMILIES)
  let total = 0
  for (const { key, w } of found) {
    const info = accordInfo(key)
    if (!info || top === 0) continue
    const s = w / top
    total += s
    SEASONS.forEach((id, n) => (season[id] += s * info.season[n]!))
    TIMES.forEach((id, n) => (time[id] += s * info.time[n]!))
    for (const id of STYLES) style[id] += s * (info.style[id] ?? 0)
    family[info.family] = Math.max(family[info.family], s)
  }

  if (total === 0) {
    // Sin acordes conocidos: neutro en todo, encaja en cualquier contexto.
    for (const id of SEASONS) season[id] = 0.5
    for (const id of TIMES) time[id] = 0.5
  } else {
    for (const id of SEASONS) season[id] /= total
    for (const id of TIMES) time[id] /= total
    for (const id of STYLES) style[id] /= total
  }

  const bestSeason = Math.max(...SEASONS.map((id) => season[id]))
  return {
    season,
    time,
    style,
    family,
    seasons: SEASONS.filter((id) => season[id] >= bestSeason - SEASON_MARGIN),
    times: TIMES.filter((id) => time[id] >= time[id === 'day' ? 'night' : 'day'] - TIME_MARGIN),
    accords: found.map(({ key }) => accordLabel(key)),
    accordWeights: top === 0 ? [] : found.map(({ key, w }) => ({ key, label: accordLabel(key), s: w / top })),
  }
}

export function buildContextIndex(perfumes: readonly Perfume[], vocab: readonly string[]): ContextIndex {
  return new Map(perfumes.map((p) => [p.id, profileOf(p, vocab)]))
}

export type Coverage = 'missing' | 'thin' | 'covered'

export interface GapItem<T extends string> {
  id: T
  label: string
  count: number
  status: Coverage
}

export interface GapReport {
  seasons: GapItem<SeasonId>[]
  times: GapItem<TimeId>[]
  families: GapItem<FamilyId>[]
}

function coverage(count: number): Coverage {
  return count === 0 ? 'missing' : count === 1 ? 'thin' : 'covered'
}

function item<T extends string>(id: T, label: string, count: number): GapItem<T> {
  return { id, label, count, status: coverage(count) }
}

/** Detector de vacíos: cuántos perfumes de la colección cubren cada clima, momento y familia. */
export function analyzeGaps(profiles: readonly ContextProfile[]): GapReport {
  return {
    seasons: SEASONS.map((id) =>
      item(id, SEASON_LABELS[id], profiles.filter((p) => p.seasons.includes(id)).length),
    ),
    times: TIMES.map((id) => item(id, TIME_LABELS[id], profiles.filter((p) => p.times.includes(id)).length)),
    families: FAMILIES.map((id) =>
      item(id, FAMILY_LABELS[id], profiles.filter((p) => p.family[id] >= FAMILY_PRESENT).length),
    ),
  }
}
