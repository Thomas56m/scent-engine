import { useCallback, useId, useMemo, useRef, useState } from 'react'
import { customFragrance as customCopy, origins, sections, showcase, site } from '../config/siteConfig'
import { ExternalLink, Eye, FileDown, FileUp, Plus, ShieldCheck, Trash2, X } from 'lucide-react'
import { accordLabel } from '../lib/context'
import { proposalUrl, type CustomFragrance } from '../lib/custom'
import { readBackup, type Backup } from '../lib/backup'
import { count, perfumeLabel } from '../lib/format'
import type { Perfume } from '../lib/schema'
import { buildPerfumeIndex, search } from '../lib/search'
import { Combobox, type ComboboxOption } from './Combobox'
import { CustomFragranceDialog } from './CustomFragranceDialog'
import { iconButton, panel, pillGhost, pillPrimary, pillQuiet } from './ui'

interface Props {
  perfumes: readonly Perfume[]
  /** Perfumes del catálogo que tienes (sin las fragancias personalizadas). */
  owned: readonly Perfume[]
  ownedIds: ReadonlySet<string>
  limit: number
  custom: readonly CustomFragrance[]
  isKnownNote: (note: string) => boolean
  shownId: string | null
  onToggle: (id: string) => void
  onAddCustom: (fragrance: CustomFragrance) => string | null
  onRemoveCustom: (id: string) => void
  onShow: (id: string, returnTo: string) => void
  onExport: () => void
  onImport: (backup: Backup) => string
  onWipe: () => void
}

type Status = { kind: 'ok' | 'error'; text: string } | null

export function CollectionPanel({
  perfumes,
  owned,
  ownedIds,
  limit,
  custom,
  isKnownNote,
  shownId,
  onToggle,
  onAddCustom,
  onRemoveCustom,
  onShow,
  onExport,
  onImport,
  onWipe,
}: Props) {
  const index = useMemo(() => buildPerfumeIndex(perfumes), [perfumes])
  const fileRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<Status>(null)
  const [importOpen, setImportOpen] = useState(false)
  // El consentimiento vale solo para esta importación: no se guarda en ningún lado.
  const [consent, setConsent] = useState(false)
  const [customOpen, setCustomOpen] = useState(false)
  const importId = useId()

  const getOptions = useCallback(
    (q: string): ComboboxOption[] =>
      search(index, q).map((p) => ({
        key: p.id,
        primary: perfumeLabel(p),
        secondary: p.origin === 'supplement' ? `${p.brand} · ${origins.supplement.toLowerCase()}` : p.brand,
        active: ownedIds.has(p.id),
      })),
    [index, ownedIds],
  )

  const closeImport = () => {
    setImportOpen(false)
    setConsent(false)
  }

  const onFile = async (file: File | undefined) => {
    if (!file || !consent) return
    const result = await readBackup(file)
    setStatus(result.ok ? { kind: 'ok', text: onImport(result.backup) } : { kind: 'error', text: result.error })
    if (fileRef.current) fileRef.current.value = ''
    if (result.ok) closeImport()
  }

  const wipe = () => {
    if (window.confirm('¿Borrar tu colección (con las fragancias personalizadas), tus filtros y tus preferencias de este navegador? No se puede deshacer.')) {
      onWipe()
      closeImport()
      setStatus({ kind: 'ok', text: 'Se borraron todos los datos guardados por la app en este navegador.' })
    }
  }

  const saveCustom = (fragrance: CustomFragrance) => {
    const problem = onAddCustom(fragrance)
    if (!problem) setStatus({ kind: 'ok', text: customCopy.added(fragrance.name) })
    return problem
  }

  const removeCustom = (c: CustomFragrance) => {
    if (window.confirm(customCopy.removeConfirm(c.name))) {
      onRemoveCustom(c.id)
      setStatus({ kind: 'ok', text: customCopy.removed(c.name) })
    }
  }

  const hasAny = owned.length > 0 || custom.length > 0

  return (
    <section aria-labelledby="collection-title" className={`${panel} flex flex-col gap-6 p-6 sm:p-8`}>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-accent">{sections.collection.eyebrow}</p>
          <h2 id="collection-title" className="font-display-tight mt-2 text-4xl sm:text-5xl">
            {sections.collection.title}
          </h2>
        </div>
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <ShieldCheck className="size-4" aria-hidden />
          <span>
            <span className="font-semibold text-ink tabular-nums">{owned.length}</span> de {limit}
            {custom.length > 0 && (
              <>
                {' '}
                + <span className="font-semibold text-ink tabular-nums">{custom.length}</span>{' '}
                {custom.length === 1 ? 'personalizada' : 'personalizadas'}
              </>
            )}
            , guardados solo en este navegador
          </span>
        </p>
      </header>

      <Combobox
        inputId="collection-search"
        label="Añade o quita perfumes que ya tienes"
        hint="Escribe al menos 2 letras. Flechas para recorrer, Enter para elegir, Escape para limpiar."
        placeholder={`Busca entre ${count(perfumes.length)} perfumes por nombre o marca`}
        getOptions={getOptions}
        onSelect={onToggle}
        activeLabel="Quitar"
        inactiveLabel={owned.length >= limit ? 'Límite' : 'Añadir'}
      />

      <div className="-mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
        <span>¿No está en el catálogo?</span>
        <button
          type="button"
          onClick={() => setCustomOpen(true)}
          className={`${pillGhost} min-h-10 px-4`}
          aria-label={customCopy.openLabel}
          aria-haspopup="dialog"
        >
          <Plus className="size-4" aria-hidden /> {customCopy.open}
        </button>
      </div>

      {!hasAny ? (
        <p className="rounded-3xl border border-dashed border-line-strong px-5 py-4 text-sm text-muted">
          Todavía no has añadido perfumes. Si prefieres empezar sin colección, elige un clima, un momento o un estilo en
          «Afinar la búsqueda».
        </p>
      ) : owned.length === 0 ? null : (
        <ul className="flex flex-wrap gap-2" aria-label={`Perfumes del catálogo en tu colección (${owned.length})`}>
          {owned.map((p) => (
            <li
              key={p.id}
              className="animate-rise flex items-center gap-1 rounded-full border border-line bg-canvas py-1 pr-1 pl-4 text-sm"
            >
              <span>
                {perfumeLabel(p)} <span className="text-muted">· {p.brand}</span>
                {p.origin === 'supplement' && <span className="text-xs text-muted"> · {origins.supplement.toLowerCase()}</span>}
              </span>
              <button
                type="button"
                onClick={() => onToggle(p.id)}
                className={iconButton}
                aria-label={`Quitar ${perfumeLabel(p)} de ${p.brand} de tu colección`}
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {custom.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 id="custom-list-title" className="eyebrow text-muted">
            {customCopy.listTitle}
          </h3>
          <ul aria-labelledby="custom-list-title" className="flex flex-col gap-2">
            {custom.map((c) => {
              const unknown = c.notes.filter((n) => !isKnownNote(n)).length
              const showId = `show-${c.id}`
              const shown = shownId === c.id
              return (
                <li key={c.id} className="animate-rise flex flex-col gap-3 rounded-3xl border border-line bg-canvas p-4">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-semibold">{c.name}</span>
                      <span className="text-sm text-muted">· {c.brand}</span>
                      <span
                        className="rounded-full border border-line-strong px-2 py-0.5 text-xs text-muted"
                        title={origins.customDetail}
                      >
                        {origins.custom}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {c.accords.map(accordLabel).join(', ')}
                      {c.notes.length > 0 && ` · ${c.notes.length === 1 ? '1 nota' : `${c.notes.length} notas`}`}
                      {unknown > 0 && ` (${customCopy.unknownNotes(unknown)})`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      id={showId}
                      type="button"
                      onClick={() => onShow(c.id, showId)}
                      aria-pressed={shown}
                      aria-label={`${showcase.viewInBottle}: ${c.name}, de ${c.brand}`}
                      className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line-strong px-4 text-xs font-semibold transition-colors hover:border-ink aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent"
                    >
                      <Eye className="size-4" aria-hidden />
                      {shown ? showcase.viewingInBottle : showcase.viewInBottle}
                    </button>
                    <a
                      href={proposalUrl(c, site.repoUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={customCopy.proposeLabel(c.name, c.brand)}
                      className="inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-xs font-semibold underline decoration-line-strong underline-offset-4 hover:decoration-accent"
                    >
                      {customCopy.propose} <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                    <button
                      type="button"
                      onClick={() => removeCustom(c)}
                      className={`${iconButton} ml-auto size-10 hover:text-danger`}
                      aria-label={customCopy.remove(c.name)}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <CustomFragranceDialog
        open={customOpen}
        onClose={() => setCustomOpen(false)}
        onSave={saveCustom}
        isKnownNote={isKnownNote}
      />

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
        <button
          type="button"
          onClick={onExport}
          disabled={!hasAny}
          className={pillGhost}
          aria-label="Exportar respaldo de tu colección y preferencias como archivo .json"
        >
          <FileDown className="size-4" aria-hidden /> Exportar .json
        </button>
        <button
          type="button"
          onClick={() => (importOpen ? closeImport() : setImportOpen(true))}
          className={pillGhost}
          aria-expanded={importOpen}
          aria-controls={importId}
        >
          <FileUp className="size-4" aria-hidden /> Importar respaldo
        </button>
        <button
          type="button"
          onClick={wipe}
          className={`${pillQuiet} ml-auto hover:text-danger`}
          aria-label="Borrar todos mis datos guardados en este navegador"
        >
          <Trash2 className="size-4" aria-hidden /> Borrar mis datos
        </button>
      </div>

      {importOpen && (
        <div id={importId} role="group" aria-labelledby={`${importId}-title`} className="animate-rise flex flex-col gap-4 rounded-3xl bg-sunken p-5">
          <h3 id={`${importId}-title`} className="font-display text-xl">
            Importar un respaldo local
          </h3>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted">
            <li>El archivo se abre y se valida con un esquema estricto solo en este navegador; no se sube a ningún servidor.</li>
            <li>Se suman los perfumes del catálogo y las fragancias personalizadas que todavía no tengas; si el respaldo trae filtros, reemplazan los actuales.</li>
            <li>Solo se guardan los identificadores de perfume, tus fragancias personalizadas y tus preferencias. Cualquier otro dato del archivo se rechaza.</li>
          </ul>
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-accent"
            />
            <span>Entiendo lo anterior y autorizo importar este respaldo en este navegador.</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!consent} onClick={() => fileRef.current?.click()} className={pillPrimary}>
              <FileUp className="size-4" aria-hidden /> Elegir archivo .json
            </button>
            <button type="button" onClick={closeImport} className={pillQuiet}>
              Cancelar
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
        </div>
      )}

      <p role={status?.kind === 'error' ? 'alert' : 'status'} className={`text-sm empty:hidden ${status?.kind === 'error' ? 'text-danger' : 'text-ok'}`}>
        {status?.text}
      </p>
    </section>
  )
}
