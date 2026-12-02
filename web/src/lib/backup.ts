import { z } from 'zod'
import { CustomListSchema, type CustomFragrance } from './custom'
import { CollectionSchema, PreferencesSchema, type Preferences } from './prefs'

/**
 * Respaldo local en .json. El archivo se genera y se lee en el navegador: nunca se sube a ningún
 * servidor. Al importar se valida de forma estricta con zod y, si algo falla, se rechaza completo.
 */

/**
 * Un respaldo legítimo ocupa como mucho unos 80 KB: 500 IDs y preferencias (unos 10 KB) más 50
 * fragancias personalizadas con todos sus campos al máximo.
 */
export const MAX_BACKUP_BYTES = 128 * 1024

export const BackupSchema = z.strictObject({
  app: z.literal('scent-engine'),
  kind: z.literal('backup'),
  // v1: colección y filtros. v2 añade las fragancias personalizadas. Se aceptan las dos.
  version: z.union([z.literal(1), z.literal(2)]),
  exportedAt: z.iso.datetime({ offset: true }),
  collection: CollectionSchema,
  preferences: PreferencesSchema.optional(),
  custom: CustomListSchema.optional(),
})

export type Backup = z.infer<typeof BackupSchema>

export function createBackup(
  collection: readonly string[],
  preferences: Preferences,
  custom: readonly CustomFragrance[],
): Blob {
  const backup: Backup = {
    app: 'scent-engine',
    kind: 'backup',
    version: 2,
    // Minimización: solo la fecha (sin hora) en que se generó el respaldo.
    exportedAt: `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`,
    collection: [...new Set(collection)],
    preferences,
    custom: [...custom],
  }
  const parsed = BackupSchema.parse(backup)
  return new Blob([JSON.stringify(parsed, null, 2)], { type: 'application/json' })
}

export function backupFileName(date = new Date()): string {
  return `scent-engine-respaldo-${date.toISOString().slice(0, 10)}.json`
}

/** Descarga el respaldo con un enlace temporal a un Blob local (no hay red involucrada). */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export type ImportResult = { ok: true; backup: Backup } | { ok: false; error: string }

export async function readBackup(file: File): Promise<ImportResult> {
  if (file.size === 0) return { ok: false, error: 'El archivo está vacío.' }
  if (file.size > MAX_BACKUP_BYTES) return { ok: false, error: 'El archivo es demasiado grande para ser un respaldo.' }
  if (!/\.json$/i.test(file.name)) return { ok: false, error: 'Selecciona un archivo .json.' }

  let data: unknown
  try {
    data = JSON.parse(await file.text())
  } catch {
    return { ok: false, error: 'El archivo no es JSON válido.' }
  }

  const parsed = BackupSchema.safeParse(data)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const where = issue && issue.path.length > 0 ? ` (${issue.path.join('.')})` : ''
    return { ok: false, error: `No es un respaldo válido de Scent Engine${where}.` }
  }
  return { ok: true, backup: parsed.data }
}
