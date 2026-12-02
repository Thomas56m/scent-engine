import { useId, type ComponentType } from 'react'

interface Choice<T extends string> {
  value: T
  label: string
  icon?: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
}

interface Props<T extends string> {
  legend: string
  value: T | null
  choices: readonly Choice<T>[]
  onChange: (value: T | null) => void
  anyLabel?: string
}

/** Grupo de botones de opción (radios nativos, accesibles por teclado) con opción "Cualquiera". */
export function ChoiceGroup<T extends string>({ legend, value, choices, onChange, anyLabel = 'Cualquiera' }: Props<T>) {
  const name = useId()
  const all: readonly { value: T | null; label: string; icon?: Choice<T>['icon'] }[] = [
    { value: null, label: anyLabel },
    ...choices,
  ]
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {all.map((c) => {
          const Icon = c.icon
          return (
            <label
              key={c.value ?? '__any'}
              className="flex cursor-pointer items-center gap-1.5 rounded-full border border-stone-300 px-3 py-1.5 text-sm select-none hover:border-amber-600 has-checked:border-amber-600 has-checked:bg-amber-600 has-checked:text-white has-focus-visible:ring-2 has-focus-visible:ring-amber-600/40 dark:border-stone-700"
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
