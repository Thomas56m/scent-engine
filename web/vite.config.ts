import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Archivos de /public que la PWA necesita sin conexión (además de los assets del build). */
const PUBLIC_PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/data/perfumes_db.json',
]

/**
 * Genera dist/sw.js a partir de pwa/sw.template.js con la lista de archivos del build y una
 * versión derivada de su contenido (cambia en cada despliegue con cambios). Sin dependencias.
 */
function serviceWorker(): Plugin {
  let root = process.cwd()
  return {
    name: 'scent-engine:service-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      root = config.root
    },
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle)
        .filter((file) => file !== 'index.html' && !file.endsWith('.map'))
        .map((file) => `/${file}`)
      const precache = [...new Set([...PUBLIC_PRECACHE, ...built])].sort()

      const hash = createHash('sha256').update(precache.join('\n'))
      for (const file of PUBLIC_PRECACHE.filter((f) => f !== '/')) {
        hash.update(readFileSync(resolve(root, 'public', file.slice(1))))
      }
      for (const output of Object.values(bundle)) {
        hash.update(output.type === 'chunk' ? output.code : output.source)
      }

      const template = readFileSync(resolve(root, 'pwa/sw.template.js'), 'utf8')
      const header =
        `const SW_VERSION = ${JSON.stringify(hash.digest('hex').slice(0, 16))}\n` +
        `const SW_PRECACHE = ${JSON.stringify(precache)}\n`
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: header + template })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  build: {
    // Sin source maps en producción: no se publica el código fuente original.
    sourcemap: false,
    // El único bloque grande es el visor 3D (casi todo es `three`, ~145 kB gzip). Ya va aparte y se
    // carga con React.lazy solo si hay WebGL y no se pidió reducir el movimiento.
    chunkSizeWarningLimit: 600,
  },
})
