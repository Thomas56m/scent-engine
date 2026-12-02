import { useId } from 'react'
import type { SceneTone } from './bottleScene'

interface Props {
  tone: SceneTone
  label: string
}

/**
 * Frasco ilustrado en SVG: se muestra mientras carga el 3D, si no hay WebGL o si el usuario prefiere
 * menos movimiento. Usa los mismos colores del tono, sin animaciones.
 */
export function BottleFallback({ tone, label }: Props) {
  const raw = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const id = (name: string) => `bf-${raw}-${name}`

  return (
    <svg viewBox="0 0 400 480" className="absolute inset-0 m-auto h-full max-h-[34rem] w-full" role="img" aria-label={label}>
      <defs>
        <radialGradient id={id('halo')} cx="50%" cy="42%" r="50%">
          <stop offset="0%" stopColor={tone.glow} stopOpacity={0.55 * tone.intensity + 0.15} />
          <stop offset="100%" stopColor={tone.glow} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id('metal')} x1="0" x2="1">
          <stop offset="0%" stopColor="#6e5238" />
          <stop offset="35%" stopColor="#e3bc8c" />
          <stop offset="60%" stopColor="#a8784c" />
          <stop offset="100%" stopColor="#5a412c" />
        </linearGradient>
        <linearGradient id={id('glass')} x1="0" x2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="45%" stopColor="#ffffff" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id={id('liquid')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={tone.liquid} stopOpacity="0.95" />
          <stop offset="100%" stopColor={tone.liquid} stopOpacity="0.7" />
        </linearGradient>
      </defs>

      <ellipse cx="200" cy="210" rx="190" ry="200" fill={`url(#${id('halo')})`} />
      <ellipse cx="200" cy="430" rx="150" ry="16" fill="#000" opacity="0.6" />
      <rect x="60" y="420" width="280" height="22" rx="11" fill="#141117" />

      {/* Cuerpo de vidrio tallado */}
      <path d="M110 190 h180 l22 22 v186 l-22 22 h-180 l-22 -22 v-186 z" fill={`url(#${id('glass')})`} stroke="#f3ece1" strokeOpacity="0.35" strokeWidth="2" />
      <path d="M118 262 h164 l14 14 v114 l-14 14 h-164 l-14 -14 v-114 z" fill={`url(#${id('liquid')})`} />
      <line x1="200" y1="160" x2="200" y2="400" stroke="#f3ece1" strokeOpacity="0.5" strokeWidth="2" />
      <path d="M126 204 l-12 12 v170" fill="none" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="3" strokeLinecap="round" />

      {/* Atomizador */}
      <rect x="178" y="172" width="44" height="20" rx="3" fill="#2b241f" />
      <rect x="160" y="96" width="80" height="78" rx="6" fill={`url(#${id('metal')})`} />
      <rect x="160" y="128" width="80" height="3" fill="#2b241f" opacity="0.7" />
      <rect x="180" y="80" width="40" height="18" rx="4" fill="#2b241f" />
      <rect x="220" y="85" width="16" height="6" rx="3" fill="#2b241f" />

      {[
        [96, 150, 3],
        [318, 120, 2.5],
        [300, 230, 2],
        [84, 300, 2.5],
        [330, 330, 3],
        [120, 96, 2],
        [276, 70, 2.5],
      ].map(([cx, cy, r]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill={tone.particles} opacity={0.4 + 0.5 * tone.intensity} />
      ))}
    </svg>
  )
}
