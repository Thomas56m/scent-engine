import { useCallback, useEffect, useRef, useState } from 'react'
import { CollectionPanel } from './components/CollectionPanel'
import { Comparator } from './components/Comparator'
import { DetailDrawer } from './components/DetailDrawer'
import { Explorer } from './components/Explorer'
import { FiltersPanel } from './components/FiltersPanel'
import { GapPanel } from './components/GapPanel'
import { Hero, SiteFooter, SiteHeader } from './components/Layout'
import { LegalDialog } from './components/LegalDialog'
import { MassAppealSwitch } from './components/MassAppealSwitch'
import { PinnedComparator } from './components/PinnedComparator'
import { Recommendations } from './components/Recommendations'
import { Showcase } from './components/Showcase'
import { scrollToElement } from './components/ui'
import { WorkspaceTabs } from './components/WorkspaceTabs'
import { panelId, tabId, workspaceFromHash, workspaceOf } from './components/workspaceNav'
import { comparatorCopy, customFragrance, type WorkspaceId } from './config/siteConfig'
import { useBottleTone, type BottleSelection } from './hooks/useBottleTone'
import { useScentEngine } from './hooks/useScentEngine'
import { MAX_CUSTOM, type CustomFragrance } from './lib/custom'
import { legalDocFromHash, type LegalDocId } from './lib/legal'
import { MAX_COLLECTION, type Preferences } from './lib/prefs'
import type { Perfume } from './lib/schema'

const TOAST_MS = 4000

export default function App() {
  const engine = useScentEngine()
  const { db, prefs, updatePrefs } = engine
  const [legalDoc, setLegalDoc] = useState<LegalDocId | null>(() => legalDocFromHash(window.location.hash))
  const [tab, setTab] = useState<WorkspaceId>(() => workspaceFromHash(window.location.hash) ?? 'descubrir')
  // Lo que muestra el frasco 3D. No se persiste: es solo un estado de la vista.
  const [selection, setSelection] = useState<BottleSelection>(null)
  // Perfume abierto en el panel de detalle y el botón al que vuelve el foco al cerrarlo.
  const [detail, setDetail] = useState<{ id: string; returnTo: string } | null>(null)
  const [toast, setToast] = useState('')
  const toastTimer = useRef<number | undefined>(undefined)

  /** Lleva la vista a un elemento (cambiando de pestaña si hace falta) y le pasa el foco. */
  const reveal = useCallback((id: string, focusId = id) => {
    const target = workspaceOf(document.getElementById(id))
    if (target) setTab(target)
    // Doble rAF: la pestaña se muestra en el siguiente render y luego se desplaza.
    window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => {
        scrollToElement(document.getElementById(id))
        document.getElementById(focusId)?.focus({ preventScroll: true })
      }),
    )
  }, [])

  // Anclas: los documentos legales abren su modal (#privacidad, …) y las de sección cambian de pestaña.
  useEffect(() => {
    const onHash = () => {
      const hash = window.location.hash
      setLegalDoc(legalDocFromHash(hash))
      const ws = workspaceFromHash(hash)
      if (!ws) return
      setTab(ws)
      const id = hash.slice(1)
      const el = document.getElementById(id)
      window.requestAnimationFrame(() => scrollToElement(el ?? document.getElementById(panelId(ws))))
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const selectTab = useCallback((id: WorkspaceId) => {
    setTab(id)
    // La URL refleja la pestaña (enlace compartible) sin llenar el historial.
    if (!legalDocFromHash(window.location.hash)) window.history.replaceState(null, '', `#${id}`)
  }, [])

  const closeLegal = useCallback(() => {
    setLegalDoc(null)
    if (legalDocFromHash(window.location.hash)) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }
  }, [])

  const { tone, caption } = useBottleTone({
    selection,
    byId: engine.byId,
    contexts: engine.contexts,
    prefs,
    ownedProfiles: engine.ownedProfiles,
  })

  /** Cambiar clima, momento o estilo manda sobre el perfume elegido: el frasco sigue al filtro. */
  const changePrefs = useCallback(
    (patch: Partial<Preferences>) => {
      if ('season' in patch || 'time' in patch || 'style' in patch) setSelection(null)
      updatePrefs(patch)
    },
    [updatePrefs],
  )

  /** Desde el detector de vacíos: aplica el filtro y lleva a los resultados. */
  const fillGap = useCallback(
    (patch: Partial<Preferences>) => {
      changePrefs(patch)
      reveal('recomendados', 'recs-title')
    },
    [changePrefs, reveal],
  )

  const showInBottle = useCallback(
    (next: Exclude<BottleSelection, null>) => {
      setSelection(next)
      reveal('frasco')
    },
    [reveal],
  )

  const showPerfume = useCallback(
    (id: string, returnTo: string) => showInBottle({ kind: 'perfume', id, returnTo }),
    [showInBottle],
  )

  const say = useCallback((message: string) => {
    setToast(message)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), TOAST_MS)
  }, [])
  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  const { togglePin: enginePin } = engine
  const togglePin = useCallback(
    (id: string): boolean => {
      const ok = enginePin(id)
      if (!ok) say(comparatorCopy.full)
      return ok
    },
    [enginePin, say],
  )

  const openDetail = useCallback((id: string, returnTo: string) => setDetail({ id, returnTo }), [])
  const closeDetail = useCallback(() => {
    setDetail((d) => {
      if (d) window.requestAnimationFrame(() => document.getElementById(d.returnTo)?.focus({ preventScroll: true }))
      return null
    })
  }, [])

  const { addCustom, removeCustom, termIndex } = engine
  /** Si la fragancia borrada era la del frasco, el frasco vuelve a tu perfil o a los filtros. */
  const deleteCustom = useCallback(
    (id: string) => {
      removeCustom(id)
      setSelection((s) => (s?.kind === 'perfume' && s.id === id ? null : s))
    },
    [removeCustom],
  )
  const saveCustom = useCallback(
    (fragrance: CustomFragrance): string | null => {
      const problem = addCustom(fragrance)
      return problem === 'duplicate' ? customFragrance.duplicate
        : problem === 'limit' ? customFragrance.limit(MAX_CUSTOM)
        : null
    },
    [addCustom],
  )
  const isKnownNote = useCallback((note: string) => termIndex.has(`n:${note}`), [termIndex])

  const returnTo = selection?.returnTo
  const onReturn = returnTo ? () => reveal(returnTo) : null

  const detailPerfume = detail ? (engine.byId.get(detail.id) ?? null) : null
  const pinnedPerfumes = engine.pins.map((id) => engine.byId.get(id)).filter((p): p is Perfume => p !== undefined)
  const shownId = selection?.kind === 'perfume' ? selection.id : null

  const panel = (id: WorkspaceId) => ({
    id: panelId(id),
    role: 'tabpanel' as const,
    'aria-labelledby': tabId(id),
    'data-workspace': id,
    hidden: tab !== id,
    tabIndex: -1,
    className: 'flex flex-col gap-20 outline-none',
  })

  return (
    <div className="min-h-dvh text-ink">
      <SiteHeader />
      <main id="contenido" tabIndex={-1} className="mx-auto flex max-w-7xl flex-col px-5 outline-none sm:px-8">
        <WorkspaceTabs active={tab} onSelect={selectTab} badges={{ comparador: engine.pins.length }} />

        {engine.state.status === 'loading' && (
          <p role="status" className="mt-10 flex items-center gap-3 text-muted">
            <span className="size-2 rounded-full bg-accent motion-safe:animate-ping" aria-hidden />
            Cargando el catálogo de fragancias…
          </p>
        )}
        {engine.state.status === 'missing' && (
          <p role="alert" className="mt-10 rounded-3xl border border-line-strong bg-surface p-5 text-sm">
            No se encontró <code>data/perfumes_db.json</code>. Ejecuta el pipeline de <code>/pipeline</code> para generarlo.
          </p>
        )}
        {engine.state.status === 'invalid' && (
          <p role="alert" className="mt-10 rounded-3xl border border-danger bg-surface p-5 text-sm text-danger">
            La base de datos no pasó la validación: {engine.state.message}
          </p>
        )}

        <div {...panel('descubrir')}>
          <Hero
            catalog={db ? engine.perfumes.length : null}
            rankMs={engine.rankMs}
            noticeAck={engine.noticeAck}
            onAcknowledge={engine.acknowledge}
            stage={<Showcase tone={tone} caption={caption} onReturn={onReturn} />}
            controls={
              <div className="flex flex-col gap-4 border-y border-line py-5">
                <MassAppealSwitch checked={prefs.massAppeal} onChange={(massAppeal) => changePrefs({ massAppeal })} />
                <a href="#filtros" className="w-fit text-sm font-semibold underline decoration-line-strong underline-offset-4 hover:decoration-accent">
                  Afinar clima, estilo, novedad y notas
                </a>
              </div>
            }
          />
          {db && (
            <>
              <div id="filtros" tabIndex={-1} className="outline-none">
                <FiltersPanel prefs={prefs} onChange={changePrefs} vocab={engine.vocab} perfumes={engine.perfumes} />
              </div>
              <Recommendations
                items={engine.recommendations}
                contexts={engine.contexts}
                db={db}
                metrics={engine.metrics}
                massAppeal={prefs.massAppeal}
                pins={engine.pins}
                hasCollection={engine.owned.length > 0}
                hasContext={engine.hasContext}
                pending={engine.pending}
                shownId={shownId}
                onShow={showPerfume}
                onOpen={openDetail}
                onTogglePin={togglePin}
              />
            </>
          )}
        </div>

        <div {...panel('explorar')}>
          {db && (
            <Explorer
              perfumes={engine.perfumes}
              vocab={engine.vocab}
              termIndex={engine.termIndex}
              contexts={engine.contexts}
              metrics={engine.metrics}
              affinity={engine.affinityById}
              ratingScale={db.ratingScale}
              ownedIds={engine.ownedIds}
              pins={engine.pins}
              onOpen={openDetail}
              onTogglePin={togglePin}
            />
          )}
        </div>

        <div {...panel('coleccion')}>
          {db && (
            <div id="coleccion" className="grid items-start gap-5 pt-10 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <CollectionPanel
                  perfumes={engine.perfumes}
                  owned={engine.ownedCatalog}
                  ownedIds={engine.ownedIds}
                  limit={MAX_COLLECTION}
                  custom={engine.custom}
                  isKnownNote={isKnownNote}
                  shownId={shownId}
                  onToggle={engine.toggle}
                  onAddCustom={saveCustom}
                  onRemoveCustom={deleteCustom}
                  onShow={showPerfume}
                  onExport={engine.exportBackup}
                  onImport={engine.importBackup}
                  onWipe={engine.wipe}
                />
              </div>
              <div className="lg:col-span-6">
                <GapPanel profiles={engine.ownedProfiles} onFill={fillGap} />
              </div>
            </div>
          )}
        </div>

        <div {...panel('comparador')}>
          {db && (
            <>
              <PinnedComparator
                pinned={pinnedPerfumes}
                contexts={engine.contexts}
                metrics={engine.metrics}
                db={db}
                onUnpin={togglePin}
                onClear={engine.clearPins}
                onOpen={openDetail}
              />
              <Comparator
                owned={engine.owned}
                ownedProfiles={engine.ownedProfiles}
                recommendations={engine.recommendations}
                contexts={engine.contexts}
                db={db}
                selection={selection}
                onShow={showInBottle}
              />
            </>
          )}
        </div>
      </main>
      <SiteFooter />

      {db && (
        <DetailDrawer
          perfume={detailPerfume}
          ctx={detailPerfume ? engine.contexts.get(detailPerfume.id) : undefined}
          metrics={detailPerfume ? engine.metrics.get(detailPerfume.id) : undefined}
          db={db}
          owned={engine.owned}
          affinity={detailPerfume ? (engine.affinityById.get(detailPerfume.id) ?? null) : null}
          accordAffinity={detailPerfume ? (engine.accordAffinityById.get(detailPerfume.id) ?? null) : null}
          creatorTags={detailPerfume ? (db.creatorPicks.get(detailPerfume.id) ?? []) : []}
          inCollection={detailPerfume ? engine.ownedIds.has(detailPerfume.id) : false}
          pinned={detailPerfume ? engine.pins.includes(detailPerfume.id) : false}
          onToggleCollection={engine.toggle}
          onTogglePin={togglePin}
          onShow={(id) => {
            const back = detail?.returnTo
            setDetail(null)
            showInBottle({ kind: 'perfume', id, returnTo: back })
          }}
          onClose={closeDetail}
        />
      )}

      <p
        role="status"
        aria-live="polite"
        className={`pointer-events-none fixed inset-x-5 bottom-5 z-40 mx-auto w-fit max-w-md rounded-full bg-ink px-5 py-3 text-sm text-canvas shadow-2xl transition-opacity duration-200 ${toast ? 'opacity-100' : 'opacity-0'}`}
      >
        {toast}
      </p>

      <LegalDialog doc={legalDoc} onClose={closeLegal} />
    </div>
  )
}

