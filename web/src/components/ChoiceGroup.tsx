import { useId, type ComponentType } from 'react'

interface Choice<T extends string> {
  value: T
  label: string
  icon?: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
}

interface Props<T extends string> {
  legend: string
  /** Aclaración visible junto a la leyenda (por ejemplo, "estimado"). */
  note?: string
  value: T | null
  choices: readonly Choice<T>[]
  onChange: (value: T | null) => void
  anyLabel?: string
}

/** Grupo de botones de opción (radios nativos, accesibles por teclado) con opción "Cualquiera". */
export function ChoiceGroup<T extends string>({ legend, note, value, choices, onChange, anyLabel = 'Cualquiera' }: Props<T>) {
  const name = useId()
  const all: readonly { value: T | null; label: string; icon?: Choice<T>['icon'] }[] = [
    { value: null, label: anyLabel },
    ...choices,
  ]
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-3 flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">
        {legend}
        {note && <span className="text-sm font-normal text-muted">{note}</span>}
      </legend>
      <div className="flex flex-wrap gap-2">
        {all.map((c) => {
          const Icon = c.icon
          return (
            <label
              key={c.value ?? '__any'}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-line-strong px-4 text-sm transition-colors duration-150 select-none hover:border-ink has-checked:border-ink has-checked:bg-ink has-checked:text-canvas has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name={name}
                className="sr-only"
                checked={value === c.value}
                onChange={() => onChange(c.value)}
              />
              {Icon && <Icon className="size-4" aria-hidden />}
              {c.label}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
