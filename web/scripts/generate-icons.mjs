// Genera los iconos PNG de la PWA a partir de la misma geometría que public/favicon.svg.
// Sin dependencias: rasteriza con supermuestreo 4x4 y codifica PNG con zlib de Node.
// Uso: node scripts/generate-icons.mjs
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const BG = [28, 25, 23] // stone-900
const SHAPES = [
  { kind: 'rect', x: 12, y: 3, w: 8, h: 5, r: 1, color: [120, 113, 108] },
  { kind: 'rect', x: 6, y: 9, w: 20, h: 20, r: 5, color: [217, 119, 6] },
  { kind: 'circle', cx: 16, cy: 19, r: 4, color: [254, 243, 199] },
]

function inRoundRect(px, py, x, y, w, h, r) {
  const cx = Math.max(x + r, Math.min(px, x + w - r))
  const cy = Math.max(y + r, Math.min(py, y + h - r))
  return px >= x && px <= x + w && py >= y && py <= y + h && (px - cx) ** 2 + (py - cy) ** 2 <= r * r
}

function inShape(s, u, v) {
  return s.kind === 'rect' ? inRoundRect(u, v, s.x, s.y, s.w, s.h, s.r) : (u - s.cx) ** 2 + (v - s.cy) ** 2 <= s.r * s.r
}

/** size: px; content: fracción del lado que ocupa el dibujo; corner: radio del fondo (0 = a sangre). */
function render(size, content, corner) {
  const SS = 4
  const px = Buffer.alloc(size * size * 4)
  const scale = (size * content) / 32
  const offset = (size - size * content) / 2
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const fx = x + (sx + 0.5) / SS
          const fy = y + (sy + 0.5) / SS
          if (corner > 0 && !inRoundRect(fx, fy, 0, 0, size, size, corner)) continue
          let color = BG
          const u = (fx - offset) / scale
          const v = (fy - offset) / scale
          for (const s of SHAPES) if (inShape(s, u, v)) color = s.color
          r += color[0]; g += color[1]; b += color[2]; a += 1
        }
      }
      const i = (y * size + x) * 4
      const n = SS * SS
      px[i] = a ? Math.round(r / a) : 0
      px[i + 1] = a ? Math.round(g / a) : 0
      px[i + 2] = a ? Math.round(b / a) : 0
      px[i + 3] = Math.round((255 * a) / n)
    }
  }
  return encodePng(size, px)
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buf) {
  let c = 0xffffffff
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bits por canal
  ihdr[9] = 6 // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0 // filtro: ninguno
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const out = new URL('../public/icons/', import.meta.url)
const icons = [
  ['icon-192.png', 192, 0.78, 192 * 0.22],
  ['icon-512.png', 512, 0.78, 512 * 0.22],
  // Maskable: a sangre y con el dibujo dentro de la zona segura (círculo del 80 %).
  ['icon-maskable-512.png', 512, 0.56, 0],
  ['apple-touch-icon.png', 180, 0.7, 0],
]
for (const [name, size, content, corner] of icons) {
  writeFileSync(new URL(name, out), render(size, content, corner))
  console.log(`public/icons/${name}`)
}
