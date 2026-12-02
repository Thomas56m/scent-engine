import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { CollectionPanel } from './components/CollectionPanel'
import { FiltersPanel } from './components/FiltersPanel'
import { GapPanel } from './components/GapPanel'
import { Hero, SiteFooter, SiteHeader } from './components/Layout'
import { LegalDialog } from './components/LegalDialog'
import { Recommendations } from './components/Recommendations'
import { scrollToElement } from './components/ui'
import { backupFileName, createBackup, downloadBlob, type Backup } from './lib/backup'
import { buildContextIndex, type ContextProfile } from './lib/context'
import { loadDb, type DbState } from './lib/db'
import { legalDocFromHash, type LegalDocId } from './lib/legal'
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

/** Resultados que se calculan y paginan (12 por página → 10 páginas). */
const MAX_RESULTS = 120
const POOL_SIZE = 480

export default function App() {
  const [state, setState] = useState<DbState>({ status: 'loading' })
  const [collection, setCollection] = useState<string[]>(loadCollection)
  const [prefs, setPrefs] = useState<Preferences>(loadPreferences)
  const [noticeAck, setNoticeAck] = useState(loadNoticeAck)
  const [legalDoc, setLegalDoc] = useState<LegalDocId | null>(() => legalDocFromHash(window.location.hash))

  useEffect(() => {
    const controller = new AbortController()
    loadDb(controller.signal).then(setState)
    return () => controller.abort()
  }, [])

  // Los documentos legales se abren por ancla (#privacidad, …): enlazables y con «Atrás» del navegador.
  useEffect(() => {
    const onHash = () => setLegalDoc(legalDocFromHash(window.location.hash))
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const closeLegal = useCallback(() => {
    setLegalDoc(null)
    if (legalDocFromHash(window.location.hash)) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }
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
      k: MAX_RESULTS,
      poolSize: POOL_SIZE,
      novelty: deferredPrefs.novelty,
      hiddenGems: deferredPrefs.hiddenGems,
      context: { season: deferredPrefs.season, time: deferredPrefs.time, style: deferredPrefs.style },
      excluded,
    })
  }, [prepared, contexts, deferredPrefs, termIndex])

  const brandCount = useMemo(() => (db ? new Set(perfumes.map((p) => p.brand)).size : null), [db, perfumes])
  const pending = deferredPrefs !== prefs
  const hasContext = prefs.season !== null || prefs.time !== null || prefs.style !== null

  const toggle = useCallback((id: string) => {
    setCollection((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= MAX_COLLECTION ? c : [...c, id]))
  }, [])

  const updatePrefs = useCallback((patch: Partial<Preferences>) => setPrefs((p) => ({ ...p, ...patch })), [])

  /** Desde el detector de vacíos: aplica el filtro y lleva al usuario a los resultados. */
  const fillGap = useCallback(
    (patch: Partial<Preferences>) => {
      updatePrefs(patch)
      window.requestAnimationFrame(() => {
        scrollToElement(document.getElementById('recomendados'))
        document.getElementById('recs-title')?.focus({ preventScroll: true })
      })
    },
    [updatePrefs],
  )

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
    <div className="min-h-dvh bg-canvas text-ink">
      <SiteHeader />
      <main id="contenido" tabIndex={-1} className="mx-auto flex max-w-7xl flex-col gap-16 px-5 outline-none sm:px-8">
        <Hero
          perfumes={db ? perfumes.length : null}
          brands={brandCount}
          noticeAck={noticeAck}
          onAcknowledge={acknowledge}
        />

        {state.status === 'loading' && (
          <p role="status" className="flex items-center gap-3 text-muted">
            <span className="size-2 rounded-full bg-accent motion-safe:animate-ping" aria-hidden />
            Cargando el catálogo de fragancias…
          </p>
        )}
        {state.status === 'missing' && (
          <p role="alert" className="rounded-3xl border border-line-strong bg-surface p-5 text-sm">
            No se encontró <code>data/perfumes_db.json</code>. Ejecuta el pipeline de <code>/pipeline</code> para generarlo.
          </p>
        )}
        {state.status === 'invalid' && (
          <p role="alert" className="rounded-3xl border border-danger bg-surface p-5 text-sm text-danger">
            La base de datos no pasó la validación: {state.message}
          </p>
        )}

        {db && (
          <>
            <div id="coleccion" className="grid items-start gap-5 lg:grid-cols-12">
              <div className="lg:col-span-6">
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
              </div>
              <div className="lg:col-span-6">
                <GapPanel profiles={ownedProfiles} onFill={fillGap} />
              </div>
            </div>
            <FiltersPanel prefs={prefs} onChange={updatePrefs} vocab={vocab} perfumes={perfumes} />
            <Recommendations
              items={recommendations}
              contexts={contexts}
              db={db}
              hasCollection={owned.length > 0}
              hasContext={hasContext}
              pending={pending}
            />
          </>
        )}
      </main>
      <SiteFooter />
      <LegalDialog doc={legalDoc} onClose={closeLegal} />
    </div>
  )
}
