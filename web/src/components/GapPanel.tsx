import { CircleCheck, CircleDashed, CircleExclamationPoint, Search } from 'lucide-react'
import { sections } from '../config/siteConfig'
import { analyzeGaps, FAMILY_STYLE, type ContextProfile, type GapItem } from '../lib/context'
import type { Preferences } from '../lib/prefs'

interface Props {
  profiles: readonly ContextProfile[]
  onFill: (patch: Partial<Preferences>) => void
}

/** Estado con icono y texto: nunca depende solo del color. */
const STATUS = {
  covered: { icon: CircleCheck, text: 'Cubierto' },
  thin: { icon: CircleExclamationPoint, text: 'Escaso' },
  missing: { icon: CircleDashed, text: 'Vacío' },
} as const

function Group<T extends string>({ title, items, fill }: { title: string; items: GapItem<T>[]; fill: (id: T) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="eyebrow text-invert-muted">{title}</h3>
      <ul className="flex flex-col divide-y divide-invert-muted/25">
        {items.map((it) => {
          const s = STATUS[it.status]
          return (
            <li key={it.id} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 py-1.5 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <s.icon className={`size-4 shrink-0 ${it.status === 'covered' ? 'text-invert-muted' : 'text-invert-accent'}`} aria-hidden />
                <span>{it.label}</span>
              </span>
              <span className="ml-auto flex shrink-0 items-center gap-2">
                <span className={it.status === 'covered' ? 'text-invert-muted' : 'font-semibold text-invert-accent'}>
                  {s.text} <span className="tabular-nums">({it.count})</span>
                </span>
                {it.status !== 'covered' && (
                  <button
                    type="button"
                    onClick={() => fill(it.id)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-full border border-invert-muted px-3 text-xs font-semibold transition-colors duration-150 hover:border-invert-ink hover:bg-invert-ink hover:text-invert"
                    aria-label={`Buscar perfumes para cubrir ${it.label}`}
                  >
                    <Search className="size-3.5" aria-hidden /> Buscar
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

/** Detector de vacíos del armario olfativo (estimado por acordes). */
export function GapPanel({ profiles, onFill }: Props) {
  const report = analyzeGaps(profiles)
  const missing = [...report.seasons, ...report.times, ...report.families].filter((i) => i.status === 'missing')

  return (
    <section
      aria-labelledby="gaps-title"
      className="on-invert flex flex-col gap-6 rounded-[1.75rem] bg-invert p-6 text-invert-ink sm:p-8"
    >
      <header>
        <p className="eyebrow text-invert-accent">{sections.gaps.eyebrow}</p>
        <h2 id="gaps-title" className="font-display-tight mt-2 text-4xl sm:text-5xl">
          {sections.gaps.title}
        </h2>
        <p className="mt-3 text-sm text-invert-muted">
          {profiles.length === 0
            ? 'Añade perfumes a tu colección para ver qué climas, momentos y familias tienes cubiertos.'
            : missing.length === 0
              ? 'Tu colección cubre todos los climas, momentos y familias.'
              : `Te falta: ${missing.map((i) => i.label).join(', ')}.`}{' '}
          «Cubierto» quiere decir 2 perfumes o más. Clima, momento y familia los estimamos a partir de los acordes; no son
          datos del fabricante.
        </p>
      </header>
      {profiles.length > 0 && (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <div className="flex flex-col gap-6">
            <Group title="Clima (estimado)" items={report.seasons} fill={(season) => onFill({ season, time: null, style: null })} />
            <Group title="Momento (estimado)" items={report.times} fill={(time) => onFill({ time, season: null, style: null })} />
          </div>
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
