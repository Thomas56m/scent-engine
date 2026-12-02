/**
 * Enlaces de búsqueda de reseñas en video. Se arman en el navegador con URLSearchParams y solo llevan
 * el nombre del perfume y la marca: nunca la colección, los filtros ni identificadores del usuario.
 * No se descarga nada de esos sitios (la CSP lo impide); el usuario decide si abre el enlace.
 */

export type CreatorLinkKind = 'tiktok' | 'youtube'

export function creatorSearchUrl(kind: CreatorLinkKind, query: string, perfume: { name: string; brand: string }): string {
  const q = `${query} ${perfume.brand} ${perfume.name}`.replace(/\s+/g, ' ').trim().slice(0, 200)
  if (kind === 'youtube') return `https://www.youtube.com/results?${new URLSearchParams({ search_query: q }).toString()}`
  return `https://www.tiktok.com/search?${new URLSearchParams({ q }).toString()}`
}
