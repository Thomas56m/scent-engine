import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { results } from '../config/siteConfig'
import { backupFileName, createBackup, downloadBlob, type Backup } from '../lib/backup'
import { buildContextIndex, type ContextProfile } from '../lib/context'
import { loadDb, type DbState } from '../lib/db'
import { measure } from '../lib/measure'
import { prepare, rank, type Recommendation } from '../lib/engine'
import { DEFAULT_PREFERENCES, MAX_COLLECTION, type Preferences } from '../lib/prefs'
import type { Perfume } from '../lib/schema'
import {
  clearAllData,
  loadCollection,
  loadNoticeAck,
  loadPreferences,
  saveCollection,
  saveNoticeAck,
  savePreferences,
} from '../lib/storage'

/**
 * Estado y cálculo de la app: catálogo, colección, preferencias y recomendaciones. Todo corre en el
 * navegador; lo único que se persiste (colección, filtros y aviso leído) pasa por lib/storage.ts.
 */
export function useScentEngine() {
  const [state, setState] = useState<DbState>({ status: 'loading' })
  const [collection, setCollection] = useState<string[]>(loadCollection)
  const [prefs, setPrefs] = useState<Preferences>(loadPreferences)
  const [noticeAck, setNoticeAck] = useState(loadNoticeAck)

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
  const brandCount = useMemo(() => (db ? new Set(perfumes.map((p) => p.brand)).size : null), [db, perfumes])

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
  const ranked = useMemo((): { items: readonly Recommendation[]; ms: number | null } => {
    const excluded = new Set(
      deferredPrefs.blacklist.map((t) => termIndex.get(t)).filter((i): i is number => i !== undefined),
    )
    const { value: items, ms } = measure(() =>
      rank(prepared, contexts, {
        k: results.max,
        poolSize: results.poolSize,
        novelty: deferredPrefs.novelty,
        hiddenGems: deferredPrefs.hiddenGems,
        context: { season: deferredPrefs.season, time: deferredPrefs.time, style: deferredPrefs.style },
        excluded,
      }),
    )
    // Tiempo real de este equipo, para la métrica del hero (solo si hubo algo que calcular).
    return { items, ms: items.length > 0 ? ms : null }
  }, [prepared, contexts, deferredPrefs, termIndex])

  const toggle = useCallback((id: string) => {
    setCollection((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= MAX_COLLECTION ? c : [...c, id]))
  }, [])

  const updatePrefs = useCallback((patch: Partial<Preferences>) => setPrefs((p) => ({ ...p, ...patch })), [])

  const exportBackup = useCallback(
    () => downloadBlob(createBackup(collection, prefs), backupFileName()),
    [collection, prefs],
  )

  const importBackup = useCallback(
    (backup: Backup): string => {
      const known = backup.collection.filter((id) => byId.has(id))
      const merged = [...new Set([...collection, ...known])].slice(0, MAX_COLLECTION)
      const added = merged.length - collection.length
      const unknown = backup.collection.length - known.length
      setCollection(merged)
      if (backup.preferences) setPrefs(backup.preferences)
      return [
        added === 1 ? 'Respaldo importado: 1 perfume nuevo.' : `Respaldo importado: ${added} perfumes nuevos.`,
        unknown > 0 ? `${unknown} no están en el catálogo actual y se ignoraron.` : '',
        backup.preferences ? 'También se restauraron tus filtros.' : '',
      ]
        .filter(Boolean)
        .join(' ')
    },
    [byId, collection],
  )

  const wipe = useCallback(() => {
    clearAllData()
    setCollection([])
    setPrefs(DEFAULT_PREFERENCES)
    setNoticeAck(false)
  }, [])

  const acknowledge = useCallback(() => {
    saveNoticeAck()
    setNoticeAck(true)
  }, [])

  return {
    state,
    db,
    perfumes,
    vocab,
    byId,
    contexts,
    brandCount,
    owned,
    ownedIds,
    ownedProfiles,
    prefs,
    pending: deferredPrefs !== prefs,
    hasContext: prefs.season !== null || prefs.time !== null || prefs.style !== null,
    recommendations: ranked.items,
    rankMs: ranked.ms,
    noticeAck,
    toggle,
    updatePrefs,
    exportBackup,
    importBackup,
    wipe,
    acknowledge,
  }
}
