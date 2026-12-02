import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { legalDocs, legalUpdated } from '../config/siteConfig'
import { LEGAL_DOCS, type LegalDocId } from '../lib/legal'
import { LegalBody } from './LegalContent'
import { iconButton, pillPrimary } from './ui'

interface Props {
  doc: LegalDocId | null
  onClose: () => void
}

/**
 * Modal de documentos legales sobre <dialog> nativo: atrapa el foco, cierra con Escape y devuelve
 * el foco al elemento que lo abrió. Cada documento tiene su ancla (#privacidad, #terminos, …).
 */
export function LegalDialog({ doc, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const open = doc !== null

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  // Al cambiar de documento dentro del modal: volver arriba y anunciar el nuevo título.
  useEffect(() => {
    if (!doc) return
    bodyRef.current?.scrollTo({ top: 0 })
    titleRef.current?.focus({ preventScroll: true })
  }, [doc])

  const current = doc ? legalDocs[doc] : null

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="legal-title"
      className="m-auto max-h-[92dvh] w-[min(46rem,calc(100vw-1.5rem))] overflow-hidden rounded-[1.75rem] border border-line bg-surface p-0 text-ink shadow-2xl"
    >
      {current && doc && (
        <div className="flex max-h-[92dvh] flex-col">
          <header className="flex items-start justify-between gap-4 border-b border-line px-6 pt-6 pb-4 sm:px-8">
            <div>
              <p className="eyebrow text-accent">Legal y transparencia</p>
              <h2 id="legal-title" ref={titleRef} tabIndex={-1} className="font-display-tight mt-2 text-3xl outline-none sm:text-4xl">
                {current.title}
              </h2>
            </div>
            <button type="button" onClick={onClose} className={`${iconButton} size-11`} aria-label={`Cerrar ${current.title}`}>
              <X className="size-5" aria-hidden />
            </button>
          </header>

          <nav aria-label="Otros documentos legales" className="border-b border-line px-6 py-3 sm:px-8">
            <ul className="flex gap-1.5 overflow-x-auto pb-1">
              {LEGAL_DOCS.map((id) => (
                <li key={id} className="shrink-0">
                  <a
                    href={`#${id}`}
                    aria-current={id === doc ? 'page' : undefined}
                    className={`inline-flex min-h-9 items-center rounded-full px-3.5 text-xs font-semibold transition-colors ${
                      id === doc ? 'bg-ink text-canvas' : 'border border-line-strong hover:border-ink'
                    }`}
                  >
                    {legalDocs[id].short}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div ref={bodyRef} className="flex flex-col gap-3 overflow-y-auto px-6 py-6 text-[0.95rem] leading-relaxed text-ink sm:px-8">
            <LegalBody doc={doc} />
            <p className="mt-2 text-xs text-muted">Última actualización: {legalUpdated}.</p>
          </div>

          <footer className="flex justify-end border-t border-line px-6 py-4 sm:px-8">
            <button type="button" onClick={onClose} className={pillPrimary}>
              Entendido
            </button>
          </footer>
        </div>
      )}
    </dialog>
  )
}
