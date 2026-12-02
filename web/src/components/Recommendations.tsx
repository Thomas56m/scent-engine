import { useRef, useState } from 'react'
import { Info } from 'lucide-react'
import type { ContextIndex } from '../lib/context'
import type { Recommendation } from '../lib/engine'
import { count } from '../lib/format'
import { massAppealToggle, results, sections } from '../config/siteConfig'
import { pyramidOf } from '../lib/pyramid'
import type { MetricsIndex } from '../lib/metrics'
import type { PerfumeDb } from '../lib/schema'
import { Pagination } from './Pagination'
import { RecommendationCard } from './RecommendationCard'
import { scrollToElement } from './ui'

const PAGE_SIZE = results.pageSize

interface Props {
  items: readonly Recommendation[]
  contexts: ContextIndex
  db: Pick<PerfumeDb, 'vocab' | 'ratingScale'>
  metrics: MetricsIndex
  massAppeal: boolean
  pins: readonly string[]
  hasCollection: boolean
  hasContext: boolean
  /** Hay un recálculo en curso (los controles se aplican en diferido). */
  pending: boolean
  shownId: string | null
  onShow: (id: string, returnTo: string) => void
  onOpen: (id: string, returnTo: string) => void
  onTogglePin: (id: string) => boolean
}

export function Recommendations(props: Props) {
  const { items, contexts, db, metrics, hasCollection, hasContext, pending, shownId, onShow } = props
  const pinned = new Set(props.pins)
  // La página vuelve a 1 cuando cambian los resultados (colección o filtros): se ajusta en render.
  const [paging, setPaging] = useState({ items, page: 1 })
  const page = paging.items === items ? paging.page : 1
  if (paging.items !== items) setPaging({ items, page: 1 })

  const sectionRef = useRef<HTMLElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  const total = items.length
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const to = Math.min(total, page * PAGE_SIZE)
  const visible = items.slice(from - 1, to)

  const goTo = (next: number) => {
    const clamped = Math.min(pageCount, Math.max(1, next))
    if (clamped === page) return
    setPaging({ items, page: clamped })
    // Desplazamiento suave al inicio de la grilla y foco en el título para teclado y lectores.
    scrollToElement(sectionRef.current)
    headingRef.current?.focus({ preventScroll: true })
  }

  return (
    <section id="recomendados" ref={sectionRef} aria-labelledby="recs-title" aria-busy={pending} className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 border-b border-line-strong pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow text-accent">{sections.recs.eyebrow}</p>
          <h2 id="recs-title" ref={headingRef} tabIndex={-1} className="font-display-tight mt-2 text-5xl outline-none sm:text-7xl">
            {sections.recs.title}
          </h2>
        </div>
        <p className="text-sm text-muted tabular-nums" role="status" aria-live="polite">
          {total > 0
            ? `Mostrando ${from}–${to} de ${count(total)} fragancias${pageCount > 1 ? ` · página ${page} de ${pageCount}` : ''}`
            : ''}
        </p>
      </header>

      {props.massAppeal && <p className="-mt-4 text-sm text-muted">{massAppealToggle.on}</p>}

      <div className="flex flex-col gap-3 rounded-3xl bg-accent-soft px-5 py-4 text-sm lg:flex-row lg:items-start lg:gap-6">
        <p className="flex items-start gap-2">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Son sugerencias estadísticas, solo orientativas, y ninguna marca paga por aparecer. Antes de comprar, prueba
            una muestra o un decant en tu piel.{' '}
            <a href="#dermatologia" className="font-semibold underline underline-offset-4">
              Leer la advertencia dermatológica
            </a>
          </span>
        </p>
        <details className="group shrink-0 lg:max-w-sm">
          <summary className="cursor-pointer font-semibold underline-offset-4 hover:underline">¿Cómo se calculan los puntajes?</summary>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-muted">
            <li>
              <strong className="text-ink">Similitud:</strong> cuánto se parecen las notas y acordes del perfume al promedio de tu
              colección (similitud de coseno).
            </li>
            <li>
              <strong className="text-ink">Novedad:</strong> qué tan distinto es del perfume más parecido que ya tienes (1 menos
              esa similitud).
            </li>
            <li>
              <strong className="text-ink">Encaje:</strong> cuánto encaja, según nuestra estimación, con el clima, el momento o el
              estilo que elegiste.
            </li>
            <li>
              <strong className="text-ink">Afinidad de acordes:</strong> la misma comparación, pero solo con los acordes.
            </li>
            <li>
              <strong className="text-ink">Índice de aceptación:</strong> estimación de qué tan fácil es que guste a mucha gente.
              Con «Compra segura» activada pesa un 15 % del orden; desactivada, nada.
            </li>
            <li>
              <strong className="text-ink">Orden:</strong> 65 % afinidad, 20 % confianza en la valoración (ajustada por número de
              votos) y 15 % aceptación con «Compra segura»; 75 % y 25 % sin ella. El control de joyas ocultas le quita peso a la
              confianza, y al final se evita repetir perfumes casi iguales.
            </li>
            <li>
              <strong className="text-ink">Calificación:</strong> la media que publica la comunidad Parfumo, en su escala original (0 a{' '}
              {db.ratingScale}). Scent Engine no la verifica ni la cambia.
            </li>
          </ul>
        </details>
      </div>

      {!hasCollection && !hasContext ? (
        <p className="rounded-3xl border border-dashed border-line-strong px-6 py-10 text-center text-muted">
          Añade perfumes a <a href="#coleccion" className="font-semibold text-ink underline underline-offset-4">tu colección</a> o
          elige un clima, momento o estilo para ver recomendaciones.
        </p>
      ) : total === 0 ? (
        <p className="rounded-3xl border border-dashed border-line-strong px-6 py-10 text-center text-muted">
          Ningún perfume cumple todos los filtros. Prueba a bajar el nivel de novedad o a quitar notas de la lista negra.
        </p>
      ) : (
        <>
          <ol start={from} className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-label={`Fragancias ${from} a ${to}`}>
            {visible.map((r, n) => (
              <li key={r.perfume.id} className="min-w-0">
                <RecommendationCard
                  rec={r}
                  rank={from + n}
                  ctx={contexts.get(r.perfume.id)}
                  pyramid={pyramidOf(r.perfume, db)}
                  metrics={metrics.get(r.perfume.id)}
                  ratingScale={db.ratingScale}
                  hasCollection={hasCollection}
                  shown={shownId === r.perfume.id}
                  pinned={pinned.has(r.perfume.id)}
                  onShow={onShow}
                  onOpen={props.onOpen}
                  onTogglePin={props.onTogglePin}
                />
              </li>
            ))}
          </ol>
          <Pagination page={page} pageCount={pageCount} onChange={goTo} label="Paginación de recomendaciones" />
        </>
      )}
    </section>
  )
}
