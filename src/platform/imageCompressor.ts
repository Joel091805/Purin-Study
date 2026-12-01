export interface CompressedImageResult {
  dataUrl: string
  byteSize: number
  wasCompressed: boolean
}

export interface CompressImageOptions {
  maxDimension?: number
  maxBytes?: number
}

const DEFAULT_MAX_DIMENSION = 1280
const DEFAULT_MAX_BYTES = 245_760 // 240 KB — safely under Firestore (500 KB) & sharedDecks (400 KB) caps
const SECONDARY_MAX_DIMENSION = 960
const QUALITY_STEPS: ReadonlyArray<number> = [0.84, 0.72, 0.6, 0.48]

interface DecodedImageSource {
  width: number
  height: number
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void
  dispose: () => void
}

function getDataUrlByteSize(dataUrl: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(dataUrl).length
  }
  return dataUrl.length
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length > 0) {
        resolve(reader.result)
      } else {
        reject(new Error('Could not read image file.'))
      }
    }
    reader.onerror = () => reject(new Error('Failed to read image file.'))
    reader.readAsDataURL(file)
  })
}

function loadHtmlImage(dataUrl: string): Promise<DecodedImageSource> {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('Image decoding is unavailable in this environment.'))
      return
    }
    const img = new Image()
    img.onload = () => {
      const width = img.naturalWidth || img.width
      const height = img.naturalHeight || img.height
      if (!width || !height) {
        reject(new Error('Image has invalid dimensions.'))
        return
      }
      resolve({
        width,
        height,
        draw: (ctx, w, h) => {
          ctx.drawImage(img, 0, 0, w, h)
        },
        dispose: () => {
          // No manual cleanup needed for HTMLImageElement
        },
      })
    }
    img.onerror = () => reject(new Error('Could not decode image file.'))
    img.src = dataUrl
  })
}

async function decodeImageSource(
  fileOrDataUrl: File | string,
  originalDataUrl: string,
): Promise<DecodedImageSource> {
  if (
    typeof fileOrDataUrl !== 'string' &&
    typeof createImageBitmap === 'function'
  ) {
    try {
      const bitmap = await createImageBitmap(fileOrDataUrl)
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          width: bitmap.width,
          height: bitmap.height,
          draw: (ctx, w, h) => {
            ctx.drawImage(bitmap, 0, 0, w, h)
          },
          dispose: () => {
            bitmap.close()
          },
        }
      }
      bitmap.close()
    } catch {
      // Fall back to HTMLImageElement decoding below
    }
  }
  return loadHtmlImage(originalDataUrl)
}

function computeScaledDimensions(
  width: number,
  height: number,
  maxDimension: number,
): { width: number; height: number } {
  const longest = Math.max(width, height)
  if (longest <= maxDimension) {
    return { width, height }
  }
  const scale = maxDimension / longest
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

function encodeCanvasJpeg(
  canvas: HTMLCanvasElement,
  source: DecodedImageSource,
  maxDimension: number,
  quality: number,
): string | null {
  const { width, height } = computeScaledDimensions(
    source.width,
    source.height,
    maxDimension,
  )
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  // Paint white backdrop so transparent PNG diagrams stay crisp in JPEG
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  source.draw(ctx, width, height)

  try {
    return canvas.toDataURL('image/jpeg', quality)
  } catch {
    return null
  }
}

/**
 * Compresses an attached card image (`File` or data URL) proportionally onto an
 * offscreen `<canvas>` so its UTF-8 data URL stays `<= 240 KB` (default) and
 * survives both Firestore user sync (`500 KB`) and 6-char shared deck sync (`400 KB`).
 */
export async function compressCardImageToDataUrl(
  fileOrDataUrl: File | string,
  options?: CompressImageOptions,
): Promise<CompressedImageResult> {
  const maxDimension = Math.max(
    64,
    Math.round(options?.maxDimension ?? DEFAULT_MAX_DIMENSION),
  )
  const maxBytes = Math.max(
    16_384,
    Math.round(options?.maxBytes ?? DEFAULT_MAX_BYTES),
  )

  const originalDataUrl =
    typeof fileOrDataUrl === 'string'
      ? fileOrDataUrl.trim()
      : await readFileAsDataUrl(fileOrDataUrl)

  if (!originalDataUrl) {
    throw new Error('Image data is empty.')
  }

  const originalBytes = getDataUrlByteSize(originalDataUrl)

  // Gracefully return original data URL when DOM/canvas APIs are unavailable (e.g. Node/SSR)
  if (
    typeof document === 'undefined' ||
    typeof document.createElement !== 'function'
  ) {
    return {
      dataUrl: originalDataUrl,
      byteSize: originalBytes,
      wasCompressed: false,
    }
  }

  const canvas = document.createElement('canvas')
  if (typeof canvas.getContext !== 'function') {
    return {
      dataUrl: originalDataUrl,
      byteSize: originalBytes,
      wasCompressed: false,
    }
  }

  const decoded = await decodeImageSource(fileOrDataUrl, originalDataUrl)

  try {
    const withinDimension =
      decoded.width <= maxDimension && decoded.height <= maxDimension
    if (originalBytes <= maxBytes && withinDimension) {
      return {
        dataUrl: originalDataUrl,
        byteSize: originalBytes,
        wasCompressed: false,
      }
    }

    const dimensionPasses: number[] = [maxDimension]
    if (
      Math.min(Math.max(decoded.width, decoded.height), maxDimension) >
      SECONDARY_MAX_DIMENSION
    ) {
      dimensionPasses.push(SECONDARY_MAX_DIMENSION)
    }

    let bestDataUrl: string | null = null
    let bestBytes = Number.POSITIVE_INFINITY

    for (const dimCap of dimensionPasses) {
      for (const quality of QUALITY_STEPS) {
        const candidate = encodeCanvasJpeg(canvas, decoded, dimCap, quality)
        if (!candidate) continue
        const candidateBytes = getDataUrlByteSize(candidate)
        if (candidateBytes < bestBytes) {
          bestDataUrl = candidate
          bestBytes = candidateBytes
        }
        if (candidateBytes <= maxBytes) {
          return {
            dataUrl: candidate,
            byteSize: candidateBytes,
            wasCompressed: true,
          }
        }
      }
    }

    // Extra downscale guard for extremely dense/noisy high-res images
    if (bestBytes > maxBytes) {
      const extraCaps = [720, 560].filter((cap) => cap < maxDimension)
      for (const cap of extraCaps) {
        const candidate = encodeCanvasJpeg(canvas, decoded, cap, 0.48)
        if (!candidate) continue
        const candidateBytes = getDataUrlByteSize(candidate)
        if (candidateBytes < bestBytes) {
          bestDataUrl = candidate
          bestBytes = candidateBytes
        }
        if (candidateBytes <= maxBytes) {
          return {
            dataUrl: candidate,
            byteSize: candidateBytes,
            wasCompressed: true,
          }
        }
      }
    }

    if (!bestDataUrl) {
      return {
        dataUrl: originalDataUrl,
        byteSize: originalBytes,
        wasCompressed: false,
      }
    }

    if (withinDimension && originalBytes <= bestBytes) {
      return {
        dataUrl: originalDataUrl,
        byteSize: originalBytes,
        wasCompressed: false,
      }
    }

    return {
      dataUrl: bestDataUrl,
      byteSize: bestBytes,
      wasCompressed: true,
    }
  } finally {
    decoded.dispose()
  }
}
