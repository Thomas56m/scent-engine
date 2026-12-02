import { useCallback, useMemo, useRef, useState } from 'react'
import { FileDown, FileUp, Trash2, X } from 'lucide-react'
import { readBackup, type Backup } from '../lib/backup'
import { count, perfumeLabel } from '../lib/format'
import type { Perfume } from '../lib/schema'
import { buildPerfumeIndex, search } from '../lib/search'
import { Combobox, type ComboboxOption } from './Combobox'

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

  const onFile = async (file: File | undefined) => {
    if (!file) return
    const result = await readBackup(file)
    setStatus(result.ok ? { kind: 'ok', text: onImport(result.backup) } : { kind: 'error', text: result.error })
    if (fileRef.current) fileRef.current.value = ''
  }

  const wipe = () => {
    if (window.confirm('¿Borrar tu colección, filtros y preferencias guardados en este navegador? No se puede deshacer.')) {
      onWipe()
      setStatus({ kind: 'ok', text: 'Se borraron todos los datos guardados por la app en este navegador.' })
    }
  }

  return (
    <section aria-labelledby="collection-title" className="flex flex-col gap-4 rounded-2xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="collection-title" className="text-lg font-semibold">
          Mi colección <span className="text-stone-500 tabular-nums">({owned.length})</span>
        </h2>
        <p className="text-xs text-stone-500">Se guarda solo en este navegador.</p>
      </div>

      <Combobox
        label="Añade o quita perfumes que ya tienes"
        placeholder={`Busca entre ${count(perfumes.length)} perfumes por nombre o marca`}
        getOptions={getOptions}
        onSelect={onToggle}
        activeLabel="Quitar"
        inactiveLabel={owned.length >= limit ? 'Límite' : 'Añadir'}
      />

      {owned.length === 0 ? (
        <p className="text-sm text-stone-500">
          Aún no has añadido perfumes. También puedes elegir un contexto abajo y recibir sugerencias sin colección.
        </p>
      ) : (
        <ul className="flex flex-wrap gap-2" aria-label="Perfumes en tu colección">
          {owned.map((p) => (
            <li key={p.id} className="flex items-center gap-1 rounded-full bg-stone-100 py-1 pr-1 pl-3 text-sm dark:bg-stone-800">
              <span>
                {perfumeLabel(p)} <span className="text-stone-500">· {p.brand}</span>
              </span>
              <button
                type="button"
                onClick={() => onToggle(p.id)}
                className="rounded-full p-1 hover:bg-stone-300 dark:hover:bg-stone-700"
                aria-label={`Quitar ${p.name} de tu colección`}
              >
                <X className="size-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2 border-t border-stone-200 pt-4 text-sm dark:border-stone-800">
        <button
          type="button"
          onClick={onExport}
          disabled={owned.length === 0}
          className="flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 hover:border-amber-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-stone-700"
        >
          <FileDown className="size-4" aria-hidden /> Exportar respaldo .json
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 hover:border-amber-600 dark:border-stone-700"
        >
          <FileUp className="size-4" aria-hidden /> Importar respaldo
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
        <button
          type="button"
          onClick={wipe}
          className="ml-auto flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-stone-500 hover:text-red-600"
        >
          <Trash2 className="size-4" aria-hidden /> Borrar mis datos
        </button>
      </div>
      {status && (
        <p
          role={status.kind === 'error' ? 'alert' : 'status'}
          className={`text-sm ${status.kind === 'error' ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}
        >
          {status.text}
        </p>
      )}
    </section>
  )
}
