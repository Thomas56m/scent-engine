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
