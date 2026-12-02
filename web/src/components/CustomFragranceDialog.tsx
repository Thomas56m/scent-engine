import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Info, X } from 'lucide-react'
import { customFragrance as copy } from '../config/siteConfig'
import { ACCORD_KEYS, accordLabel, type AccordKey } from '../lib/context'
import { MAX_CUSTOM_ACCORDS, parseNotes, validateDraft, type CustomFragrance, type DraftField } from '../lib/custom'
import { iconButton, pillPrimary, pillQuiet } from './ui'

interface Props {
  open: boolean
  onClose: () => void
  /** Guarda la fragancia. Devuelve un mensaje de error (duplicado, límite) o null si se guardó. */
  onSave: (fragrance: CustomFragrance) => string | null
  /** Si una nota existe en el vocabulario del catálogo. */
  isKnownNote: (note: string) => boolean
}

type Errors = Partial<Record<DraftField, string>>

const input =
  'w-full rounded-2xl border border-line-strong bg-canvas px-4 py-3 text-base text-ink placeholder:text-muted transition-colors focus:border-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-accent aria-[invalid=true]:border-danger'

const FIELD_ORDER: DraftField[] = ['name', 'brand', 'accords', 'notes']

function FieldError({ id, message }: { id: string; message: string | undefined }) {
  return message ? (
    <p id={id} className="text-sm text-danger">
      {message}
    </p>
  ) : null
}

/**
 * «Añadir fragancia» sobre <dialog> nativo: atrapa el foco, cierra con Escape y devuelve el foco al
 * botón que lo abrió. Los datos se validan con el mismo esquema zod que se usa al guardar y al
 * importar un respaldo. El formulario no se envía a ningún lado (y la CSP lo impediría: form-action
 * 'none'); solo llama a onSave.
 */
export function CustomFragranceDialog({ open, onClose, onSave, isKnownNote }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const brandRef = useRef<HTMLInputElement>(null)
  const accordsRef = useRef<HTMLFieldSetElement>(null)
  const notesRef = useRef<HTMLTextAreaElement>(null)
  const id = useId()
  const [name, setName] = useState('')
  const [brand, setBrand] = useState('')
  const [accords, setAccords] = useState<AccordKey[]>([])
  const [notesText, setNotesText] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      nameRef.current?.focus()
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  const reset = () => {
    setName('')
    setBrand('')
    setAccords([])
    setNotesText('')
    setErrors({})
    setFormError(null)
  }

  const close = () => {
    reset()
    onClose()
  }

  const toggleAccord = (key: AccordKey) => {
    setAccords((list) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]))
    if (errors.accords) setErrors((e) => ({ ...e, accords: undefined }))
  }

  const focusField = (field: DraftField) => {
    if (field === 'name') nameRef.current?.focus()
    else if (field === 'brand') brandRef.current?.focus()
    else if (field === 'notes') notesRef.current?.focus()
    else accordsRef.current?.querySelector('input')?.focus()
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const result = validateDraft({ name, brand, accords, notesText })
    if (!result.ok) {
      setErrors(result.errors)
      setFormError(copy.errorSummary)
      const first = FIELD_ORDER.find((f) => result.errors[f])
      if (first) focusField(first)
      return
    }
    const problem = onSave(result.value)
    if (problem) {
      setErrors({})
      setFormError(problem)
      return
    }
    close()
  }

  const notes = parseNotes(notesText)
  const unknown = notes.filter((n) => !isKnownNote(n)).length
  const errorId = (field: DraftField) => `${id}-${field}-error`
  const hintId = (field: DraftField) => `${id}-${field}-hint`
  const describedBy = (field: DraftField, hint = false) =>
    [hint ? hintId(field) : '', errors[field] ? errorId(field) : ''].filter(Boolean).join(' ') || undefined

  return (
    <dialog
      ref={ref}
      onClose={close}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-intro`}
      className="m-auto max-h-[92dvh] w-[min(42rem,calc(100vw-1.5rem))] overflow-hidden rounded-[1.75rem] border border-line bg-surface p-0 text-ink shadow-2xl"
    >
      {open && (
        <form noValidate onSubmit={submit} className="flex max-h-[92dvh] flex-col">
          <header className="flex items-start justify-between gap-4 border-b border-line px-6 pt-6 pb-4 sm:px-8">
            <div>
              <p className="eyebrow text-accent">Mi colección</p>
              <h2 id={`${id}-title`} className="font-display-tight mt-2 text-3xl sm:text-4xl">
                {copy.title}
              </h2>
            </div>
            <button type="button" onClick={close} className={`${iconButton} size-11`} aria-label={copy.close}>
              <X className="size-5" aria-hidden />
            </button>
          </header>

          <div className="flex flex-col gap-6 overflow-y-auto px-6 py-6 sm:px-8">
            <p id={`${id}-intro`} className="text-sm text-muted">
              {copy.intro}
            </p>

            {formError && (
              <p role="alert" className="rounded-2xl border border-danger px-4 py-3 text-sm text-danger">
                {formError}
              </p>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <label htmlFor={`${id}-name`} className="text-sm font-semibold">
                  {copy.name} <span className="font-normal text-muted">(obligatorio)</span>
                </label>
                <input
                  ref={nameRef}
                  id={`${id}-name`}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={120}
                  autoComplete="off"
                  required
                  aria-invalid={errors.name ? true : undefined}
                  aria-describedby={describedBy('name')}
                  className={input}
                />
                <FieldError id={errorId('name')} message={errors.name} />
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor={`${id}-brand`} className="text-sm font-semibold">
                  {copy.brand} <span className="font-normal text-muted">(obligatorio)</span>
                </label>
                <input
                  ref={brandRef}
                  id={`${id}-brand`}
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  maxLength={120}
                  autoComplete="off"
                  required
                  aria-invalid={errors.brand ? true : undefined}
                  aria-describedby={describedBy('brand')}
                  className={input}
                />
                <FieldError id={errorId('brand')} message={errors.brand} />
              </div>
            </div>

            <fieldset
              ref={accordsRef}
              aria-describedby={describedBy('accords', true)}
              className="flex flex-col gap-3"
            >
              <legend className="text-sm font-semibold">
                {copy.accords} <span className="font-normal text-muted">(mínimo 1, máximo {MAX_CUSTOM_ACCORDS})</span>
              </legend>
              <p id={hintId('accords')} className="text-sm text-muted">
                {copy.accordsHint}
              </p>
              <ul className="flex flex-wrap gap-2">
                {ACCORD_KEYS.map((key) => {
                  const position = accords.indexOf(key)
                  const checked = position !== -1
                  const disabled = !checked && accords.length >= MAX_CUSTOM_ACCORDS
                  return (
                    <li key={key}>
                      <label
                        className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${
                          checked ? 'border-accent bg-accent-soft font-semibold' : 'border-line-strong hover:border-ink'
                        } ${disabled ? 'cursor-not-allowed opacity-45' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={disabled}
                          onChange={() => toggleAccord(key)}
                          className="size-4 accent-accent"
                        />
                        {accordLabel(key)}
                        {checked && (
                          <span className="text-xs text-accent tabular-nums">
                            <span className="sr-only">, posición </span>
                            {position + 1}
                          </span>
                        )}
                      </label>
                    </li>
                  )
                })}
              </ul>
              <FieldError id={errorId('accords')} message={errors.accords} />
            </fieldset>

            <div className="flex flex-col gap-2">
              <label htmlFor={`${id}-notes`} className="text-sm font-semibold">
                {copy.notes}
              </label>
              <p id={hintId('notes')} className="text-sm text-muted">
                {copy.notesHint}
              </p>
              <textarea
                ref={notesRef}
                id={`${id}-notes`}
                value={notesText}
                onChange={(e) => setNotesText(e.target.value)}
                rows={2}
                maxLength={1000}
                aria-invalid={errors.notes ? true : undefined}
                aria-describedby={describedBy('notes', true)}
                className={`${input} resize-y`}
              />
              {notes.length > 0 && (
                <p className="text-xs text-muted">
                  {notes.length === 1 ? '1 nota' : `${notes.length} notas`}
                  {unknown > 0 ? ` · ${copy.unknownNotes(unknown)}` : ' · todas están en el catálogo'}
                </p>
              )}
              <FieldError id={errorId('notes')} message={errors.notes} />
            </div>

            <p className="flex items-start gap-2 rounded-2xl bg-sunken px-4 py-3 text-sm text-muted">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{copy.proposalNote}</span>
            </p>
          </div>

          <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4 sm:px-8">
            <button type="button" onClick={close} className={pillQuiet}>
              {copy.cancel}
            </button>
            <button type="submit" className={pillPrimary}>
              {copy.save}
            </button>
          </footer>
        </form>
      )}
    </dialog>
  )
}
