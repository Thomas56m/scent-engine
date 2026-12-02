import { useId } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { pillGhost } from './ui'

interface Props {
  page: number
  pageCount: number
  onChange: (page: number) => void
  label: string
}

/** Páginas visibles: primera, última y vecinas de la actual, con elipsis entre huecos. */
function pageWindow(page: number, pageCount: number): (number | 'gap')[] {
  const pages = new Set([1, pageCount, page - 1, page, page + 1])
  const sorted = [...pages].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b)
  const out: (number | 'gap')[] = []
  for (const [n, p] of sorted.entries()) {
    const prev = sorted[n - 1]
    if (prev !== undefined && p - prev > 1) out.push(p - prev === 2 ? p - 1 : 'gap')
    out.push(p)
  }
  return out
}

/** Paginación accesible: botones Anterior/Siguiente, números de página y selector directo. */
export function Pagination({ page, pageCount, onChange, label }: Props) {
  const selectId = useId()
  if (pageCount <= 1) return null
  const items = pageWindow(page, pageCount)

  return (
    <nav aria-label={label} className="flex flex-col items-center gap-4 sm:flex-row sm:justify-between">
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        className={pillGhost}
        aria-label={page <= 1 ? 'Anterior: ya estás en la primera página' : `Anterior: ir a la página ${page - 1}`}
      >
        <ArrowLeft className="size-4" aria-hidden /> Anterior
      </button>

      <ul className="flex flex-wrap items-center justify-center gap-1.5">
        {items.map((it, n) =>
          it === 'gap' ? (
            <li key={`gap-${n}`} aria-hidden className="px-1 text-muted">
              …
            </li>
          ) : (
            <li key={it}>
              <button
                type="button"
                onClick={() => onChange(it)}
                aria-current={it === page ? 'page' : undefined}
                aria-label={it === page ? `Página ${it}, página actual` : `Ir a la página ${it}`}
                className={`inline-flex size-11 items-center justify-center rounded-full font-display text-lg tabular-nums transition-colors duration-150 ${
                  it === page ? 'bg-ink text-canvas' : 'border border-transparent hover:border-line-strong'
                }`}
              >
                {it}
              </button>
            </li>
          ),
        )}
      </ul>

      <div className="flex items-center gap-2">
        <label htmlFor={selectId} className="text-sm text-muted">
          Ir a
        </label>
        <select
          id={selectId}
          value={page}
          onChange={(e) => onChange(Number(e.target.value))}
          className="min-h-11 cursor-pointer rounded-full border border-line-strong bg-surface px-4 text-sm"
        >
          {Array.from({ length: pageCount }, (_, n) => (
            <option key={n + 1} value={n + 1}>
              Página {n + 1} de {pageCount}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => onChange(page + 1)}
          disabled={page >= pageCount}
          className={pillGhost}
          aria-label={page >= pageCount ? 'Siguiente: ya estás en la última página' : `Siguiente: ir a la página ${page + 1}`}
        >
          Siguiente <ArrowRight className="size-4" aria-hidden />
        </button>
      </div>
    </nav>
  )
}
