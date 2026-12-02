import { useId } from 'react'
import { toneFromAccords } from '../config/olfactoryPalette'
import type { AccordWeight } from '../lib/context'
import type { Segment } from '../lib/schema'

interface Props {
  segment: Segment | null
  accords: readonly AccordWeight[]
  /** Texto accesible; vacío si la silueta es decorativa (el nombre ya está al lado). */
  label: string
  className?: string
}

/**
 * Silueta de frasco generada en código según el segmento, teñida por los acordes dominantes. Formas
 * genéricas (no reproduce frascos reales ni marcas): diseñador = bloque tallado con tapa alta, nicho =
 * boticario con tapa ancha, árabe = cuerpo facetado con tapa de cúpula, clásico = flacón redondo.
 */
export function BottleSilhouette({ segment, accords, label, className = '' }: Props) {
  const raw = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const id = (n: string) => `bs-${raw}-${n}`
  const tone = toneFromAccords(accords)
  const shape = SHAPES[segment ?? 'niche']

  return (
    <svg
      viewBox="0 0 120 160"
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <defs>
        <linearGradient id={id('liquid')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={tone.liquid} stopOpacity="0.9" />
          <stop offset="100%" stopColor={tone.liquid} stopOpacity="0.55" />
        </linearGradient>
        <radialGradient id={id('halo')} cx="50%" cy="60%" r="55%">
          <stop offset="0%" stopColor={tone.glow} stopOpacity="0.35" />
          <stop offset="100%" stopColor={tone.glow} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('cap')} x1="0" x2="1">
          <stop offset="0%" stopColor="#5a412c" />
          <stop offset="45%" stopColor="#e3bc8c" />
          <stop offset="100%" stopColor="#6e5238" />
        </linearGradient>
        <clipPath id={id('clip')}>
          <path d={shape.body} />
        </clipPath>
      </defs>
      <ellipse cx="60" cy="96" rx="58" ry="60" fill={`url(#${id('halo')})`} />
      <ellipse cx="60" cy="150" rx="38" ry="4" fill="#000" opacity="0.55" />
      <rect x="0" y={shape.liquidTop} width="120" height="160" fill={`url(#${id('liquid')})`} clipPath={`url(#${id('clip')})`} />
      <path d={shape.body} fill="none" stroke="#f3ece1" strokeOpacity="0.45" strokeWidth="1.5" />
      {shape.facets && <path d={shape.facets} fill="none" stroke="#f3ece1" strokeOpacity="0.22" strokeWidth="1" />}
      <path d={shape.neck} fill="#2b241f" />
      <path d={shape.cap} fill={`url(#${id('cap')})`} />
    </svg>
  )
}

const SHAPES: Record<Segment, { body: string; neck: string; cap: string; liquidTop: number; facets?: string }> = {
  designer: {
    body: 'M28 62 h64 l6 6 v72 l-6 6 h-64 l-6 -6 v-72 z',
    neck: 'M52 52 h16 v10 h-16 z',
    cap: 'M46 18 h28 v34 h-28 z',
    liquidTop: 84,
    facets: 'M34 68 v66 M86 68 v66',
  },
  niche: {
    body: 'M32 66 q0 -6 6 -6 h44 q6 0 6 6 v74 q0 6 -6 6 h-44 q-6 0 -6 -6 z',
    neck: 'M50 50 h20 v10 h-20 z',
    cap: 'M38 30 h44 q4 0 4 4 v16 h-52 v-16 q0 -4 4 -4 z',
    liquidTop: 80,
  },
  arab: {
    body: 'M60 58 l30 16 v52 l-30 20 l-30 -20 v-52 z',
    neck: 'M53 48 h14 v10 h-14 z',
    cap: 'M60 12 q14 10 14 26 q0 10 -14 10 q-14 0 -14 -10 q0 -16 14 -26 z',
    liquidTop: 86,
    facets: 'M60 58 v88 M30 74 l30 18 l30 -18',
  },
  classic: {
    body: 'M60 58 c26 0 36 18 36 44 c0 28 -14 44 -36 44 c-22 0 -36 -16 -36 -44 c0 -26 10 -44 36 -44 z',
    neck: 'M54 46 h12 v12 h-12 z',
    cap: 'M60 18 a14 14 0 1 1 0 28 a14 14 0 1 1 0 -28 z',
    liquidTop: 88,
  },
}
