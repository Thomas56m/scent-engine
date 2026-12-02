import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { createBottleScene, type BottleController, type SceneTone } from './bottleScene'

export interface BottleHandle {
  rotate(direction: -1 | 1): void
}

interface Props {
  tone: SceneTone
  autoRotate: number
  particles: number
  detail: 'high' | 'low'
  /** Se llama si WebGL falla al crear la escena o pierde el contexto: el padre muestra el SVG. */
  onError: () => void
  ref?: Ref<BottleHandle>
}

/**
 * Visor 3D del frasco. Se carga con React.lazy para que `three` solo se descargue cuando hace falta.
 * Crea la escena al montar y la libera por completo al desmontar.
 */
export default function PerfumeBottle3D({ tone, autoRotate, particles, detail, onError, ref }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const controller = useRef<BottleController | null>(null)
  const latestTone = useRef(tone)

  useImperativeHandle(ref, () => ({ rotate: (direction) => controller.current?.rotate(direction) }), [])

  // Primero el tono (para que la escena nueva arranque con el color correcto)…
  useEffect(() => {
    latestTone.current = tone
    controller.current?.setTone(tone)
  }, [tone])

  // …y después la escena.
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let ctrl: BottleController
    try {
      ctrl = createBottleScene(host, { autoRotate, particles, detail, onContextLost: onError })
    } catch {
      onError()
      return
    }
    ctrl.setTone(latestTone.current)
    controller.current = ctrl
    return () => {
      ctrl.dispose()
      controller.current = null
    }
  }, [autoRotate, particles, detail, onError])

  return <div ref={hostRef} className="absolute inset-0" />
}
