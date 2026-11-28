/**
 * Zero-dependency Pompompurin raster PNG app icon generator.
 * Uses Node's built-in `zlib` + `fs` to emit valid RGBA PNG icons for:
 *   - public/pwa-192x192.png (192x192, maskable-safe)
 *   - public/pwa-512x512.png (512x512, maskable-safe)
 *   - public/apple-touch-icon.png (180x180, iOS Home Screen)
 *
 * Run with: `node scripts/generate-icons.mjs`
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public')

const COLOR_BG = [0xff, 0xf9, 0xe6, 0xff] // #FFF9E6 Day Custard
const COLOR_SHADOW = [0xfd, 0xec, 0xc8, 0xff] // #FDECC8 Warm Custard Shadow
const COLOR_PURIN = [0xf6, 0xc4, 0x45, 0xff] // #F6C445 Purin Pudding Gold
const COLOR_HIGHLIGHT = [0xfd, 0xe4, 0x9b, 0x8c] // #FDE49B Soft Custard Highlight
const COLOR_INK = [0x5c, 0x3a, 0x21, 0xff] // #5C3A21 Beret & Ink Outline
const COLOR_BERET_SHINE = [0x8a, 0x57, 0x34, 0xff] // #8A5734 Subtle Beret Highlight
const COLOR_BLUSH = [0xf4, 0xa2, 0x8c, 0xe0] // #F4A28C Rosy Cheeks
const COLOR_CREAM = [0xff, 0xfd, 0xf7, 0xff] // #FFFDF7 Eye Catchlight

/* ==========================================================================
   CRC32 & Minimal Standards-Compliant PNG Encoder (RGBA 8-bit)
   ========================================================================== */

const CRC_TABLE = new Uint32Array(256)
for (let n = 0; n < 256; n++) {
  let c = n
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  }
  CRC_TABLE[n] = c >>> 0
}

function crc32(buffer) {
  let c = 0xffffffff
  for (let i = 0; i < buffer.length; i++) {
    c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function makeChunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii')
  const lengthBuf = Buffer.alloc(4)
  lengthBuf.writeUInt32BE(data.length, 0)
  const crcInput = Buffer.concat([typeBytes, data])
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(crcInput), 0)
  return Buffer.concat([lengthBuf, typeBytes, data, crcBuf])
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type: RGBA
  ihdr[10] = 0 // compression: deflate
  ihdr[11] = 0 // filter: adaptive
  ihdr[12] = 0 // interlace: none

  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1)
    raw[rowStart] = 0 // filter type 0 (None)
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride)
  }

  const compressed = zlib.deflateSync(raw, { level: 9 })

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ])
}

/* ==========================================================================
   2D Signed Distance Field (SDF) Anti-Aliased Pompompurin Renderer
   Coordinates are authored in a 512x512 virtual space inside the 80% safe
   zone so icons look balanced both full-bleed (iOS) and maskable (Android).
   ========================================================================== */

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function blendOver(dst, src, coverage) {
  const a = (src[3] / 255) * coverage
  if (a <= 0) return
  const inv = 1 - a
  dst[0] = src[0] * a + dst[0] * inv
  dst[1] = src[1] * a + dst[1] * inv
  dst[2] = src[2] * a + dst[2] * inv
  dst[3] = 255
}

/** Approximate signed distance to an axis-aligned ellipse (accurate near boundary). */
function sdEllipse(px, py, cx, cy, rx, ry) {
  const dx = px - cx
  const dy = py - cy
  const k0 = Math.hypot(dx / rx, dy / ry)
  if (k0 < 1e-6) return -Math.min(rx, ry)
  const k1 = Math.hypot(dx / (rx * rx), dy / (ry * ry))
  return (k0 * (k0 - 1)) / k1
}

/** Signed distance to a rotated ellipse (angle in radians). */
function sdRotatedEllipse(px, py, cx, cy, rx, ry, angle) {
  const dx = px - cx
  const dy = py - cy
  const cos = Math.cos(-angle)
  const sin = Math.sin(-angle)
  const lx = dx * cos - dy * sin
  const ly = dx * sin + dy * cos
  return sdEllipse(lx, ly, 0, 0, rx, ry)
}

/** Signed distance to a line segment (capsule with radius r). */
function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax
  const pay = py - ay
  const bax = bx - ax
  const bay = by - ay
  const denom = bax * bax + bay * bay
  const h = denom > 0 ? clamp((pax * bax + pay * bay) / denom, 0, 1) : 0
  return Math.hypot(pax - bax * h, pay - bay * h)
}

/** Approximate distance to a sampled polyline (used for the :3 smile and beret shine). */
function sdPolyline(px, py, points) {
  let minDist = Infinity
  for (let i = 0; i < points.length - 1; i++) {
    const d = sdSegment(
      px,
      py,
      points[i][0],
      points[i][1],
      points[i + 1][0],
      points[i + 1][1],
    )
    if (d < minDist) minDist = d
  }
  return minDist
}

function sampleCubicBezier(p0, p1, p2, p3, steps = 16) {
  const pts = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const u = 1 - t
    const x =
      u * u * u * p0[0] +
      3 * u * u * t * p1[0] +
      3 * u * t * t * p2[0] +
      t * t * t * p3[0]
    const y =
      u * u * u * p0[1] +
      3 * u * u * t * p1[1] +
      3 * u * t * t * p2[1] +
      t * t * t * p3[1]
    pts.push([x, y])
  }
  return pts
}

const SMILE_LEFT_PTS = sampleCubicBezier(
  [230, 314],
  [238, 329],
  [251, 325],
  [256, 311],
  18,
)
const SMILE_RIGHT_PTS = sampleCubicBezier(
  [256, 311],
  [261, 325],
  [274, 329],
  [282, 314],
  18,
)
const BERET_SHINE_PTS = sampleCubicBezier(
  [208, 174],
  [226, 160],
  [254, 158],
  [278, 162],
  16,
)

function renderPurinIcon(size) {
  const rgba = Buffer.alloc(size * size * 4)
  // Scale artwork slightly inward (0.86) around center (256, 256) for maskable safety
  const artScale = 0.88
  const aa = (512 / size) * 0.72 // crisp 1px-equivalent anti-aliasing width in virtual units

  function fillCov(dist) {
    return 1 - smoothstep(-aa, aa, dist)
  }

  function strokeCov(dist, halfWidth) {
    return 1 - smoothstep(halfWidth - aa, halfWidth + aa, Math.abs(dist))
  }

  function capsuleCov(dist, radius) {
    return 1 - smoothstep(radius - aa, radius + aa, dist)
  }

  const px = [0, 0, 0, 255]

  for (let y = 0; y < size; y++) {
    const vy = (((y + 0.5) / size) * 512 - 256) / artScale + 256
    for (let x = 0; x < size; x++) {
      const vx = (((x + 0.5) / size) * 512 - 256) / artScale + 256

      // 1. Day Custard Canvas Background
      px[0] = COLOR_BG[0]
      px[1] = COLOR_BG[1]
      px[2] = COLOR_BG[2]
      px[3] = 255

      // 2. Soft Warm Pudding Shadow underneath Purin
      const dShadow = sdEllipse(vx, vy, 256, 402, 130, 24)
      if (dShadow < aa) {
        blendOver(px, COLOR_SHADOW, fillCov(dShadow))
      }

      // 3. Floppy Left & Right Ears (rotated pill ellipses tucked behind head)
      const dEarL = sdRotatedEllipse(vx, vy, 114, 304, 42, 72, 0.42)
      const dEarR = sdRotatedEllipse(vx, vy, 398, 304, 42, 72, -0.42)
      const dEars = Math.min(dEarL, dEarR)
      if (dEars < 12 + aa) {
        blendOver(px, COLOR_PURIN, fillCov(dEars))
        blendOver(px, COLOR_INK, strokeCov(dEars, 9.5))
      }

      // 4. Chubby Pudding Head Silhouette
      const dHead = sdEllipse(vx, vy, 256, 288, 132, 108)
      if (dHead < 12 + aa) {
        blendOver(px, COLOR_PURIN, fillCov(dHead))
        // Subtle soft custard highlight inside upper dome
        if (dHead < -4) {
          const dHi = sdEllipse(vx, vy, 256, 244, 82, 32)
          if (dHi < aa) {
            blendOver(px, COLOR_HIGHLIGHT, fillCov(dHi) * fillCov(dHead + 6))
          }
        }
        blendOver(px, COLOR_INK, strokeCov(dHead, 9.5))
      }

      // 5. Signature Beret Stem & Beret Crown
      const dStem = sdSegment(vx, vy, 256, 120, 256, 152)
      if (dStem < 11 + aa) {
        blendOver(px, COLOR_INK, capsuleCov(dStem, 10))
      }

      const dBeret = sdEllipse(vx, vy, 256, 186, 86, 36)
      if (dBeret < 10 + aa) {
        blendOver(px, COLOR_INK, fillCov(dBeret - 6))
        if (dBeret < 0) {
          const dShine = sdPolyline(vx, vy, BERET_SHINE_PTS)
          if (dShine < 6 + aa) {
            blendOver(px, COLOR_BERET_SHINE, capsuleCov(dShine, 5.2))
          }
        }
      }

      // 6. Rosy Apricot Cheeks
      const dBlushL = sdEllipse(vx, vy, 174, 306, 22, 13)
      const dBlushR = sdEllipse(vx, vy, 338, 306, 22, 13)
      const dBlush = Math.min(dBlushL, dBlushR)
      if (dBlush < aa) {
        blendOver(px, COLOR_BLUSH, fillCov(dBlush))
      }

      // 7. Crisp Ink Eyes + Tiny Vanilla Catchlights
      const dEyeL = Math.hypot(vx - 204, vy - 278) - 13.5
      const dEyeR = Math.hypot(vx - 308, vy - 278) - 13.5
      const dEyes = Math.min(dEyeL, dEyeR)
      if (dEyes < aa) {
        blendOver(px, COLOR_INK, fillCov(dEyes))
      }
      const dCatchL = Math.hypot(vx - 199, vy - 273) - 4.2
      const dCatchR = Math.hypot(vx - 303, vy - 273) - 4.2
      const dCatch = Math.min(dCatchL, dCatchR)
      if (dCatch < aa) {
        blendOver(px, COLOR_CREAM, fillCov(dCatch))
      }

      // 8. Classic Pompompurin Nose & ":3" Smile
      const dNose = sdEllipse(vx, vy, 256, 292, 10.5, 7.5)
      if (dNose < aa) {
        blendOver(px, COLOR_INK, fillCov(dNose))
      }
      const dSmile = Math.min(
        sdPolyline(vx, vy, SMILE_LEFT_PTS),
        sdPolyline(vx, vy, SMILE_RIGHT_PTS),
      )
      if (dSmile < 7 + aa) {
        blendOver(px, COLOR_INK, capsuleCov(dSmile, 6.2))
      }

      const idx = (y * size + x) * 4
      rgba[idx] = Math.round(clamp(px[0], 0, 255))
      rgba[idx + 1] = Math.round(clamp(px[1], 0, 255))
      rgba[idx + 2] = Math.round(clamp(px[2], 0, 255))
      rgba[idx + 3] = 255
    }
  }

  return encodePng(size, size, rgba)
}

const TARGETS = [
  { fileName: 'apple-touch-icon.png', size: 180 },
  { fileName: 'pwa-192x192.png', size: 192 },
  { fileName: 'pwa-512x512.png', size: 512 },
]

fs.mkdirSync(PUBLIC_DIR, { recursive: true })

for (const { fileName, size } of TARGETS) {
  const outPath = path.join(PUBLIC_DIR, fileName)
  const pngBuffer = renderPurinIcon(size)
  fs.writeFileSync(outPath, pngBuffer)
  console.log(
    `[generate-icons] Wrote ${path.relative(process.cwd(), outPath)} (${size}x${size}, ${pngBuffer.length} bytes)`,
  )
}
