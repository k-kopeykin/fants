import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons')
mkdirSync(OUT, { recursive: true })

const CRC = (() => {
  const t = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c
  }
  return t
})()

function crc32(buf) {
  let c = -1
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0)
  const t = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0)
  return Buffer.concat([len, t, data, crc])
}

function encodePNG(size, rgba) {
  const stride = size * 4 + 1
  const raw = Buffer.alloc(stride * size)
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0
    rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const clamp = (v, a = 0, b = 255) => (v < a ? a : v > b ? b : v)
const BG_TOP = [8, 4, 15]
const BG_BOT = [26, 13, 38]
const FUCHSIA = [233, 48, 255]
const TURQUOISE = [18, 227, 211]

function draw(size, maskable) {
  const px = Buffer.alloc(size * size * 4)
  const c = size / 2
  const corner = maskable ? 0 : size * 0.22
  const ringR = size * (maskable ? 0.19 : 0.225)
  const offset = size * (maskable ? 0.095 : 0.11)
  const half = size * 0.028
  const glowK = size * 0.035

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const dx = Math.max(corner - x, x - (size - 1 - corner), 0)
      const dy = Math.max(corner - y, y - (size - 1 - corner), 0)
      if (dx * dx + dy * dy > corner * corner) { px[i + 3] = 0; continue }

      const t = y / size
      let r = BG_TOP[0] + (BG_BOT[0] - BG_TOP[0]) * t
      let g = BG_TOP[1] + (BG_BOT[1] - BG_TOP[1]) * t
      let b = BG_TOP[2] + (BG_BOT[2] - BG_TOP[2]) * t

      const d1 = Math.abs(Math.hypot(x - (c - offset), y - c) - ringR)
      const d2 = Math.abs(Math.hypot(x - (c + offset), y - c) - ringR)
      const g1 = Math.exp(-d1 / glowK) * 0.5
      const g2 = Math.exp(-d2 / glowK) * 0.5
      r += FUCHSIA[0] * g1 + TURQUOISE[0] * g2
      g += FUCHSIA[1] * g1 + TURQUOISE[1] * g2
      b += FUCHSIA[2] * g1 + TURQUOISE[2] * g2

      const a1 = clamp((half - d1) / 1.4, 0, 1)
      const a2 = clamp((half - d2) / 1.4, 0, 1)
      r = r * (1 - a1) + FUCHSIA[0] * a1
      g = g * (1 - a1) + FUCHSIA[1] * a1
      b = b * (1 - a1) + FUCHSIA[2] * a1
      r = r * (1 - a2) + TURQUOISE[0] * a2
      g = g * (1 - a2) + TURQUOISE[1] * a2
      b = b * (1 - a2) + TURQUOISE[2] * a2

      px[i] = clamp(Math.round(r))
      px[i + 1] = clamp(Math.round(g))
      px[i + 2] = clamp(Math.round(b))
      px[i + 3] = 255
    }
  }
  return px
}

const targets = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, true],
]
for (const [name, size, maskable] of targets) {
  writeFileSync(resolve(OUT, name), encodePNG(size, draw(size, maskable)))
  console.log(`icon: ${name}`)
}