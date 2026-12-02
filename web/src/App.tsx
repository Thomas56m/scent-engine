import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Info, ShieldCheck, Sparkles } from 'lucide-react'
import { CollectionPanel } from './components/CollectionPanel'
import { FiltersPanel } from './components/FiltersPanel'
import { GapPanel } from './components/GapPanel'
import { LegalDialog } from './components/LegalDialog'
import { Recommendations } from './components/Recommendations'
import { backupFileName, createBackup, downloadBlob, type Backup } from './lib/backup'
import { buildContextIndex, type ContextProfile } from './lib/context'
import { loadDb, type DbState } from './lib/db'
import { prepare, rank } from './lib/engine'
import { DEFAULT_PREFERENCES, MAX_COLLECTION, type Preferences } from './lib/prefs'
import type { Perfume } from './lib/schema'
import {
  clearAllData,
  loadCollection,
  loadNoticeAck,
  loadPreferences,
  saveCollection,
  saveNoticeAck,
  savePreferences,
} from './lib/storage'

export default function App() {
  const [state, setState] = useState<DbState>({ status: 'loading' })
  const [collection, setCollection] = useState<string[]>(loadCollection)
  const [prefs, setPrefs] = useState<Preferences>(loadPreferences)
  const [noticeAck, setNoticeAck] = useState(loadNoticeAck)
  const [legalOpen, setLegalOpen] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    loadDb(controller.signal).then(setState)
    return () => controller.abort()
  }, [])

  useEffect(() => saveCollection(collection), [collection])
  useEffect(() => savePreferences(prefs), [prefs])

  const db = state.status === 'ready' ? state.db : null
  const perfumes = useMemo(() => db?.perfumes ?? [], [db])
  const vocab = useMemo(() => db?.vocab ?? [], [db])
  const byId = useMemo(() => new Map(perfumes.map((p) => [p.id, p])), [perfumes])
  const termIndex = useMemo(() => new Map(vocab.map((t, i) => [t, i])), [vocab])
  const contexts = useMemo(() => buildContextIndex(perfumes, vocab), [perfumes, vocab])

  const ownedIds = useMemo(() => new Set(collection), [collection])
  const owned = useMemo(
    () => collection.map((id) => byId.get(id)).filter((p): p is Perfume => p !== undefined),
    [collection, byId],
  )
  const ownedProfiles = useMemo(
    () => owned.map((p) => contexts.get(p.id)).filter((c): c is ContextProfile => c !== undefined),
    [owned, contexts],
  )

  // Lo que depende solo de la colección se calcula una vez; los controles re-ordenan en diferido.
  const prepared = useMemo(() => prepare(perfumes, ownedIds), [perfumes, ownedIds])
  const deferredPrefs = useDeferredValue(prefs)
  const recommendations = useMemo(() => {
    const excluded = new Set(
      deferredPrefs.blacklist.map((t) => termIndex.get(t)).filter((i): i is number => i !== undefined),
    )
    return rank(prepared, contexts, {
      novelty: deferredPrefs.novelty,
      hiddenGems: deferredPrefs.hiddenGems,
      context: { season: deferredPrefs.season, time: deferredPrefs.time, style: deferredPrefs.style },
      excluded,
    })
  }, [prepared, contexts, deferredPrefs, termIndex])

  const hasContext = prefs.season !== null || prefs.time !== null || prefs.style !== null

  const toggle = useCallback((id: string) => {
    setCollection((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= MAX_COLLECTION ? c : [...c, id]))
  }, [])

  const updatePrefs = useCallback((patch: Partial<Preferences>) => setPrefs((p) => ({ ...p, ...patch })), [])

  const exportBackup = () => downloadBlob(createBackup(collection, prefs), backupFileName())

  const importBackup = (backup: Backup): string => {
    const known = backup.collection.filter((id) => byId.has(id))
    const merged = [...new Set([...collection, ...known])].slice(0, MAX_COLLECTION)
    const added = merged.length - collection.length
    const unknown = backup.collection.length - known.length
    setCollection(merged)
    if (backup.preferences) setPrefs(backup.preferences)
    return [
      `Respaldo importado: ${added} perfume${added === 1 ? '' : 's'} nuevo${added === 1 ? '' : 's'}.`,
      unknown > 0 ? `${unknown} no existen en el catálogo actual y se ignoraron.` : '',
      backup.preferences ? 'Filtros y preferencias restaurados.' : '',
    ]
      .filter(Boolean)
      .join(' ')
  }

  const wipe = () => {
    clearAllData()
    setCollection([])
    setPrefs(DEFAULT_PREFERENCES)
    setNoticeAck(false)
  }

  const acknowledge = () => {
    saveNoticeAck()
    setNoticeAck(true)
  }

  return (
    <div className="min-h-dvh bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8 sm:py-10">
        <header className="flex flex-col gap-2">
          <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight">
            <Sparkles className="size-7 text-amber-600" aria-hidden />
            Scent Engine
          </h1>
          <p className="text-stone-600 dark:text-stone-400">
            Recomendaciones de perfumes según tu colección y el contexto, calculadas en tu navegador.
          </p>
        </header>

        {!noticeAck && (
          <div role="note" className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 sm:flex-row sm:items-center dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            <Info className="size-5 shrink-0" aria-hidden />
            <p className="flex-1">
              Herramienta estadística independiente, sin afiliación con marcas. Tus datos se quedan en este dispositivo. Prueba
              siempre un decant en tu piel antes de comprar: los perfumes pueden causar alergias.
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setLegalOpen(true)} className="rounded-lg border border-amber-400 px-3 py-1.5 hover:bg-amber-100 dark:border-amber-700 dark:hover:bg-amber-900">
                Leer avisos
              </button>
              <button type="button" onClick={acknowledge} className="rounded-lg bg-amber-600 px-3 py-1.5 font-medium text-white hover:bg-amber-700">
                Entendido
              </button>
            </div>
          </div>
        )}

        {state.status === 'loading' && <p className="text-stone-500">Cargando base de datos…</p>}
        {state.status === 'missing' && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
            No se encontró <code>data/perfumes_db.json</code>. Ejecuta el pipeline de <code>/pipeline</code> para generarlo.
          </p>
        )}
        {state.status === 'invalid' && (
          <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
            La base de datos no pasó la validación: {state.message}
          </p>
        )}

        {db && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <div className="flex flex-col gap-6">
              <CollectionPanel
                perfumes={perfumes}
                owned={owned}
                ownedIds={ownedIds}
                limit={MAX_COLLECTION}
                onToggle={toggle}
                onExport={exportBackup}
                onImport={importBackup}
                onWipe={wipe}
              />
              <GapPanel profiles={ownedProfiles} onFill={updatePrefs} />
              <FiltersPanel prefs={prefs} onChange={updatePrefs} vocab={vocab} perfumes={perfumes} />
            </div>
            <Recommendations
              items={recommendations}
              contexts={contexts}
              ratingScale={db.ratingScale}
              hasCollection={owned.length > 0}
              hasContext={hasContext}
              onOpenLegal={() => setLegalOpen(true)}
            />
          </div>
        )}

        <footer className="flex flex-col gap-2 border-t border-stone-200 pt-6 text-xs text-stone-500 dark:border-stone-800">
          <p className="flex items-center gap-1">
            <ShieldCheck className="size-4" aria-hidden />
            Tu colección se guarda solo en este navegador (localStorage). No usamos servidores, cookies ni analítica.
          </p>
          <p>
            Herramienta estadística independiente: las recomendaciones son orientativas y no tienen relación comercial con
            las marcas mencionadas.{' '}
            <button type="button" onClick={() => setLegalOpen(true)} className="underline">
              Avisos legales, salud y privacidad
            </button>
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
      <LegalDialog open={legalOpen} onClose={() => setLegalOpen(false)} />
    </div>
  )
}
