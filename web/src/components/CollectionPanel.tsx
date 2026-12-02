import { useCallback, useId, useMemo, useRef, useState } from 'react'
import { sections } from '../config/siteConfig'
import { FileDown, FileUp, ShieldCheck, Trash2, X } from 'lucide-react'
import { readBackup, type Backup } from '../lib/backup'
import { count, perfumeLabel } from '../lib/format'
import type { Perfume } from '../lib/schema'
import { buildPerfumeIndex, search } from '../lib/search'
import { Combobox, type ComboboxOption } from './Combobox'
import { iconButton, panel, pillGhost, pillPrimary, pillQuiet } from './ui'

interface Props {
  perfumes: readonly Perfume[]
  owned: readonly Perfume[]
  ownedIds: ReadonlySet<string>
  limit: number
  onToggle: (id: string) => void
  onExport: () => void
  onImport: (backup: Backup) => string
  onWipe: () => void
}

type Status = { kind: 'ok' | 'error'; text: string } | null

export function CollectionPanel({ perfumes, owned, ownedIds, limit, onToggle, onExport, onImport, onWipe }: Props) {
  const index = useMemo(() => buildPerfumeIndex(perfumes), [perfumes])
  const fileRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<Status>(null)
  const [importOpen, setImportOpen] = useState(false)
  // El consentimiento vale solo para esta importación: no se guarda en ningún lado.
  const [consent, setConsent] = useState(false)
  const importId = useId()

  const getOptions = useCallback(
    (q: string): ComboboxOption[] =>
      search(index, q).map((p) => ({
        key: p.id,
        primary: perfumeLabel(p),
        secondary: p.brand,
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
    if (window.confirm('¿Borrar tu colección, filtros y preferencias guardados en este navegador? No se puede deshacer.')) {
      onWipe()
      closeImport()
      setStatus({ kind: 'ok', text: 'Se borraron todos los datos guardados por la app en este navegador.' })
    }
  }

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
            <span className="font-semibold text-ink tabular-nums">{owned.length}</span> de {limit}, guardados solo en este
            navegador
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

      {owned.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-line-strong px-5 py-4 text-sm text-muted">
          Todavía no has añadido perfumes. Si prefieres empezar sin colección, elige un clima, un momento o un estilo en
          «Afinar la búsqueda».
        </p>
      ) : (
        <ul className="flex flex-wrap gap-2" aria-label={`Perfumes en tu colección (${owned.length})`}>
          {owned.map((p) => (
            <li
              key={p.id}
              className="animate-rise flex items-center gap-1 rounded-full border border-line bg-canvas py-1 pr-1 pl-4 text-sm"
            >
              <span>
                {perfumeLabel(p)} <span className="text-muted">· {p.brand}</span>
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

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
        <button
          type="button"
          onClick={onExport}
          disabled={owned.length === 0}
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
            <li>Se suman a tu colección los perfumes que existan en el catálogo; si el respaldo trae filtros, reemplazan los actuales.</li>
            <li>Solo se guardan los identificadores de perfume y tus preferencias. Cualquier otro dato del archivo se rechaza.</li>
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
