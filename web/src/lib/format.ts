import type { Perfume } from './schema'

export function perfumeLabel(p: Perfume): string {
  const details = [p.concentration, p.year].filter(Boolean).join(', ')
  return details ? `${p.name} (${details})` : p.name
}

export function percent(x: number): string {
  return `${Math.round(Math.min(1, Math.max(0, x)) * 100)} %`
}

export function count(n: number): string {
  return n.toLocaleString('es-CO')
}
