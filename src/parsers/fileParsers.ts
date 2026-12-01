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

export const MAX_UPLOAD_FILE_BYTES = 25 * 1024 * 1024 // 25 MB hard upload cap
export const MAX_PPTX_SLIDES = 300
export const MAX_PPTX_EXTRACTED_CHARS = 10_000_000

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

interface RowRun {
  startX: number
  endX: number
  items: PositionedTextItem[]
}

interface SegmentedRow {
  y: number
  items: PositionedTextItem[]
  runs: RowRun[]
}

const PDF_CACHE_VERSION_PREFIX = 'pdf-col-v4:'

function computeMedian(values: number[], fallback: number): number {
  if (values.length === 0) return fallback
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2
}

function computePercentile(
  values: number[],
  ratio: number,
  fallback: number,
): number {
  if (values.length === 0) return fallback
  const sorted = [...values].sort((a, b) => a - b)
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor((sorted.length - 1) * ratio)),
  )
  return sorted[idx]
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
    let bestDiff = Infinity
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const diff = Math.abs(rows[i].y - item.y)
      if (diff <= lineTolerance && diff < bestDiff) {
        targetRow = rows[i]
        bestDiff = diff
      }
      if (rows[i].y - item.y > lineTolerance * 2.2) {
        break
      }
    }
    if (targetRow) {
      const count = targetRow.items.length
      targetRow.y = (targetRow.y * count + item.y) / (count + 1)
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

function estimateItemBounds(
  item: PositionedTextItem,
  medianHeight: number,
): { startX: number; endX: number } {
  const raw = item.str
  const charHeight = item.height > 0 ? item.height : medianHeight
  const totalWidth =
    item.width > 0
      ? item.width
      : Math.max(2, raw.length * charHeight * 0.45)

  if (raw.length === 0) {
    return { startX: item.x, endX: item.x }
  }

  // Trim leading/trailing whitespace width so padded spaces in pdfjs items never eat into narrow column gutters
  const leadingSpaces = raw.length - raw.trimStart().length
  const trailingSpaces = raw.length - raw.trimEnd().length
  const avgCharW = totalWidth / raw.length
  const spaceW = Math.min(charHeight * 0.32, avgCharW)

  const startX = item.x + leadingSpaces * spaceW
  const endX = Math.max(
    startX + 1,
    item.x + totalWidth - trailingSpaces * spaceW,
  )
  return { startX, endX }
}

function segmentRowIntoRuns(
  row: TextRow,
  pageWidth: number,
  medianHeight: number,
): SegmentedRow {
  const runs: RowRun[] = []
  const widthScale = Math.max(1, pageWidth / 612)
  const scaledCap = Math.max(14, pageWidth * 0.023)

  for (const item of row.items) {
    const { startX, endX } = estimateItemBounds(item, medianHeight)
    const itemHeight = item.height > 0 ? item.height : medianHeight
    // Merge adjacent words on the same baseline only across normal inter-word spaces;
    // split any wider gap (such as a 16px-28px column gutter) into separate RowRun segments.
    const maxWordMergeGap = Math.max(
      10 * widthScale,
      Math.min(scaledCap, itemHeight * 1.25),
    )

    const prevRun = runs[runs.length - 1]
    if (prevRun && startX - prevRun.endX <= maxWordMergeGap) {
      prevRun.items.push(item)
      if (endX > prevRun.endX) prevRun.endX = endX
    } else {
      runs.push({
        startX,
        endX,
        items: [item],
      })
    }
  }
  return { y: row.y, items: row.items, runs }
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

interface DetectedColumnGutter {
  gutterX: number
  leftColAnchorX: number
  rightColAnchorX: number
}

function detectTwoColumnGutter(
  rows: SegmentedRow[],
  pageWidth: number,
  minGutterWidth: number,
  lineTolerance: number,
): DetectedColumnGutter | null {
  const minCenterX = pageWidth * 0.34
  const maxCenterX = pageWidth * 0.66
  const candidateSet = new Set<number>()

  // Collect exact midpoints of genuine multi-run horizontal gaps in the central band
  for (const row of rows) {
    if (row.runs.length < 2) continue
    for (let i = 0; i < row.runs.length - 1; i += 1) {
      const leftRun = row.runs[i]
      const rightRun = row.runs[i + 1]
      const gap = rightRun.startX - leftRun.endX
      if (gap < minGutterWidth) continue
      const mid = (leftRun.endX + rightRun.startX) / 2
      if (mid >= minCenterX && mid <= maxCenterX) {
        candidateSet.add(Math.round(mid))
      }
    }
  }

  // Add fine 4px scan candidates for staggered two-column rows or narrow 16px-28px gutters
  for (let x = Math.round(pageWidth * 0.36); x <= Math.round(pageWidth * 0.64); x += 4) {
    candidateSet.add(x)
  }

  let bestScore = -Infinity
  let bestResult: DetectedColumnGutter | null = null

  for (const candidateX of candidateSet) {
    let splitRows = 0
    let leftOnlyRows = 0
    let rightOnlyRows = 0
    let crossingRows = 0
    let leftMaxY = -Infinity
    let leftMinY = Infinity
    let rightMaxY = -Infinity
    let rightMinY = Infinity
    const leftStarts: number[] = []
    const leftEnds: number[] = []
    const rightStarts: number[] = []

    for (const row of rows) {
      if (row.runs.length === 0) continue

      // Check for a genuine gap between consecutive runs around candidateX
      let splitIndex = -1
      for (let i = 0; i < row.runs.length - 1; i += 1) {
        const leftRun = row.runs[i]
        const rightRun = row.runs[i + 1]
        const gap = rightRun.startX - leftRun.endX
        if (
          gap >= minGutterWidth &&
          leftRun.endX <= candidateX + 10 &&
          rightRun.startX >= candidateX - 10
        ) {
          splitIndex = i
          break
        }
      }

      if (splitIndex >= 0) {
        const firstLeft = row.runs[0]
        const lastLeft = row.runs[splitIndex]
        const firstRight = row.runs[splitIndex + 1]
        splitRows += 1
        leftStarts.push(firstLeft.startX)
        leftEnds.push(lastLeft.endX)
        rightStarts.push(firstRight.startX)
        if (row.y > leftMaxY) leftMaxY = row.y
        if (row.y < leftMinY) leftMinY = row.y
        if (row.y > rightMaxY) rightMaxY = row.y
        if (row.y < rightMinY) rightMinY = row.y
        continue
      }

      const hasCrossingRun = row.runs.some(
        (run) =>
          run.startX < candidateX - 8 &&
          run.endX > candidateX + Math.max(16, minGutterWidth),
      )
      if (hasCrossingRun) {
        crossingRows += 1
        continue
      }

      const allLeft = row.runs.every((run) => run.endX <= candidateX + 8)
      const allRight = row.runs.every((run) => run.startX >= candidateX - 8)

      if (allLeft) {
        leftOnlyRows += 1
        leftStarts.push(row.runs[0].startX)
        leftEnds.push(row.runs[row.runs.length - 1].endX)
        if (row.y > leftMaxY) leftMaxY = row.y
        if (row.y < leftMinY) leftMinY = row.y
      } else if (allRight) {
        rightOnlyRows += 1
        rightStarts.push(row.runs[0].startX)
        if (row.y > rightMaxY) rightMaxY = row.y
        if (row.y < rightMinY) rightMinY = row.y
      } else {
        crossingRows += 1
      }
    }

    const totalLeft = splitRows + leftOnlyRows
    const totalRight = splitRows + rightOnlyRows
    const hasVerticalOverlap =
      Math.min(leftMaxY, rightMaxY) >=
      Math.max(leftMinY, rightMinY) - lineTolerance

    const leftEdge85 = computePercentile(leftEnds, 0.85, candidateX)
    const rightEdge15 = computePercentile(rightStarts, 0.15, candidateX)
    const hasConsistentGutterBand =
      rightEdge15 - leftEdge85 >= Math.max(12, minGutterWidth * 0.85)

    const qualifies =
      totalLeft >= 3 &&
      totalRight >= 3 &&
      hasVerticalOverlap &&
      (splitRows >= 3 ||
        (splitRows >= 1 &&
          leftOnlyRows >= 2 &&
          rightOnlyRows >= 2 &&
          crossingRows <= Math.max(2, Math.floor(rows.length * 0.25))) ||
        (leftOnlyRows >= 3 &&
          rightOnlyRows >= 3 &&
          hasConsistentGutterBand &&
          crossingRows <= Math.max(2, Math.floor(rows.length * 0.2))))

    if (!qualifies) continue

    const score =
      splitRows * 12 +
      Math.min(totalLeft, totalRight) * 3 -
      crossingRows * 5 -
      Math.abs(candidateX - pageWidth * 0.5) * 0.02

    if (score > bestScore) {
      bestScore = score
      const leftColAnchorX = computePercentile(leftStarts, 0.08, 0)
      const rightColAnchorX = Math.max(
        candidateX - 6,
        computePercentile(rightStarts, 0.05, candidateX),
      )
      bestResult = {
        gutterX: candidateX,
        leftColAnchorX,
        rightColAnchorX,
      }
    }
  }

  return bestResult
}

function isFullWidthSegmentedRow(
  row: SegmentedRow,
  pageWidth: number,
  gutter: DetectedColumnGutter,
): boolean {
  if (row.runs.length === 0) return false
  const deepRightThreshold = Math.max(
    gutter.rightColAnchorX + 24,
    pageWidth * 0.6,
  )

  for (const run of row.runs) {
    // Genuine full-width prose or banner spanning from left column deeply into right column
    if (run.startX < gutter.gutterX - 10 && run.endX > deepRightThreshold) {
      return true
    }
    // Centered single-run heading straddling the column gutter
    if (
      row.runs.length === 1 &&
      run.startX > gutter.leftColAnchorX + pageWidth * 0.1 &&
      run.startX < gutter.gutterX &&
      run.endX > gutter.gutterX + 16 &&
      run.endX < pageWidth * 0.9
    ) {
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
  const medianHeight = computeMedian(
    positioned.map((item) => item.height).filter((h) => h > 0),
    10,
  )
  const lineTolerance = Math.min(8, Math.max(2.5, medianHeight * 0.48))
  const minGutterWidth = Math.max(14, pageWidth * 0.022)

  // 1. Group text items on the same horizontal baseline first
  const allRows = groupItemsIntoRows(positioned, lineTolerance)
  // 2. Merge adjacent word items into unbroken horizontal runs separated by gaps wider than normal inter-word spacing
  const segmentedRows = allRows.map((row) =>
    segmentRowIntoRuns(row, pageWidth, medianHeight),
  )

  // 3. Detect a genuine central vertical gutter dynamically (supporting narrow 16px-28px gutters)
  const gutter = detectTwoColumnGutter(
    segmentedRows,
    pageWidth,
    minGutterWidth,
    lineTolerance,
  )

  if (!gutter) {
    return allRows.map((row) => joinRowItems(row.items)).filter(Boolean)
  }

  // 4. Two-column layout: emit full-width headers/banners intact, and within each
  //    vertical band emit complete left-column lines top-to-bottom followed by
  //    complete right-column lines top-to-bottom without ever severing a continuous run.
  const orderedLines: string[] = []
  let bandLeftLines: string[] = []
  let bandRightLines: string[] = []

  const flushBand = () => {
    if (bandLeftLines.length > 0) {
      orderedLines.push(...bandLeftLines)
      bandLeftLines = []
    }
    if (bandRightLines.length > 0) {
      orderedLines.push(...bandRightLines)
      bandRightLines = []
    }
  }

  const rightRunMinX = Math.max(
    gutter.leftColAnchorX + pageWidth * 0.22,
    Math.min(gutter.gutterX - 4, gutter.rightColAnchorX - 10),
  )

  for (const row of segmentedRows) {
    if (isFullWidthSegmentedRow(row, pageWidth, gutter)) {
      flushBand()
      const line = joinRowItems(row.items)
      if (line) orderedLines.push(line)
      continue
    }

    const leftRowItems: PositionedTextItem[] = []
    const rightRowItems: PositionedTextItem[] = []

    for (const run of row.runs) {
      if (run.startX >= rightRunMinX) {
        rightRowItems.push(...run.items)
      } else {
        leftRowItems.push(...run.items)
      }
    }

    if (leftRowItems.length > 0) {
      const leftLine = joinRowItems(leftRowItems)
      if (leftLine) bandLeftLines.push(leftLine)
    }
    if (rightRowItems.length > 0) {
      const rightLine = joinRowItems(rightRowItems)
      if (rightLine) bandRightLines.push(rightLine)
    }
  }

  flushBand()
  return orderedLines
}

async function parsePdfSections(buffer: ArrayBuffer): Promise<DocumentSection[]> {
  // Pass a copy of Uint8Array so pdfjs worker transfer never detaches the caller's ArrayBuffer
  const data = new Uint8Array(buffer.slice(0))
  const pdfInitParams: NonNullable<Parameters<typeof getDocument>[0]> & {
    isEvalSupported: boolean
  } = {
    data,
    isEvalSupported: false,
  }
  const loadingTask = getDocument(pdfInitParams)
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

  if (slideEntries.length > MAX_PPTX_SLIDES) {
    throw new Error(
      `This presentation has ${slideEntries.length} slides, exceeding the ${MAX_PPTX_SLIDES}-slide safety limit. Split it into smaller decks and try again.`,
    )
  }

  const parser = new DOMParser()
  const sections: DocumentSection[] = []
  let totalExtractedChars = 0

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
      totalExtractedChars += slideText.length
      if (totalExtractedChars > MAX_PPTX_EXTRACTED_CHARS) {
        throw new Error(
          'This presentation exceeds the 10,000,000-character safety limit. Split it into smaller files and try again.',
        )
      }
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
  if (file.size > MAX_UPLOAD_FILE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1)
    throw new Error(
      `This file is ${sizeMb} MB, which exceeds the 25 MB upload safety limit. Split or compress the file and try again.`,
    )
  }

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
