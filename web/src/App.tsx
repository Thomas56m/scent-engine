import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Plus, Search, ShieldCheck, Sparkles, Trash2, X } from 'lucide-react'
import { loadDb, type DbState } from './lib/db'
import { recommend } from './lib/engine'
import type { Perfume } from './lib/schema'
import { clearAllData, loadCollection, saveCollection } from './lib/storage'

const MAX_QUERY_LENGTH = 80

function label(p: Perfume): string {
  const details = [p.concentration, p.year].filter(Boolean).join(', ')
  return details ? `${p.name} (${details})` : p.name
}

export default function App() {
  const [state, setState] = useState<DbState>({ status: 'loading' })
  const [collection, setCollection] = useState<string[]>(loadCollection)
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)

  useEffect(() => {
    const controller = new AbortController()
    loadDb(controller.signal).then(setState)
    return () => controller.abort()
  }, [])

  useEffect(() => saveCollection(collection), [collection])

  const perfumes = useMemo(() => (state.status === 'ready' ? state.db.perfumes : []), [state])
  const byId = useMemo(() => new Map(perfumes.map((p) => [p.id, p])), [perfumes])
  const owned = collection.map((id) => byId.get(id)).filter((p): p is Perfume => !!p)

  const results = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase()
    if (q.length < 2) return []
    return perfumes
      .filter((p) => `${p.name} ${p.brand}`.toLowerCase().includes(q))
      .slice(0, 8)
  }, [perfumes, deferredQuery])

  const recommendations = useMemo(
    () => recommend(perfumes, new Set(collection)),
    [perfumes, collection],
  )

  const add = (id: string) => {
    setCollection((c) => (c.includes(id) ? c : [...c, id]))
    setQuery('')
  }
  const remove = (id: string) => setCollection((c) => c.filter((x) => x !== id))
  const wipe = () => {
    clearAllData()
    setCollection([])
  }

  return (
    <div className="min-h-dvh bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      <main className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-10">
        <header className="flex flex-col gap-2">
          <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight">
            <Sparkles className="size-7 text-amber-600" aria-hidden />
            Scent Engine
          </h1>
          <p className="text-stone-600 dark:text-stone-400">
            Recomendaciones de perfumes según tu colección, calculadas en tu navegador.
          </p>
        </header>

        {state.status === 'loading' && <p className="text-stone-500">Cargando base de datos…</p>}
        {state.status === 'missing' && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
            No se encontró <code>data/perfumes_db.json</code>. Ejecuta el pipeline de{' '}
            <code>/pipeline</code> para generarlo.
          </p>
        )}
        {state.status === 'invalid' && (
          <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
            La base de datos no pasó la validación: {state.message}
          </p>
        )}

        {state.status === 'ready' && (
          <>
            <section className="flex flex-col gap-3">
              <label htmlFor="search" className="font-medium">
                Añade perfumes que ya tienes
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
                <input
                  id="search"
                  type="search"
                  autoComplete="off"
                  maxLength={MAX_QUERY_LENGTH}
                  value={query}
                  onChange={(e) => setQuery(e.target.value.slice(0, MAX_QUERY_LENGTH))}
                  placeholder={`Busca entre ${perfumes.length.toLocaleString('es-CO')} perfumes`}
                  className="w-full rounded-lg border border-stone-300 bg-white py-2 pr-3 pl-9 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-600/30 dark:border-stone-700 dark:bg-stone-900"
                />
              </div>
              {results.length > 0 && (
                <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white dark:divide-stone-800 dark:border-stone-800 dark:bg-stone-900">
                  {results.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => add(p.id)}
                        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-stone-100 dark:hover:bg-stone-800"
                      >
                        <span>
                          {label(p)} <span className="text-stone-500">· {p.brand}</span>
                        </span>
                        <Plus className="size-4 shrink-0 text-amber-600" aria-label="Añadir" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Tu colección ({owned.length})</h2>
                {owned.length > 0 && (
                  <button type="button" onClick={wipe} className="flex items-center gap-1 text-sm text-stone-500 hover:text-red-600">
                    <Trash2 className="size-4" aria-hidden /> Borrar mis datos
                  </button>
                )}
              </div>
              {owned.length === 0 ? (
                <p className="text-sm text-stone-500">Aún no has añadido perfumes.</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {owned.map((p) => (
                    <li key={p.id} className="flex items-center gap-1 rounded-full bg-stone-200 py-1 pr-1 pl-3 text-sm dark:bg-stone-800">
                      {p.name}
                      <button type="button" onClick={() => remove(p.id)} className="rounded-full p-1 hover:bg-stone-300 dark:hover:bg-stone-700" aria-label={`Quitar ${p.name}`}>
                        <X className="size-3" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {recommendations.length > 0 && (
              <section className="flex flex-col gap-3">
                <h2 className="text-lg font-semibold">Recomendados para ti</h2>
                <ol className="flex flex-col gap-2">
                  {recommendations.map(({ perfume, similarity }) => (
                    <li key={perfume.id} className="flex items-center justify-between gap-3 rounded-lg border border-stone-200 bg-white px-3 py-2 dark:border-stone-800 dark:bg-stone-900">
                      <span>
                        {label(perfume)} <span className="text-stone-500">· {perfume.brand}</span>
                      </span>
                      <span className="shrink-0 text-sm text-stone-500 tabular-nums">
                        {Math.round(similarity * 100)}% afinidad
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </>
        )}

        <footer className="flex flex-col gap-2 border-t border-stone-200 pt-6 text-xs text-stone-500 dark:border-stone-800">
          <p className="flex items-center gap-1">
            <ShieldCheck className="size-4" aria-hidden />
            Tu colección se guarda solo en este navegador (localStorage). No usamos servidores, cookies ni analítica.
          </p>
          <p>
            Las recomendaciones son orientativas y no constituyen publicidad ni tienen relación comercial con las marcas
            mencionadas.
          </p>
          <p>
            Datos de la comunidad de{' '}
            <a className="underline" href="https://www.parfumo.com/" target="_blank" rel="noopener noreferrer">
              Parfumo
            </a>
            , recopilados por Olga G. y publicados por TidyTuesday (2024-12-10) y en{' '}
            <a className="underline" href="https://huggingface.co/datasets/junyeong-nero/perfume-dataset" target="_blank" rel="noopener noreferrer">
              Hugging Face
            </a>
            . Los datos derivados se comparten bajo licencia{' '}
            <a className="underline" href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener noreferrer">
              CC BY-NC-SA 4.0
            </a>
            .
          </p>
        </footer>
      </main>
    </div>
  )
}
