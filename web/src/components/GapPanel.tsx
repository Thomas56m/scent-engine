import { CircleCheck, CircleDashed, CircleExclamationPoint, Radar } from 'lucide-react'
import { analyzeGaps, FAMILY_STYLE, type ContextProfile, type GapItem } from '../lib/context'
import type { Preferences } from '../lib/prefs'

interface Props {
  profiles: readonly ContextProfile[]
  onFill: (patch: Partial<Preferences>) => void
}

const STATUS = {
  covered: { icon: CircleCheck, text: 'Cubierto', cls: 'text-emerald-700 dark:text-emerald-400' },
  thin: { icon: CircleExclamationPoint, text: 'Escaso', cls: 'text-amber-700 dark:text-amber-500' },
  missing: { icon: CircleDashed, text: 'Vacío', cls: 'text-red-700 dark:text-red-400' },
} as const

function Group<T extends string>({ title, items, fill }: { title: string; items: GapItem<T>[]; fill: (id: T) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold tracking-wide text-stone-500 uppercase">{title}</h3>
      <ul className="flex flex-col gap-1">
        {items.map((it) => {
          const s = STATUS[it.status]
          return (
            <li key={it.id} className="flex items-center justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-1.5">
                <s.icon className={`size-4 shrink-0 ${s.cls}`} aria-hidden />
                <span className="truncate">{it.label}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className={`text-xs ${s.cls}`}>
                  {s.text} <span className="tabular-nums">({it.count})</span>
                </span>
                {it.status !== 'covered' && (
                  <button
                    type="button"
                    onClick={() => fill(it.id)}
                    className="rounded-md border border-stone-300 px-2 py-0.5 text-xs hover:border-amber-600 dark:border-stone-700"
                    aria-label={`Buscar perfumes para ${it.label}`}
                  >
                    Buscar
                  </button>
                )}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Detector de vacíos del armario olfativo. */
export function GapPanel({ profiles, onFill }: Props) {
  const report = analyzeGaps(profiles)
  const missing = [...report.seasons, ...report.times, ...report.families].filter((i) => i.status === 'missing')

  return (
    <section aria-labelledby="gaps-title" className="flex flex-col gap-4 rounded-2xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
      <div>
        <h2 id="gaps-title" className="flex items-center gap-2 text-lg font-semibold">
          <Radar className="size-5 text-amber-600" aria-hidden /> Vacíos de tu armario olfativo
        </h2>
        <p className="text-xs text-stone-500">
          {profiles.length === 0
            ? 'Añade perfumes a tu colección para ver qué climas, momentos y familias tienes cubiertos.'
            : missing.length === 0
              ? 'Tu colección cubre todos los climas, momentos y familias. Cubierto = 2 o más perfumes.'
              : `Te falta: ${missing.map((i) => i.label).join(', ')}. Cubierto = 2 o más perfumes; estimado por acordes.`}
        </p>
      </div>
      {profiles.length > 0 && (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
          <Group title="Clima" items={report.seasons} fill={(season) => onFill({ season, time: null, style: null })} />
          <Group title="Momento" items={report.times} fill={(time) => onFill({ time, season: null, style: null })} />
          <Group
            title="Familias de acordes"
            items={report.families}
            fill={(id) => onFill({ style: FAMILY_STYLE[id], season: null, time: null })}
          />
        </div>
      )}
    </section>
  )
}
