/**
 * Documentos legales y de transparencia. Cada uno tiene su propia ancla (#privacidad, …) para
 * enlazarlo directamente; App abre el modal correspondiente al cambiar el hash.
 */

export const LEGAL_DOCS = ['privacidad', 'terminos', 'cookies', 'reembolsos', 'advertencia-dermatologica', 'datos-y-atribucion'] as const
export type LegalDocId = (typeof LEGAL_DOCS)[number]

export function legalDocFromHash(hash: string): LegalDocId | null {
  const id = hash.replace(/^#/, '')
  return (LEGAL_DOCS as readonly string[]).includes(id) ? (id as LegalDocId) : null
}

export const LEGAL_UPDATED = 'diciembre de 2026'
export const REPO_URL = 'https://github.com/Thomas56m/scent-engine'

export const LEGAL_META: Record<LegalDocId, { title: string; short: string }> = {
  privacidad: { title: 'Política de Privacidad', short: 'Privacidad' },
  terminos: { title: 'Términos y Condiciones', short: 'Términos' },
  cookies: { title: 'Política de Cookies y Analíticas', short: 'Cookies' },
  reembolsos: { title: 'Política de Reembolsos y Aclaración Comercial', short: 'Reembolsos' },
  'advertencia-dermatologica': { title: 'Advertencia Dermatológica', short: 'Salud y piel' },
  'datos-y-atribucion': { title: 'Datos del Proyecto y Atribución', short: 'Datos y atribución' },
}
