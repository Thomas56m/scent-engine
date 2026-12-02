import { useCallback, useEffect, useState } from 'react'
import { CollectionPanel } from './components/CollectionPanel'
import { Comparator } from './components/Comparator'
import { FiltersPanel } from './components/FiltersPanel'
import { GapPanel } from './components/GapPanel'
import { Hero, SiteFooter, SiteHeader } from './components/Layout'
import { LegalDialog } from './components/LegalDialog'
import { Recommendations } from './components/Recommendations'
import { Showcase } from './components/Showcase'
import { scrollToElement } from './components/ui'
import { customFragrance } from './config/siteConfig'
import { useBottleTone, type BottleSelection } from './hooks/useBottleTone'
import { useScentEngine } from './hooks/useScentEngine'
import { MAX_CUSTOM, type CustomFragrance } from './lib/custom'
import { legalDocFromHash, type LegalDocId } from './lib/legal'
import { MAX_COLLECTION, type Preferences } from './lib/prefs'

/** Lleva la vista a un elemento y le pasa el foco (para teclado y lectores de pantalla). */
function reveal(id: string, focusId = id) {
  window.requestAnimationFrame(() => {
    scrollToElement(document.getElementById(id))
    document.getElementById(focusId)?.focus({ preventScroll: true })
  })
}

export default function App() {
  const engine = useScentEngine()
  const { db, prefs, updatePrefs } = engine
  const [legalDoc, setLegalDoc] = useState<LegalDocId | null>(() => legalDocFromHash(window.location.hash))
  // Lo que muestra el frasco 3D. No se persiste: es solo un estado de la vista.
  const [selection, setSelection] = useState<BottleSelection>(null)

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
    [changePrefs],
  )

  const showInBottle = useCallback((next: Exclude<BottleSelection, null>) => {
    setSelection(next)
    reveal('frasco')
  }, [])

  const showPerfume = useCallback(
    (id: string, returnTo: string) => showInBottle({ kind: 'perfume', id, returnTo }),
    [showInBottle],
  )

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

  return (
    <div className="min-h-dvh text-ink">
      <SiteHeader />
      <main id="contenido" tabIndex={-1} className="mx-auto flex max-w-7xl flex-col gap-20 px-5 outline-none sm:px-8">
        <Hero
          catalog={db ? engine.perfumes.length : null}
          rankMs={engine.rankMs}
          noticeAck={engine.noticeAck}
          onAcknowledge={engine.acknowledge}
          stage={<Showcase tone={tone} caption={caption} onReturn={onReturn} />}
        />

        {engine.state.status === 'loading' && (
          <p role="status" className="flex items-center gap-3 text-muted">
            <span className="size-2 rounded-full bg-accent motion-safe:animate-ping" aria-hidden />
            Cargando el catálogo de fragancias…
          </p>
        )}
        {engine.state.status === 'missing' && (
          <p role="alert" className="rounded-3xl border border-line-strong bg-surface p-5 text-sm">
            No se encontró <code>data/perfumes_db.json</code>. Ejecuta el pipeline de <code>/pipeline</code> para generarlo.
          </p>
        )}
        {engine.state.status === 'invalid' && (
          <p role="alert" className="rounded-3xl border border-danger bg-surface p-5 text-sm text-danger">
            La base de datos no pasó la validación: {engine.state.message}
          </p>
        )}

        {db && (
          <>
            <div id="coleccion" className="grid items-start gap-5 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <CollectionPanel
                  perfumes={engine.perfumes}
                  owned={engine.ownedCatalog}
                  ownedIds={engine.ownedIds}
                  limit={MAX_COLLECTION}
                  custom={engine.custom}
                  isKnownNote={isKnownNote}
                  shownId={selection?.kind === 'perfume' ? selection.id : null}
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
            <FiltersPanel prefs={prefs} onChange={changePrefs} vocab={engine.vocab} perfumes={engine.perfumes} />
            <Comparator
              owned={engine.owned}
              ownedProfiles={engine.ownedProfiles}
              recommendations={engine.recommendations}
              contexts={engine.contexts}
              db={db}
              selection={selection}
              onShow={showInBottle}
            />
            <Recommendations
              items={engine.recommendations}
              contexts={engine.contexts}
              db={db}
              hasCollection={engine.owned.length > 0}
              hasContext={engine.hasContext}
              pending={engine.pending}
              shownId={selection?.kind === 'perfume' ? selection.id : null}
              onShow={showPerfume}
            />
          </>
        )}
      </main>
      <SiteFooter />
      <LegalDialog doc={legalDoc} onClose={closeLegal} />
    </div>
  )
}
