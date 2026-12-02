import { useId } from 'react'

/**
 * Gráficos propios generados en código (sin imágenes externas ni de marcas).
 * Los decorativos llevan aria-hidden; los informativos, role="img" con título y descripción.
 */

/** Monograma de la marca: una gota con tres capas (salida, corazón, fondo). Decorativo. */
export function BrandGlyph({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden focusable="false">
      <path d="M12 2.5c3.9 5 6.5 8.6 6.5 12a6.5 6.5 0 0 1-13 0c0-3.4 2.6-7 6.5-12Z" className="fill-none stroke-current" strokeWidth="1.5" />
      <path d="M7.1 13.5h9.8M6.2 17h11.6" className="stroke-current" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

/** Composición del hero: pirámide olfativa en tres capas con ondas de estela. */
export function PyramidArt({ className = '' }: { className?: string }) {
  const id = useId()
  // Triángulo con vértice en (200, 24) y base de 64 a 336 en y = 336.
  const apex = { x: 200, y: 24 }
  const baseY = 336
  const halfBase = 136
  const at = (y: number) => (halfBase * (y - apex.y)) / (baseY - apex.y)
  const cut1 = 128
  const cut2 = 232
  const gap = 7
  const band = (y0: number, y1: number) => {
    const a = at(y0)
    const b = at(y1)
    return `M${apex.x - a},${y0} L${apex.x + a},${y0} L${apex.x + b},${y1} L${apex.x - b},${y1} Z`
  }
  const top = `M${apex.x},${apex.y} L${apex.x + at(cut1 - gap)},${cut1 - gap} L${apex.x - at(cut1 - gap)},${cut1 - gap} Z`

  // Puntos deterministas (sin aleatoriedad): "moléculas" que se dispersan desde el vértice.
  const dots = Array.from({ length: 18 }, (_, n) => {
    const angle = -Math.PI / 2 + (n - 8.5) * 0.17
    const r = 40 + ((n * 37) % 90)
    return { cx: apex.x + Math.cos(angle) * r * 1.4, cy: apex.y + 150 + Math.sin(angle) * r * 1.2, r: n % 3 === 0 ? 2.6 : 1.6 }
  }).filter((d) => d.cy > 4 && d.cy < 110)

  const labels = [
    { y: 92, text: 'Salida', x0: apex.x + at(92) + 10 },
    { y: 186, text: 'Corazón', x0: apex.x + at(186) + 10 },
    { y: 292, text: 'Fondo', x0: apex.x + at(292) + 10 },
  ]

  return (
    <svg viewBox="0 0 440 360" className={className} role="img" aria-labelledby={`${id}-t ${id}-d`}>
      <title id={`${id}-t`}>Pirámide olfativa</title>
      <desc id={`${id}-d`}>
        Ilustración de un perfume en tres capas: notas de salida arriba, de corazón en el centro y de fondo en la base.
      </desc>
      <g className="fill-none stroke-line-strong" strokeWidth="1" strokeDasharray="2 6">
        <circle cx={apex.x} cy={190} r={170} />
        <circle cx={apex.x} cy={190} r={140} />
      </g>
      {dots.map((d, n) => (
        <circle key={n} cx={d.cx} cy={d.cy} r={d.r} className="fill-accent" opacity={0.75} />
      ))}
      <path d={top} className="fill-accent-soft stroke-accent" strokeWidth="1.25" />
      <path d={band(cut1, cut2 - gap)} className="fill-accent" />
      <path d={band(cut2, baseY)} className="fill-ink" />
      <g className="fill-ink font-display" fontSize="15" fontStyle="italic">
        {labels.map((l) => (
          <g key={l.text}>
            <line x1={l.x0} x2={364} y1={l.y} y2={l.y} className="stroke-line-strong" strokeWidth="1" />
            <text x={436} y={l.y + 5} textAnchor="end">
              {l.text}
            </text>
          </g>
        ))}
      </g>
    </svg>
  )
}

/** Mini pirámide de tres franjas para la ficha de cada perfume. Decorativa. */
export function TierGlyph({ tier, className = '' }: { tier: 'top' | 'heart' | 'base'; className?: string }) {
  const rows = { top: 0, heart: 1, base: 2 } as const
  const active = rows[tier]
  return (
    <svg viewBox="0 0 18 16" className={className} aria-hidden focusable="false">
      {[0, 1, 2].map((r) => {
        const y = 1 + r * 5
        const inset = 6 - r * 3
        return (
          <rect
            key={r}
            x={inset}
            y={y}
            width={18 - inset * 2}
            height={4}
            rx={1}
            className={r === active ? 'fill-accent' : 'fill-line'}
          />
        )
      })}
    </svg>
  )
}
