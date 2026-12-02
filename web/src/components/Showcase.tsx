import { lazy, Suspense, useCallback, useRef, useState } from 'react'
import { CornerDownLeft, RotateCcw, RotateCw } from 'lucide-react'
import type { BottleTone } from '../config/olfactoryPalette'
import { hero, showcase } from '../config/siteConfig'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { ErrorBoundary } from './ErrorBoundary'
import { BottleFallback } from './three/BottleFallback'
import type { BottleHandle } from './three/PerfumeBottle3D'
import { supportsWebGL2 } from './three/webgl'
import { iconButton } from './ui'

// `three` solo se descarga si hay WebGL y el usuario no pidió menos movimiento.
const PerfumeBottle3D = lazy(() => import('./three/PerfumeBottle3D'))

const AUTO_ROTATE = 0.22
/** Partículas y detalle según el equipo: menos en pantallas pequeñas o táctiles (móviles). */
const PARTICLES = { high: 160, low: 60 } as const
const COMPACT_QUERY = '(max-width: 767px), (pointer: coarse)'

function deviceDetail(): 'high' | 'low' {
  return typeof window !== 'undefined' && window.matchMedia(COMPACT_QUERY).matches ? 'low' : 'high'
}

interface Props {
  tone: BottleTone
  caption: string
  /** Si el frasco se mostró desde otro lugar, botón para volver allí. */
  onReturn: (() => void) | null
}

/** Escenario del hero: palabra monumental detrás, frasco 3D (o SVG) y texto que explica el tono. */
export function Showcase({ tone, caption, onReturn }: Props) {
  const reduceMotion = useReducedMotion()
  const [webgl] = useState(supportsWebGL2)
  const [failed, setFailed] = useState(false)
  // Se decide una vez al montar: cambiarlo recrearía la escena WebGL.
  const [detail] = useState(deviceDetail)
  const bottle = useRef<BottleHandle>(null)
  const onError = useCallback(() => setFailed(true), [])
  const use3D = webgl && !reduceMotion && !failed

  const fallback = <BottleFallback tone={tone} label={`${showcase.label}. ${caption}`} />

  return (
    <figure id="frasco" tabIndex={-1} aria-labelledby="frasco-caption" className="flex flex-col gap-4 outline-none">
      <div className="stage relative isolate h-[min(70vh,40rem)] min-h-[26rem] overflow-hidden rounded-[2rem] border border-line">
        <p
          aria-hidden
          className="backdrop-word pointer-events-none absolute inset-x-0 top-1/2 -z-10 -translate-y-1/2 text-center font-display text-[clamp(5.5rem,21vw,19rem)] leading-none tracking-[-0.05em] select-none"
        >
          {hero.backdropWord}
        </p>
        {use3D ? (
          <ErrorBoundary fallback={fallback} onError={onError}>
            <Suspense fallback={fallback}>
              <PerfumeBottle3D ref={bottle} tone={tone} autoRotate={AUTO_ROTATE} particles={PARTICLES[detail]} detail={detail} onError={onError} />
            </Suspense>
          </ErrorBoundary>
        ) : (
          fallback
        )}

        {use3D && (
          <div className="absolute right-4 bottom-4 flex gap-2">
            <button
              type="button"
              onClick={() => bottle.current?.rotate(-1)}
              className={`${iconButton} size-11 border border-line-strong bg-canvas/70 backdrop-blur`}
              aria-label={showcase.rotateLeft}
            >
              <RotateCcw className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => bottle.current?.rotate(1)}
              className={`${iconButton} size-11 border border-line-strong bg-canvas/70 backdrop-blur`}
              aria-label={showcase.rotateRight}
            >
              <RotateCw className="size-4" aria-hidden />
            </button>
          </div>
        )}
      </div>

      <figcaption className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <span className="flex items-start gap-3">
          <span aria-hidden className="mt-1.5 size-3 shrink-0 rounded-full shadow-[0_0_12px_currentColor] transition-colors duration-700" style={{ backgroundColor: tone.glow, color: tone.glow }} />
          <span>
            <span id="frasco-caption" className="block text-sm" aria-live="polite">
              {caption}
            </span>
            <span className="block text-sm text-muted">{use3D ? showcase.hint : showcase.fallbackNote}</span>
          </span>
        </span>
        {onReturn && (
          <button type="button" onClick={onReturn} className="inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-full border border-line-strong px-4 text-sm font-semibold hover:border-ink">
            <CornerDownLeft className="size-4" aria-hidden /> {showcase.backToSelection}
          </button>
        )}
      </figcaption>
    </figure>
  )
}
