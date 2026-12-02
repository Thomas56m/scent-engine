import { useId } from 'react'
import { ShieldCheck } from 'lucide-react'
import { massAppealToggle } from '../config/siteConfig'

interface Props {
  checked: boolean
  onChange: (next: boolean) => void
}

/** Interruptor píldora «Compra segura» (role="switch"): el estado se dice con texto, no solo con color. */
export function MassAppealSwitch({ checked, onChange }: Props) {
  const descId = useId()
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={descId}
        onClick={() => onChange(!checked)}
        className="group inline-flex min-h-12 w-fit items-center gap-3 rounded-full border border-line-strong bg-surface py-1.5 pr-5 pl-1.5 text-sm font-semibold transition-colors duration-200 hover:border-ink aria-checked:border-accent"
      >
        <span
          aria-hidden
          className="relative inline-flex h-8 w-14 shrink-0 items-center rounded-full bg-sunken transition-colors duration-200 group-aria-checked:bg-accent"
        >
          <span className="absolute left-1 grid size-6 place-items-center rounded-full bg-ink text-canvas transition-transform duration-200 ease-out-soft group-aria-checked:translate-x-6 group-aria-checked:bg-on-accent group-aria-checked:text-accent">
            <ShieldCheck className="size-3.5" />
          </span>
        </span>
        {massAppealToggle.label}
        <span className="text-muted group-aria-checked:text-accent">{checked ? 'Sí' : 'No'}</span>
      </button>
      <p id={descId} className="text-sm text-muted">
        {checked ? massAppealToggle.on : massAppealToggle.off}
      </p>
    </div>
  )
}
