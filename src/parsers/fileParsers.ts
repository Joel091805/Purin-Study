import JSZip from 'jszip'
import mammoth from 'mammoth'
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { DocumentSection } from './chunker'
import {
  computeSha256Hex,
  getCachedDocument,
  saveCachedDocument,
} from './documentHash'

// Bundle pdfjs-dist worker locally via Vite asset URL so PDF parsing works 100% offline in the PWA.
GlobalWorkerOptions.workerSrc = pdfWorkerUrl

export interface ParsedImagePayload {
  mimeType: 'image/jpeg'
  /** Raw base64 data (without data URL prefix) for @google/genai inlineData */
  base64Data: string
  /** Data URL for UI thumbnail preview */
  dataUrl: string
  width: number
  height: number
}

export interface ParsedDocumentResult {
  sha256: string
  fileName: string
  mimeType: string
  sections: DocumentSection[]
  imagePayload?: ParsedImagePayload
  fromCache: boolean
}

export const SUPPORTED_UPLOAD_ACCEPT =
  '.pdf,.docx,.pptx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp'

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp'])
const TEXT_EXTENSIONS = new Set(['txt', 'md', 'csv'])
const MAX_IMAGE_DIMENSION = 1600
const JPEG_QUALITY = 0.85

function getExtension(fileName: string): string {
  const parts = fileName.toLowerCase().split('.')
  return parts.length > 1 ? parts[parts.length - 1] : ''
}

function isImageFile(file: File, ext: string): boolean {
  return file.type.startsWith('image/') || IMAGE_EXTENSIONS.has(ext)
}

interface PositionedTextItem {
  str: string
  x: number
  y: number
  width: number
  height: number
}

interface TextRow {
  y: number
  items: PositionedTextItem[]
}

const PDF_CACHE_VERSION_PREFIX = 'pdf-col-v2:'

function computeMedian(values: number[], fallback: number): number {
  if (values.length === 0) return fallback
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2
}

function groupItemsIntoRows(
  items: PositionedTextItem[],
  lineTolerance: number,
): TextRow[] {
  if (items.length === 0) return []
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > lineTolerance) return b.y - a.y
    return a.x - b.x
  })

  const rows: TextRow[] = []
  for (const item of sorted) {
    let targetRow: TextRow | null = null
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      if (Math.abs(rows[i].y - item.y) <= lineTolerance) {
        targetRow = rows[i]
        break
      }
      if (rows[i].y - item.y > lineTolerance * 2) {
        break
      }
    }
    if (targetRow) {
      targetRow.items.push(item)
    } else {
      rows.push({ y: item.y, items: [item] })
    }
  }

  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x)
  }
  rows.sort((a, b) => b.y - a.y)
  return rows
}

function joinRowItems(rowItems: PositionedTextItem[]): string {
  if (rowItems.length === 0) return ''
  let line = ''
  let prev: PositionedTextItem | null = null

  for (const item of rowItems) {
    const text = item.str
    if (!prev) {
      line = text
    } else {
      const alreadySpaced = line.endsWith(' ') || text.startsWith(' ')
      if (alreadySpaced) {
        line += text
      } else {
        const gap = item.x - (prev.x + prev.width)
        const minSpaceGap = prev.width > 0 ? Math.max(1.2, prev.height * 0.14) : 0
        line += gap > minSpaceGap ? ` ${text}` : text
      }
    }
    prev = item
  }

  return line.replace(/[ \t]+/g, ' ').trim()
}

function rowsToLines(items: PositionedTextItem[], lineTolerance: number): string[] {
  return groupItemsIntoRows(items, lineTolerance)
    .map((row) => joinRowItems(row.items))
    .filter(Boolean)
}

function isFullWidthRow(
  row: TextRow,
  pageWidth: number,
  splitX: number,
): boolean {
  if (row.items.length === 0) return false
  const leftSpanThreshold = pageWidth * 0.42
  const rightSpanThreshold = pageWidth * 0.56
  const maxWordGap = Math.max(14, pageWidth * 0.025)

  // A single text run spanning across the center gutter is full-width
  for (const item of row.items) {
    if (item.x < leftSpanThreshold && item.x + item.width > rightSpanThreshold) {
      return true
    }
    // Centered single-run header straddling the midpoint
    if (
      row.items.length === 1 &&
      item.x > pageWidth * 0.15 &&
      item.x < splitX &&
      item.x + item.width > pageWidth * 0.52 &&
      item.x + item.width < pageWidth * 0.85
    ) {
      return true
    }
  }

  const leftItems = row.items.filter((item) => item.x < splitX)
  const rightItems = row.items.filter((item) => item.x >= splitX)
  if (leftItems.length > 0 && rightItems.length > 0) {
    const lastLeft = leftItems[leftItems.length - 1]
    const firstRight = rightItems[0]
    const gutterGap = firstRight.x - (lastLeft.x + lastLeft.width)
    // Continuous prose crossing splitX with normal word spacing (no column gutter)
    if (gutterGap <= maxWordGap) {
      return true
    }
  }

  return false
}

function extractOrderedPdfPageLines(
  positioned: PositionedTextItem[],
  viewportWidth: number,
): string[] {
  if (positioned.length === 0) return []

  const maxRight = Math.max(...positioned.map((item) => item.x + item.width), 0)
  const pageWidth = viewportWidth > 0 ? viewportWidth : Math.max(612, maxRight)
  const splitX = pageWidth * 0.48
  const medianHeight = computeMedian(
    positioned.map((item) => item.height).filter((h) => h > 0),
    10,
  )
  const lineTolerance = Math.min(8, Math.max(2.5, medianHeight * 0.45))

  const allRows = groupItemsIntoRows(positioned, lineTolerance)
  const rowMeta = allRows.map((row) => ({
    row,
    fullWidth: isFullWidthRow(row, pageWidth, splitX),
  }))

  let leftRowCount = 0
  let rightRowCount = 0
  let leftMaxY = -Infinity
  let leftMinY = Infinity
  let rightMaxY = -Infinity
  let rightMinY = Infinity

  for (const { row, fullWidth } of rowMeta) {
    if (fullWidth) continue
    const hasLeft = row.items.some((item) => item.x < splitX)
    const hasRight = row.items.some((item) => item.x >= splitX)
    if (hasLeft) {
      leftRowCount += 1
      if (row.y > leftMaxY) leftMaxY = row.y
      if (row.y < leftMinY) leftMinY = row.y
    }
    if (hasRight) {
      rightRowCount += 1
      if (row.y > rightMaxY) rightMaxY = row.y
      if (row.y < rightMinY) rightMinY = row.y
    }
  }

  const hasVerticalOverlap =
    Math.min(leftMaxY, rightMaxY) >= Math.max(leftMinY, rightMinY) - lineTolerance
  const isTwoColumn = leftRowCount >= 3 && rightRowCount >= 3 && hasVerticalOverlap

  if (!isTwoColumn) {
    return allRows.map((row) => joinRowItems(row.items)).filter(Boolean)
  }

  // Two-column layout: emit full-width header/banner lines in place, and within
  // each vertical band emit the entire left column top-to-bottom followed by
  // the entire right column top-to-bottom.
  const orderedLines: string[] = []
  let bandLeftItems: PositionedTextItem[] = []
  let bandRightItems: PositionedTextItem[] = []

  const flushBand = () => {
    if (bandLeftItems.length > 0) {
      orderedLines.push(...rowsToLines(bandLeftItems, lineTolerance))
      bandLeftItems = []
    }
    if (bandRightItems.length > 0) {
      orderedLines.push(...rowsToLines(bandRightItems, lineTolerance))
      bandRightItems = []
    }
  }

  for (const { row, fullWidth } of rowMeta) {
    if (fullWidth) {
      flushBand()
      const line = joinRowItems(row.items)
      if (line) orderedLines.push(line)
      continue
    }

    for (const item of row.items) {
      if (item.x < splitX) {
        bandLeftItems.push(item)
      } else {
        bandRightItems.push(item)
      }
    }
  }

  flushBand()
  return orderedLines
}

async function parsePdfSections(buffer: ArrayBuffer): Promise<DocumentSection[]> {
  // Pass a copy of Uint8Array so pdfjs worker transfer never detaches the caller's ArrayBuffer
  const data = new Uint8Array(buffer.slice(0))
  const loadingTask = getDocument({ data })
  const pdf = await loadingTask.promise
  const sections: DocumentSection[] = []

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
      const page = await pdf.getPage(pageNum)
      const viewport = page.getViewport({ scale: 1.0 })
      const textContent = await page.getTextContent()
      const positioned: PositionedTextItem[] = []

      for (const item of textContent.items) {
        if (!('str' in item) || !item.str.trim()) continue
        const transform = Array.isArray(item.transform) ? item.transform : []
        if (transform.length < 6) continue

        const x = Number(transform[4]) || 0
        const y = Number(transform[5]) || 0
        const width =
          'width' in item && typeof item.width === 'number' && Number.isFinite(item.width)
            ? Math.max(0, item.width)
            : 0
        const rawHeight =
          'height' in item && typeof item.height === 'number' && Number.isFinite(item.height)
            ? Math.abs(item.height)
            : 0
        const height =
          rawHeight > 0
            ? rawHeight
            : Math.abs(Number(transform[3]) || Number(transform[0]) || 10)

        positioned.push({
          str: item.str,
          x,
          y,
          width,
          height,
        })
      }

      const lines = extractOrderedPdfPageLines(positioned, viewport.width)
      const pageText = lines.join('\n').trim()
      if (pageText) {
        sections.push({
          sectionLabel: `Page ${pageNum}`,
          text: pageText,
        })
      }
    }
  } finally {
    await loadingTask.destroy()
  }

  return sections
}

function splitPlainTextIntoSections(
  rawText: string,
  defaultLabel: string,
): DocumentSection[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim()
  if (!normalized) return []

  const blocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean)

  // Detect Markdown headings (# / ## / ###) or short heading-like lines
  const sections: DocumentSection[] = []
  let currentLabel = defaultLabel
  let currentBlocks: string[] = []

  const flush = () => {
    const joined = currentBlocks.join('\n\n').trim()
    if (joined) {
      sections.push({
        sectionLabel: currentLabel,
        text: joined,
      })
    }
    currentBlocks = []
  }

  for (const block of blocks) {
    const mdHeadingMatch = block.match(/^#{1,3}\s+(.+)$/)
    if (mdHeadingMatch) {
      flush()
      currentLabel = mdHeadingMatch[1].trim().slice(0, 64)
      continue
    }

    // Heuristic for DOCX headings: short single line without trailing period followed by content
    const isSingleShortLine =
      !block.includes('\n') &&
      block.length >= 3 &&
      block.length <= 72 &&
      !/[.?!;:,]$/.test(block) &&
      currentBlocks.length > 0

    if (isSingleShortLine) {
      flush()
      currentLabel = block
      continue
    }

    currentBlocks.push(block)
  }

  flush()

  if (sections.length === 0) {
    return [{ sectionLabel: defaultLabel, text: normalized }]
  }

  return sections
}

async function parseDocxSections(buffer: ArrayBuffer): Promise<DocumentSection[]> {
  const result = await mammoth.extractRawText({ arrayBuffer: buffer.slice(0) })
  const rawText = (result.value ?? '').trim()
  if (!rawText) return []
  return splitPlainTextIntoSections(rawText, 'Section 1')
}

async function parsePptxSections(buffer: ArrayBuffer): Promise<DocumentSection[]> {
  const zip = await JSZip.loadAsync(buffer)
  const slideEntries: Array<{ slideNum: number; path: string }> = []

  zip.forEach((relativePath) => {
    const match = relativePath.match(/^ppt\/slides\/slide(\d+)\.xml$/i)
    if (match) {
      slideEntries.push({
        slideNum: Number.parseInt(match[1], 10),
        path: relativePath,
      })
    }
  })

  slideEntries.sort((a, b) => a.slideNum - b.slideNum)

  const parser = new DOMParser()
  const sections: DocumentSection[] = []

  for (const entry of slideEntries) {
    const fileObj = zip.file(entry.path)
    if (!fileObj) continue
    const xmlStr = await fileObj.async('text')
    const xmlDoc = parser.parseFromString(xmlStr, 'application/xml')

    // Extract text runs grouped by DrawingML paragraphs (<a:p> -> <a:t>)
    const paragraphs = Array.from(xmlDoc.getElementsByTagName('a:p'))
    const lines: string[] = []

    if (paragraphs.length > 0) {
      for (const p of paragraphs) {
        const textNodes = Array.from(p.getElementsByTagName('a:t'))
        const line = textNodes
          .map((node) => node.textContent ?? '')
          .join('')
          .trim()
        if (line) lines.push(line)
      }
    } else {
      const textNodes = Array.from(xmlDoc.getElementsByTagName('a:t'))
      const fallback = textNodes
        .map((node) => node.textContent ?? '')
        .join(' ')
        .trim()
      if (fallback) lines.push(fallback)
    }

    const slideText = lines.join('\n').trim()
    if (slideText) {
      sections.push({
        sectionLabel: `Slide ${entry.slideNum}`,
        text: slideText,
      })
    }
  }

  return sections
}

async function downscaleImageToJpeg(file: File): Promise<ParsedImagePayload> {
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Could not decode image file'))
      el.src = objectUrl
    })

    const naturalW = img.naturalWidth || img.width
    const naturalH = img.naturalHeight || img.height
    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(naturalW, naturalH))
    const targetW = Math.max(1, Math.round(naturalW * scale))
    const targetH = Math.max(1, Math.round(naturalH * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable for image downscaling')
    }

    // Fill with warm cream/white background before drawing transparent PNGs to JPEG
    ctx.fillStyle = '#FFFDF7'
    ctx.fillRect(0, 0, targetW, targetH)
    ctx.drawImage(img, 0, 0, targetW, targetH)

    const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY)
    const commaIdx = dataUrl.indexOf(',')
    const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl

    return {
      mimeType: 'image/jpeg',
      base64Data,
      dataUrl,
      width: targetW,
      height: targetH,
    }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

/**
 * Parses any supported study file (PDF, DOCX, PPTX, TXT/MD/CSV, or Image)
 * completely client-side, with SHA-256 Dexie caching to skip repeat parsing.
 */
export async function parseUploadedFile(file: File): Promise<ParsedDocumentResult> {
  const buffer = await file.arrayBuffer()
  const sha256 = await computeSha256Hex(buffer)
  const ext = getExtension(file.name)
  const mimeType = file.type || (ext ? `application/${ext}` : 'application/octet-stream')
  const isPdf = ext === 'pdf' || mimeType === 'application/pdf'
  const cacheKey = isPdf ? `${PDF_CACHE_VERSION_PREFIX}${sha256}` : sha256
  const cached = await getCachedDocument(cacheKey)

  // Handle multimodal image uploads
  if (isImageFile(file, ext)) {
    const imagePayload = await downscaleImageToJpeg(file)
    const sections: DocumentSection[] = cached?.extractedSections ?? [
      {
        sectionLabel: 'Image Capture',
        text: `Multimodal image study source: ${file.name} (${imagePayload.width}×${imagePayload.height})`,
      },
    ]

    if (!cached) {
      await saveCachedDocument({
        sha256: cacheKey,
        fileName: file.name,
        mimeType: imagePayload.mimeType,
        extractedSections: sections,
        cachedAt: Date.now(),
      })
    }

    return {
      sha256,
      fileName: file.name,
      mimeType: imagePayload.mimeType,
      sections,
      imagePayload,
      fromCache: Boolean(cached),
    }
  }

  // Return immediately from local SHA-256 Dexie cache for repeat document imports
  if (cached && cached.extractedSections.length > 0) {
    return {
      sha256,
      fileName: file.name,
      mimeType: cached.mimeType || mimeType,
      sections: cached.extractedSections,
      fromCache: true,
    }
  }

  let sections: DocumentSection[]

  if (isPdf) {
    sections = await parsePdfSections(buffer)
  } else if (
    ext === 'docx' ||
    mimeType ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    sections = await parseDocxSections(buffer)
  } else if (
    ext === 'pptx' ||
    mimeType ===
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ) {
    sections = await parsePptxSections(buffer)
  } else if (TEXT_EXTENSIONS.has(ext) || mimeType.startsWith('text/')) {
    const raw = await file.text()
    sections = splitPlainTextIntoSections(
      raw,
      ext === 'csv' ? 'Table Data' : 'Document',
    )
  } else {
    throw new Error(
      `Unsupported file type ".${ext || 'unknown'}". Try PDF, DOCX, PPTX, TXT, MD, CSV, or an image.`,
    )
  }

  if (sections.length === 0) {
    throw new Error(
      'No readable text was found in this file. If it is a scanned PDF, try uploading a screenshot or photo of the page instead.',
    )
  }

  await saveCachedDocument({
    sha256: cacheKey,
    fileName: file.name,
    mimeType,
    extractedSections: sections,
    cachedAt: Date.now(),
  })

  return {
    sha256,
    fileName: file.name,
    mimeType,
    sections,
    fromCache: false,
  }
}
