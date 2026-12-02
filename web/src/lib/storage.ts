import { z } from 'zod'
import { CustomListSchema, type CustomFragrance } from './custom'
import { CollectionSchema, DEFAULT_PREFERENCES, PreferencesSchema, type Preferences } from './prefs'

/**
 * Persistencia local. La colección del usuario vive solo en su navegador:
 * no hay backend, cookies ni analítica. Todo lo que se lee se valida con zod.
 */

const PREFIX = 'scent-engine:'
const COLLECTION_KEY = `${PREFIX}collection:v1`
const PREFERENCES_KEY = `${PREFIX}preferences:v1`
const NOTICE_KEY = `${PREFIX}notice-ack:v1`
const CUSTOM_KEY = `${PREFIX}custom:v1`

function read<T>(key: string, schema: z.ZodType<T>): T | null {
  try {
    const raw = window.localStorage.getItem(key)
    if (raw === null) return null
    const parsed = schema.safeParse(JSON.parse(raw))
    if (parsed.success) return parsed.data
    window.localStorage.removeItem(key)
  } catch {
    // JSON corrupto, modo privado o almacenamiento bloqueado: se ignora.
  }
  return null
}

function write<T>(key: string, schema: z.ZodType<T>, value: T): void {
  const parsed = schema.safeParse(value)
  if (!parsed.success) return
  try {
    window.localStorage.setItem(key, JSON.stringify(parsed.data))
  } catch {
    // Modo privado o almacenamiento lleno: la app sigue funcionando en memoria.
  }
}

/** Una lista vacía no se guarda: se borra la clave (minimización, y «Borrar mis datos» no deja rastro). */
function remove(key: string): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // Sin acceso al almacenamiento no hay nada que borrar.
  }
}

export function loadCollection(): string[] {
  return read(COLLECTION_KEY, CollectionSchema) ?? []
}

export function saveCollection(ids: readonly string[]): void {
  if (ids.length === 0) remove(COLLECTION_KEY)
  else write(COLLECTION_KEY, CollectionSchema, [...new Set(ids)])
}

export function loadPreferences(): Preferences {
  return read(PREFERENCES_KEY, PreferencesSchema) ?? DEFAULT_PREFERENCES
}

export function savePreferences(prefs: Preferences): void {
  write(PREFERENCES_KEY, PreferencesSchema, prefs)
}

/** Fragancias personalizadas («Añadir fragancia»). */
export function loadCustom(): CustomFragrance[] {
  return read(CUSTOM_KEY, CustomListSchema) ?? []
}

export function saveCustom(list: readonly CustomFragrance[]): void {
  if (list.length === 0) remove(CUSTOM_KEY)
  else write(CUSTOM_KEY, CustomListSchema, [...list])
}

const NoticeSchema = z.literal(1)

/** Si el usuario ya leyó el aviso inicial. Sin almacenamiento, el aviso se vuelve a mostrar. */
export function loadNoticeAck(): boolean {
  return read(NOTICE_KEY, NoticeSchema) === 1
}

export function saveNoticeAck(): void {
  write(NOTICE_KEY, NoticeSchema, 1)
}

/** Derecho de supresión (Ley 1581 de 2012): borra todo lo guardado por la app. */
export function clearAllData(): void {
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith(PREFIX)) window.localStorage.removeItem(key)
    }
  } catch {
    // Sin acceso al almacenamiento no hay nada que borrar.
  }
}
