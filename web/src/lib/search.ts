import type { Perfume } from './schema'

/** Minúsculas y sin tildes: "Hermès" y "hermes" coinciden. */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
}

export interface SearchEntry<T> {
  item: T
  /** Texto principal normalizado (nombre). */
  primary: string
  /** Todo el texto buscable normalizado. */
  haystack: string
  /** Desempate: mayor primero. */
  weight: number
}

export function buildPerfumeIndex(perfumes: readonly Perfume[]): SearchEntry<Perfume>[] {
  return perfumes.map((p) => ({
    item: p,
    primary: normalize(p.name),
    haystack: normalize(`${p.name} ${p.brand} ${p.year ?? ''}`),
    weight: p.votes,
  }))
}

/**
 * Autocompletado: todas las palabras de la consulta deben aparecer. Se ordena por
 * "empieza por" > "alguna palabra empieza por" > "contiene", y luego por peso.
 */
export function search<T>(index: readonly SearchEntry<T>[], query: string, limit = 8): T[] {
  const q = normalize(query)
  if (q.length < 2) return []
  const tokens = q.split(/\s+/).filter(Boolean)

  const hits: { entry: SearchEntry<T>; tier: number }[] = []
  for (const entry of index) {
    if (!tokens.every((t) => entry.haystack.includes(t))) continue
    const tier =
      entry.primary.startsWith(q) ? 0
      : entry.primary.split(/\s+/).some((w) => w.startsWith(tokens[0]!)) ? 1
      : 2
    hits.push({ entry, tier })
  }
  hits.sort((a, b) => a.tier - b.tier || b.entry.weight - a.entry.weight)
  return hits.slice(0, limit).map((h) => h.entry.item)
}
