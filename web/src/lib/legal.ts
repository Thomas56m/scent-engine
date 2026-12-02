import { legalAliases, legalDocs } from '../config/siteConfig'

/** Anclas de los documentos legales (#privacidad, …). App abre el modal al cambiar el hash. */

export type LegalDocId = keyof typeof legalDocs
export const LEGAL_DOCS = Object.keys(legalDocs) as LegalDocId[]

function isDoc(id: string): id is LegalDocId {
  return Object.hasOwn(legalDocs, id)
}

function isAlias(id: string): id is keyof typeof legalAliases {
  return Object.hasOwn(legalAliases, id)
}

export function legalDocFromHash(hash: string): LegalDocId | null {
  const id = hash.replace(/^#/, '')
  if (isDoc(id)) return id
  if (isAlias(id)) return legalAliases[id]
  return null
}
