import { hydrate, PerfumeDbSchema, type PerfumeDb } from './schema'

export type DbState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'invalid'; message: string }
  | { status: 'ready'; db: PerfumeDb }

const DB_URL = '/data/perfumes_db.json'

export async function loadDb(signal?: AbortSignal): Promise<DbState> {
  let response: Response
  try {
    response = await fetch(DB_URL, { signal, credentials: 'omit' })
  } catch {
    return { status: 'missing' }
  }
  const type = response.headers.get('content-type') ?? ''
  if (!response.ok || !type.includes('json')) return { status: 'missing' }

  let data: unknown
  try {
    data = await response.json()
  } catch {
    return { status: 'invalid', message: 'El archivo no es JSON válido.' }
  }

  const parsed = PerfumeDbSchema.safeParse(data)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return {
      status: 'invalid',
      message: issue ? `${issue.path.join('.')}: ${issue.message}` : 'Esquema inválido.',
    }
  }
  return { status: 'ready', db: hydrate(parsed.data) }
}
