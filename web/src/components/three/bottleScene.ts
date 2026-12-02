import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Points,
  PointsMaterial,
  RepeatWrapping,
  Scene,
  Shape,
  SpotLight,
  SRGBColorSpace,
  TorusGeometry,
  WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'

/**
 * Escena 3D del frasco, 100 % procedural: no carga modelos, imágenes ni archivos externos (la CSP
 * solo permite el propio origen). Todo se libera en dispose().
 */

export interface SceneTone {
  liquid: string
  glow: string
  particles: string
  /** Intensidad del halo y de las partículas, en [0, 1]. */
  intensity: number
}

export interface SceneOptions {
  /** Giro automático en radianes por segundo. */
  autoRotate: number
  particles: number
  /** Nivel de detalle: «low» en pantallas pequeñas o táctiles (menos segmentos en las piezas redondas). */
  detail: 'high' | 'low'
  /** Se llama si el navegador pierde el contexto WebGL. */
  onContextLost: () => void
}

export interface BottleController {
  setTone(tone: SceneTone): void
  rotate(direction: -1 | 1): void
  dispose(): void
}

type Disposable = { dispose(): void }

/** Generador pseudoaleatorio determinista: la escena se ve igual en cada carga. */
function seeded(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D no disponible')
  draw(ctx)
  return new CanvasTexture(canvas)
}

/** Degradado radial blanco → transparente (halo, sombra de contacto y partículas). */
function radialTexture(size: number, inner = 0): CanvasTexture {
  return canvasTexture(size, size, (ctx) => {
    const g = ctx.createRadialGradient(size / 2, size / 2, inner, size / 2, size / 2, size / 2)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.35, 'rgba(255,255,255,0.45)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
  })
}

/** Rayado fino horizontal para el metal cepillado (mapa de rugosidad, datos lineales). */
function brushedTexture(random: () => number): CanvasTexture {
  return canvasTexture(64, 256, (ctx) => {
    ctx.fillStyle = 'rgb(128,128,128)'
    ctx.fillRect(0, 0, 64, 256)
    for (let y = 0; y < 256; y++) {
      const v = Math.round(96 + random() * 80)
      ctx.fillStyle = `rgb(${v},${v},${v})`
      ctx.fillRect(0, y, 64, 1)
    }
  })
}

function roundedRect(width: number, height: number, radius: number): Shape {
  const x = -width / 2
  const y = -height / 2
  const s = new Shape()
  s.moveTo(x + radius, y)
  s.lineTo(x + width - radius, y)
  s.quadraticCurveTo(x + width, y, x + width, y + radius)
  s.lineTo(x + width, y + height - radius)
  s.quadraticCurveTo(x + width, y + height, x + width - radius, y + height)
  s.lineTo(x + radius, y + height)
  s.quadraticCurveTo(x, y + height, x, y + height - radius)
  s.lineTo(x, y + radius)
  s.quadraticCurveTo(x, y, x + radius, y)
  return s
}

/** Estudio fotográfico procedural (cajas de luz cálidas) prefiltrado para los reflejos. */
function studioEnvironment(renderer: WebGLRenderer): WebGLRenderTarget {
  const pmrem = new PMREMGenerator(renderer)
  const env = new Scene()
  const owned: Disposable[] = []
  const room = new Mesh(new BoxGeometry(24, 24, 24), new MeshBasicMaterial({ color: 0x050407, side: BackSide }))
  owned.push(room.geometry, room.material)
  env.add(room)

  const panel = (w: number, h: number, color: number, power: number, x: number, y: number, z: number) => {
    const material = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: DoubleSide })
    const mesh = new Mesh(new PlaneGeometry(w, h), material)
    mesh.position.set(x, y, z)
    mesh.lookAt(0, 0, 0)
    owned.push(mesh.geometry, material)
    env.add(mesh)
  }
  panel(5, 9, 0xffd6a6, 4, -7, 2, 5) // caja de luz principal, cálida
  panel(1.6, 11, 0xfff0dc, 3, 7, 1, 3) // tira de recorte
  panel(10, 2.4, 0xc8743a, 1.6, 0, 8, -3) // cenital cobrizo
  panel(8, 1.2, 0x6b4a33, 1.2, 0, -6, 4) // rebote del suelo

  const target = pmrem.fromScene(env, 0.035)
  for (const d of owned) d.dispose()
  pmrem.dispose()
  return target
}

/** Tope de devicePixelRatio para el lienzo. */
export const MAX_PIXEL_RATIO = 1.5

export function createBottleScene(host: HTMLElement, options: SceneOptions): BottleController {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  // Densidad de píxeles limitada a 1,5: en pantallas 3x el costo de relleno se dispara sin ganancia visible.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO))
  const seg = (n: number) => (options.detail === 'low' ? Math.max(12, Math.round(n * 0.55)) : n)
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.setClearColor(0x000000, 0)

  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')
  canvas.className = 'block size-full cursor-grab touch-pan-y select-none'
  host.append(canvas)

  const disposables: Disposable[] = []
  const track = <T extends Disposable>(item: T): T => {
    disposables.push(item)
    return item
  }

  const scene = new Scene()
  const envTarget = studioEnvironment(renderer)
  scene.environment = envTarget.texture

  const camera = new PerspectiveCamera(28, 1, 0.1, 60)
  const lookY = 0.1

  const random = seeded(7)
  const radial = track(radialTexture(256))
  const dot = track(radialTexture(64, 2))
  const brushed = track(brushedTexture(random))
  brushed.wrapS = RepeatWrapping
  brushed.wrapT = RepeatWrapping
  brushed.repeat.set(1, 4)

  // Materiales
  const glass = track(
    new MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0,
      roughness: 0.04,
      transmission: 1,
      thickness: 0.85,
      ior: 1.52,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      specularIntensity: 1,
      attenuationColor: new Color(0xffffff),
      attenuationDistance: 3.2,
      envMapIntensity: 1.3,
    }),
  )
  const liquid = track(
    new MeshPhysicalMaterial({
      color: 0xd4842a,
      emissive: 0xd4842a,
      emissiveIntensity: 0.3,
      roughness: 0.16,
      metalness: 0,
      clearcoat: 0.6,
      envMapIntensity: 0.9,
    }),
  )
  const metal = track(
    new MeshPhysicalMaterial({
      color: 0xc99a68,
      metalness: 1,
      roughness: 0.34,
      roughnessMap: brushed,
      anisotropy: 0.85,
      anisotropyRotation: Math.PI / 2,
      envMapIntensity: 1.5,
    }),
  )
  const darkMetal = track(
    new MeshPhysicalMaterial({ color: 0x2b241f, metalness: 1, roughness: 0.28, envMapIntensity: 1.2 }),
  )
  const tubeMaterial = track(new MeshPhysicalMaterial({ color: 0xf3ece1, roughness: 0.35, metalness: 0 }))
  const plinthMaterial = track(
    new MeshPhysicalMaterial({
      color: 0x0c0a0d,
      metalness: 0.2,
      roughness: 0.3,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    }),
  )
  const shadowMaterial = track(
    new MeshBasicMaterial({ map: radial, color: 0x000000, transparent: true, opacity: 0.7, depthWrite: false }),
  )
  const haloMaterial = track(
    new MeshBasicMaterial({
      map: radial,
      color: 0xff9a3d,
      transparent: true,
      opacity: 0.5,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  )

  // Frasco: vidrio tallado (biseles planos), líquido, tubo y atomizador.
  const bottle = new Group()
  const bodyHalf = 1.015
  const body = new Mesh(
    new ExtrudeGeometry(roundedRect(1.5, 1.85, 0.16), {
      depth: 0.82,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.09,
      bevelSegments: 1,
      curveSegments: 3,
    }).center(),
    glass,
  )
  bottle.add(body)

  const liquidMesh = new Mesh(
    new ExtrudeGeometry(roundedRect(1.26, 1.2, 0.1), {
      depth: 0.6,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
      curveSegments: 4,
    }).center(),
    liquid,
  )
  liquidMesh.position.y = -bodyHalf + 0.16 + 0.64
  bottle.add(liquidMesh)

  const tube = new Mesh(new CylinderGeometry(0.022, 0.022, 1.75, 12), tubeMaterial)
  tube.position.y = 0.03
  bottle.add(tube)

  const part = (geometry: BufferGeometry, material: MeshPhysicalMaterial, y: number) => {
    const mesh = new Mesh(geometry, material)
    mesh.position.y = y
    bottle.add(mesh)
    return mesh
  }
  part(new CylinderGeometry(0.2, 0.23, 0.16, seg(48)), darkMetal, bodyHalf + 0.08)
  part(new CylinderGeometry(0.34, 0.34, 0.62, seg(72)), metal, bodyHalf + 0.16 + 0.31)
  const groove = part(new TorusGeometry(0.342, 0.012, 8, seg(72)), darkMetal, bodyHalf + 0.32)
  groove.rotation.x = Math.PI / 2
  part(new CylinderGeometry(0.31, 0.34, 0.05, seg(72)), metal, bodyHalf + 0.8)
  part(new CylinderGeometry(0.15, 0.15, 0.14, seg(48)), darkMetal, bodyHalf + 0.9)
  const nozzle = part(new CylinderGeometry(0.03, 0.03, 0.1, 16), darkMetal, bodyHalf + 0.9)
  nozzle.rotation.z = Math.PI / 2
  nozzle.position.x = 0.18

  bottle.position.y = -0.45
  scene.add(bottle)

  // Pedestal y sombra de contacto (fijos).
  const plinth = new Mesh(new CylinderGeometry(1.75, 1.85, 0.14, seg(96)), plinthMaterial)
  plinth.position.y = bottle.position.y - bodyHalf - 0.075
  scene.add(plinth)
  const shadow = new Mesh(new PlaneGeometry(3.2, 1.7), shadowMaterial)
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = plinth.position.y + 0.072
  scene.add(shadow)

  // Halo de estudio detrás del frasco.
  const halo = new Mesh(new PlaneGeometry(7.5, 7.5), haloMaterial)
  halo.position.set(0, 0.4, -2.4)
  scene.add(halo)

  // Luces: principal cálida y dos de color (contraluz y rebote) que siguen el tono.
  const key = new SpotLight(0xffd2a1, 70, 0, 0.55, 0.6, 2)
  key.position.set(-3, 5, 4)
  key.target.position.set(0, 0, 0)
  scene.add(key, key.target)
  const rim = new PointLight(0xff9a3d, 25, 0, 2)
  rim.position.set(0, 0.7, -2)
  const bounce = new PointLight(0xff9a3d, 6, 0, 2)
  bounce.position.set(0, -0.9, 1.7)
  scene.add(rim, bounce)

  // Partículas aromáticas: anillo de puntos que sube despacio alrededor del frasco.
  const count = Math.max(0, Math.floor(options.particles))
  const positions = new Float32Array(count * 3)
  const seeds = Array.from({ length: count }, () => ({
    radius: 1.35 + random() * 1.5,
    angle: random() * Math.PI * 2,
    y: -1.4 + random() * 4,
    speed: 0.08 + random() * 0.22,
    spin: (random() - 0.5) * 0.25,
    phase: random() * Math.PI * 2,
  }))
  const particleGeometry = new BufferGeometry()
  particleGeometry.setAttribute('position', new BufferAttribute(positions, 3))
  const particleMaterial = track(
    new PointsMaterial({
      map: dot,
      color: 0xffc47e,
      size: 0.075,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.8,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  )
  const particles = new Points(particleGeometry, particleMaterial)
  scene.add(particles)

  // Estado del tono (transición suave) y de la rotación.
  const current = { liquid: new Color(), glow: new Color(), particles: new Color(), intensity: 0.8 }
  const target = { liquid: new Color(0xd4842a), glow: new Color(0xff9a3d), particles: new Color(0xffc47e), intensity: 0.8 }
  current.liquid.copy(target.liquid)
  current.glow.copy(target.glow)
  current.particles.copy(target.particles)
  const white = new Color(0xffffff)
  let toneReady = false

  const spin = { y: 0.6, velocity: 0, tilt: 0.04, tiltTarget: 0.04, dragging: false, x: 0, yPointer: 0 }

  const applyTone = (dt: number) => {
    const k = dt <= 0 ? 1 : 1 - Math.exp(-dt * 2.4)
    current.liquid.lerp(target.liquid, k)
    current.glow.lerp(target.glow, k)
    current.particles.lerp(target.particles, k)
    current.intensity += (target.intensity - current.intensity) * k
    liquid.color.copy(current.liquid)
    liquid.emissive.copy(current.liquid)
    liquid.emissiveIntensity = 0.18 + 0.22 * current.intensity
    glass.attenuationColor.copy(white).lerp(current.liquid, 0.18)
    haloMaterial.color.copy(current.glow)
    haloMaterial.opacity = 0.25 + 0.4 * current.intensity
    rim.color.copy(current.glow)
    rim.intensity = 14 + 26 * current.intensity
    bounce.color.copy(current.glow)
    bounce.intensity = 3 + 6 * current.intensity
    particleMaterial.color.copy(current.particles)
    particleMaterial.opacity = 0.4 + 0.5 * current.intensity
  }

  const updateParticles = (dt: number, time: number) => {
    for (let n = 0; n < count; n++) {
      const p = seeds[n]
      if (!p) continue
      p.y += p.speed * dt
      if (p.y > 2.8) p.y = -1.4
      p.angle += p.spin * dt
      const wobble = Math.sin(time * 0.6 + p.phase) * 0.08
      positions[n * 3] = Math.cos(p.angle) * (p.radius + wobble)
      positions[n * 3 + 1] = p.y
      positions[n * 3 + 2] = Math.sin(p.angle) * (p.radius + wobble) * 0.75
    }
    const attr = particleGeometry.getAttribute('position')
    attr.needsUpdate = true
  }

  // Bucle de animación: solo corre si el frasco está en pantalla y la pestaña visible.
  let raf = 0
  let running = false
  let inView = true
  let last = 0
  let elapsed = 0

  const frame = (now: number) => {
    if (!running) return
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    elapsed += dt
    if (!spin.dragging) {
      spin.y += (options.autoRotate + spin.velocity) * dt
      spin.velocity *= Math.exp(-dt * 2.2)
    }
    spin.tilt += (spin.tiltTarget - spin.tilt) * (1 - Math.exp(-dt * 6))
    bottle.rotation.set(spin.tilt, spin.y, 0)
    applyTone(dt)
    updateParticles(dt, elapsed)
    renderer.render(scene, camera)
    raf = requestAnimationFrame(frame)
  }

  const start = () => {
    if (running || !inView || document.hidden) return
    running = true
    last = performance.now()
    raf = requestAnimationFrame(frame)
  }
  const stop = () => {
    running = false
    cancelAnimationFrame(raf)
  }

  const resize = () => {
    const { width, height } = host.getBoundingClientRect()
    if (width === 0 || height === 0) return
    renderer.setSize(width, height, false)
    const aspect = width / height
    camera.aspect = aspect
    // En pantallas estrechas la cámara se aleja para que el pedestal quepa.
    camera.position.set(0, 0.35, 8.6 * Math.max(1, 0.95 / aspect))
    camera.lookAt(0, lookY, 0)
    camera.updateProjectionMatrix()
    if (!running) renderer.render(scene, camera)
  }

  // Interacción: arrastrar con puntero o dedo (el desplazamiento vertical de la página sigue libre).
  const onPointerDown = (e: PointerEvent) => {
    spin.dragging = true
    spin.x = e.clientX
    spin.yPointer = e.clientY
    canvas.setPointerCapture(e.pointerId)
    canvas.classList.replace('cursor-grab', 'cursor-grabbing')
  }
  const onPointerMove = (e: PointerEvent) => {
    if (!spin.dragging) return
    const dx = e.clientX - spin.x
    const dy = e.clientY - spin.yPointer
    spin.x = e.clientX
    spin.yPointer = e.clientY
    spin.y += dx * 0.01
    spin.velocity = Math.max(-6, Math.min(6, dx * 0.6))
    spin.tiltTarget = Math.max(-0.3, Math.min(0.35, spin.tiltTarget + dy * 0.004))
  }
  const onPointerUp = (e: PointerEvent) => {
    if (!spin.dragging) return
    spin.dragging = false
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
    canvas.classList.replace('cursor-grabbing', 'cursor-grab')
  }
  const onContextLost = (e: Event) => {
    e.preventDefault()
    stop()
    options.onContextLost()
  }
  const onVisibility = () => (document.hidden ? stop() : start())

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerUp)
  canvas.addEventListener('webglcontextlost', onContextLost)
  document.addEventListener('visibilitychange', onVisibility)

  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  const viewObserver = new IntersectionObserver(([entry]) => {
    inView = entry?.isIntersecting ?? true
    if (inView) start()
    else stop()
  })
  viewObserver.observe(host)

  resize()
  applyTone(0)
  start()

  return {
    setTone(tone) {
      target.liquid.set(tone.liquid)
      target.glow.set(tone.glow)
      target.particles.set(tone.particles)
      target.intensity = Math.min(1, Math.max(0, tone.intensity))
      if (!toneReady) {
        toneReady = true
        applyTone(0)
        if (!running) renderer.render(scene, camera)
      }
    },
    rotate(direction) {
      spin.velocity = Math.max(-6, Math.min(6, spin.velocity + direction * 2.4))
    },
    dispose() {
      stop()
      resizeObserver.disconnect()
      viewObserver.disconnect()
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      document.removeEventListener('visibilitychange', onVisibility)
      scene.traverse((obj) => {
        if (obj instanceof Mesh || obj instanceof Points) obj.geometry.dispose()
      })
      for (const d of disposables) d.dispose()
      scene.environment = null
      envTarget.dispose()
      renderer.dispose()
      // dispose() ya quitó los listeners de three, así que liberar el contexto no deja avisos.
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
