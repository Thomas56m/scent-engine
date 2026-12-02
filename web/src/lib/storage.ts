import { z } from 'zod'

/**
 * Persistencia local. La colección del usuario vive solo en su navegador:
 * no hay backend, cookies ni analítica. Todo lo que se lee se valida con zod.
 */

const COLLECTION_KEY = 'scent-engine:collection:v1'
const MAX_ITEMS = 500

const CollectionSchema = z.array(z.string().min(1).max(200)).max(MAX_ITEMS)

export function loadCollection(): string[] {
  try {
    const raw = window.localStorage.getItem(COLLECTION_KEY)
    if (raw === null) return []
    const parsed = CollectionSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) {
      window.localStorage.removeItem(COLLECTION_KEY)
      return []
    }
    return [...new Set(parsed.data)]
  } catch {
    return []
  }
}

export function saveCollection(ids: readonly string[]): void {
  const parsed = CollectionSchema.safeParse([...new Set(ids)])
  if (!parsed.success) return
  try {
    window.localStorage.setItem(COLLECTION_KEY, JSON.stringify(parsed.data))
  } catch {
    // Modo privado o almacenamiento lleno: la app sigue funcionando en memoria.
  }
}

/** Derecho de supresión (Ley 1581 de 2012): borra todo lo guardado por la app. */
export function clearAllData(): void {
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith('scent-engine:')) window.localStorage.removeItem(key)
    }
  } catch {
    // Sin acceso al almacenamiento no hay nada que borrar.
  }
}
