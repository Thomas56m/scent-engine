/** Clases compartidas del sistema visual (botones píldora, chips y campos). */

const pillBase =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-[background-color,color,border-color,transform] duration-200 ease-out-soft active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100'

/** Acción principal: terracota sólido. */
export const pillPrimary = `${pillBase} bg-accent text-on-accent hover:bg-ink hover:text-canvas`

/** Acción secundaria: contorno. */
export const pillGhost = `${pillBase} border border-line-strong text-ink hover:border-ink hover:bg-ink hover:text-canvas disabled:hover:border-line-strong disabled:hover:bg-transparent disabled:hover:text-ink`

/** Acción sobre bloque obsidiana. */
export const pillInvert = `${pillBase} border border-invert-muted text-invert-ink hover:border-invert-ink hover:bg-invert-ink hover:text-invert`

/** Acción discreta (texto con subrayado al pasar). */
export const pillQuiet = `${pillBase} px-3 text-muted hover:text-ink underline-offset-4 hover:underline`

/** Botón circular de solo icono (siempre con aria-label). */
export const iconButton =
  'inline-flex size-8 shrink-0 items-center justify-center rounded-full transition-colors duration-150 hover:bg-ink hover:text-canvas'

export const chip = 'inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-0.5 text-xs'

export const panel = 'rounded-[1.75rem] border border-line bg-surface'

export const field =
  'w-full rounded-full border border-line-strong bg-surface py-3 pr-4 pl-11 text-base text-ink placeholder:text-muted transition-colors focus:border-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-accent'

/** Desplaza la vista respetando prefers-reduced-motion. */
export function scrollToElement(el: Element | null): void {
  if (!el) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
}
