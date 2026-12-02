import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { comparatorCopy, results } from '../config/siteConfig'
import { backupFileName, createBackup, downloadBlob, type Backup } from '../lib/backup'
import { buildContextIndex, type ContextProfile } from '../lib/context'
import { customKey, customToPerfume, MAX_CUSTOM, type CustomFragrance } from '../lib/custom'
import { loadDb, type DbState } from '../lib/db'
import { measure } from '../lib/measure'
import { prepare, rank, type Recommendation } from '../lib/engine'
import { buildMetricsIndex, catalogStats, type MetricsIndex } from '../lib/metrics'
import { DEFAULT_PREFERENCES, MAX_COLLECTION, type Preferences } from '../lib/prefs'
import type { Perfume } from '../lib/schema'
import {
  clearAllData,
  loadCollection,
  loadCustom,
  loadNoticeAck,
  loadPreferences,
  saveCollection,
  saveCustom,
  saveNoticeAck,
  savePreferences,
} from '../lib/storage'

/**
 * Estado y cálculo de la app: catálogo, colección, fragancias personalizadas, preferencias y
 * recomendaciones. Todo corre en el navegador; lo único que se persiste (colección, fragancias
 * personalizadas, filtros y aviso leído) pasa por lib/storage.ts.
 *
 * Las fragancias personalizadas se convierten en perfumes del motor y se tratan como parte de la
 * colección: entran al perfil, al detector de vacíos, al frasco y al respaldo, pero nunca se
 * recomiendan ni aparecen en el buscador del catálogo.
 */
export function useScentEngine() {
  const [state, setState] = useState<DbState>({ status: 'loading' })
  const [collection, setCollection] = useState<string[]>(loadCollection)
  const [prefs, setPrefs] = useState<Preferences>(loadPreferences)
  const [noticeAck, setNoticeAck] = useState(loadNoticeAck)
  const [custom, setCustom] = useState<CustomFragrance[]>(loadCustom)
  // Fragancias fijadas en el comparador (máx. 3). Estado de la vista: no se persiste.
  const [pins, setPins] = useState<string[]>([])

  useEffect(() => {
    const controller = new AbortController()
    loadDb(controller.signal).then(setState)
    return () => controller.abort()
  }, [])

  useEffect(() => saveCollection(collection), [collection])
  useEffect(() => savePreferences(prefs), [prefs])
  useEffect(() => saveCustom(custom), [custom])

  const db = state.status === 'ready' ? state.db : null
  const perfumes = useMemo(() => db?.perfumes ?? [], [db])
  const vocab = useMemo(() => db?.vocab ?? [], [db])
  const catalogById = useMemo(() => new Map(perfumes.map((p) => [p.id, p])), [perfumes])
  const termIndex = useMemo(() => new Map(vocab.map((t, i) => [t, i])), [vocab])
  const catalogContexts = useMemo(() => buildContextIndex(perfumes, vocab), [perfumes, vocab])
  const brandCount = useMemo(() => (db ? new Set(perfumes.map((p) => p.brand)).size : null), [db, perfumes])

  // Fragancias personalizadas como perfumes del motor (sin catálogo todavía, no hay vocabulario).
  const customPerfumes = useMemo(
    () => (db ? custom.map((c) => customToPerfume(c, termIndex, db)) : []),
    [custom, termIndex, db],
  )
  const contexts = useMemo(() => {
    if (customPerfumes.length === 0) return catalogContexts
    const merged = new Map(catalogContexts)
    for (const [id, ctx] of buildContextIndex(customPerfumes, vocab)) merged.set(id, ctx)
    return merged
  }, [catalogContexts, customPerfumes, vocab])
  // Métricas con procedencia (C bayesiana, aceptación, duración, estela…). Se calculan una vez.
  const stats = useMemo(() => catalogStats(perfumes), [perfumes])
  const catalogMetrics = useMemo(
    () => (db ? buildMetricsIndex(perfumes, catalogContexts, db, stats) : new Map()) as MetricsIndex,
    [db, perfumes, catalogContexts, stats],
  )
  const metrics = useMemo((): MetricsIndex => {
    if (!db || customPerfumes.length === 0) return catalogMetrics
    const merged = new Map(catalogMetrics)
    for (const [id, m] of buildMetricsIndex(customPerfumes, contexts, db, stats)) merged.set(id, m)
    return merged
  }, [db, catalogMetrics, customPerfumes, contexts, stats])
  const byId = useMemo(() => {
    if (customPerfumes.length === 0) return catalogById
    const merged = new Map(catalogById)
    for (const p of customPerfumes) merged.set(p.id, p)
    return merged
  }, [catalogById, customPerfumes])

  // ownedIds: solo IDs del catálogo (buscador, respaldo). El motor usa además las personalizadas.
  const ownedIds = useMemo(() => new Set(collection), [collection])
  const ownedCatalog = useMemo(
    () => collection.map((id) => catalogById.get(id)).filter((p): p is Perfume => p !== undefined),
    [collection, catalogById],
  )
  const owned = useMemo(() => [...ownedCatalog, ...customPerfumes], [ownedCatalog, customPerfumes])
  const ownedProfiles = useMemo(
    () => owned.map((p) => contexts.get(p.id)).filter((c): c is ContextProfile => c !== undefined),
    [owned, contexts],
  )

  // Lo que depende solo de la colección se calcula una vez; los controles re-ordenan en diferido.
  const prepared = useMemo(() => {
    if (customPerfumes.length === 0) return prepare(perfumes, ownedIds)
    const ids = new Set([...ownedIds, ...customPerfumes.map((p) => p.id)])
    return prepare([...perfumes, ...customPerfumes], ids)
  }, [perfumes, ownedIds, customPerfumes])
  const deferredPrefs = useDeferredValue(prefs)
  const ranked = useMemo((): { items: readonly Recommendation[]; ms: number | null } => {
    const excluded = new Set(
      deferredPrefs.blacklist.map((t) => termIndex.get(t)).filter((i): i is number => i !== undefined),
    )
    const { value: items, ms } = measure(() =>
      rank(prepared, contexts, metrics, {
        k: results.max,
        poolSize: results.poolSize,
        novelty: deferredPrefs.novelty,
        hiddenGems: deferredPrefs.hiddenGems,
        massAppeal: deferredPrefs.massAppeal,
        context: { season: deferredPrefs.season, time: deferredPrefs.time, style: deferredPrefs.style },
        excluded,
      }),
    )
    // Tiempo real de este equipo, para la métrica del hero (solo si hubo algo que calcular).
    return { items, ms: items.length > 0 ? ms : null }
  }, [prepared, contexts, metrics, deferredPrefs, termIndex])

  /** Afinidad de cada candidato con la colección (para ordenar el explorador por relevancia). */
  const affinityById = useMemo(
    () => new Map(prepared.collectionSize > 0 ? prepared.items.map((c) => [c.perfume.id, c.affinity]) : []),
    [prepared],
  )
  const accordAffinityById = useMemo(
    () => new Map(prepared.items.filter((c) => c.accordAffinity !== null).map((c) => [c.perfume.id, c.accordAffinity as number])),
    [prepared],
  )

  /** Fija o quita una fragancia del comparador. Devuelve false si ya hay 3 fijadas. */
  const togglePin = useCallback(
    (id: string): boolean => {
      if (!pins.includes(id) && pins.length >= comparatorCopy.max) return false
      setPins((list) =>
        list.includes(id) ? list.filter((x) => x !== id) : list.length >= comparatorCopy.max ? list : [...list, id],
      )
      return true
    },
    [pins],
  )
  const clearPins = useCallback(() => setPins([]), [])

  const toggle = useCallback((id: string) => {
    setCollection((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= MAX_COLLECTION ? c : [...c, id]))
  }, [])

  const updatePrefs = useCallback((patch: Partial<Preferences>) => setPrefs((p) => ({ ...p, ...patch })), [])

  /** Añade una fragancia personalizada ya validada. Devuelve un error legible o null. */
  const addCustom = useCallback(
    (fragrance: CustomFragrance): 'duplicate' | 'limit' | null => {
      if (custom.length >= MAX_CUSTOM) return 'limit'
      if (custom.some((c) => customKey(c) === customKey(fragrance))) return 'duplicate'
      // El actualizador funcional repite las comprobaciones: dos guardados seguidos no se pisan.
      setCustom((list) =>
        list.length >= MAX_CUSTOM || list.some((c) => customKey(c) === customKey(fragrance)) ? list : [...list, fragrance],
      )
      return null
    },
    [custom],
  )

  const removeCustom = useCallback((id: string) => {
    setCustom((list) => list.filter((c) => c.id !== id))
    setPins((list) => list.filter((x) => x !== id))
  }, [])

  const exportBackup = useCallback(
    () => downloadBlob(createBackup(collection, prefs, custom), backupFileName()),
    [collection, prefs, custom],
  )

  const importBackup = useCallback(
    (backup: Backup): string => {
      const known = backup.collection.filter((id) => catalogById.has(id))
      const merged = [...new Set([...collection, ...known])].slice(0, MAX_COLLECTION)
      const added = merged.length - collection.length
      const unknown = backup.collection.length - known.length
      // Personalizadas: se suman las que no tengas ya (misma marca y nombre), hasta el máximo.
      const keys = new Set(custom.map(customKey))
      const ids = new Set(custom.map((c) => c.id))
      const incoming: CustomFragrance[] = []
      for (const c of backup.custom ?? []) {
        // También descarta duplicados dentro del propio respaldo (misma marca y nombre).
        if (keys.has(customKey(c)) || ids.has(c.id)) continue
        keys.add(customKey(c))
        ids.add(c.id)
        incoming.push(c)
      }
      const mergedCustom = [...custom, ...incoming].slice(0, MAX_CUSTOM)
      const addedCustom = mergedCustom.length - custom.length
      setCollection(merged)
      setCustom(mergedCustom)
      if (backup.preferences) setPrefs(backup.preferences)
      return [
        added === 1 ? 'Respaldo importado: 1 perfume nuevo.' : `Respaldo importado: ${added} perfumes nuevos.`,
        unknown > 0 ? `${unknown} no están en el catálogo actual y se ignoraron.` : '',
        addedCustom > 0 ? (addedCustom === 1 ? '1 fragancia personalizada nueva.' : `${addedCustom} fragancias personalizadas nuevas.`) : '',
        backup.preferences ? 'También se restauraron tus filtros.' : '',
      ]
        .filter(Boolean)
        .join(' ')
    },
    [catalogById, collection, custom],
  )

  const wipe = useCallback(() => {
    clearAllData()
    setCollection([])
    setCustom([])
    setPins([])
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
    metrics,
    affinityById,
    accordAffinityById,
    pins,
    togglePin,
    clearPins,
    brandCount,
    owned,
    ownedCatalog,
    ownedIds,
    ownedProfiles,
    custom,
    termIndex,
    addCustom,
    removeCustom,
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
