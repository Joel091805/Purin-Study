export interface DocumentSection {
  sectionLabel: string
  text: string
}

export interface SemanticChunk {
  id: string
  index: number
  sectionLabel: string
  /** Chunk text prefixed with the 2-line Source / Section context header */
  content: string
  /** Approximate token count (~4 chars/token) */
  estimatedTokens: number
  /** True when the entire document fit inside the single-pass threshold */
  isSinglePass: boolean
}

// Single-pass ceiling & macro-batch sizing for fast, resilient Gemini Free-Tier
// extraction: target 4,500 chars with a 5,500-char hard ceiling so every part
// finishes swiftly well under the 45-second per-attempt timeout.
export const MACRO_BATCH_TARGET_CHARS = 4_500
export const MACRO_BATCH_MAX_CHARS = 5_500
export const SINGLE_PASS_MAX_CHARS = MACRO_BATCH_MAX_CHARS

const CHAPTER_HEADING_PATTERN =
  /^(?:\[Section:|#{1,3}\s+|(?:chapter|part|unit|module|lesson|section)\s+[\divxlcdm]+)\b/i

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4))
}

function splitLongText(
  text: string,
  targetChars: number,
  maxChars: number,
): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim()
  if (normalized.length <= maxChars) {
    return normalized ? [normalized] : []
  }

  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)

  const parts: string[] = []
  let current = ''

  const flush = () => {
    if (current.trim()) {
      parts.push(current.trim())
      current = ''
    }
  }

  for (const para of paragraphs) {
    if (para.length > maxChars) {
      flush()
      // Fall back to sentence boundaries, then hard slices if needed
      const sentences = para.split(/(?<=[.!?])\s+/)
      let sentenceBuf = ''
      for (const sentence of sentences) {
        if (sentence.length > maxChars) {
          if (sentenceBuf.trim()) {
            parts.push(sentenceBuf.trim())
            sentenceBuf = ''
          }
          for (let offset = 0; offset < sentence.length; offset += targetChars) {
            parts.push(sentence.slice(offset, offset + targetChars).trim())
          }
          continue
        }
        if (
          sentenceBuf &&
          (sentenceBuf.length + 1 + sentence.length > maxChars ||
            sentenceBuf.length >= targetChars)
        ) {
          parts.push(sentenceBuf.trim())
          sentenceBuf = sentence
        } else {
          sentenceBuf = sentenceBuf ? `${sentenceBuf} ${sentence}` : sentence
        }
      }
      if (sentenceBuf.trim()) {
        parts.push(sentenceBuf.trim())
      }
      continue
    }

    const projectedLen =
      current.length === 0 ? para.length : current.length + 2 + para.length
    const isChapterBoundary =
      current.length >= Math.floor(targetChars * 0.6) &&
      CHAPTER_HEADING_PATTERN.test(para)

    if (
      current &&
      (projectedLen > maxChars ||
        current.length >= targetChars ||
        isChapterBoundary)
    ) {
      flush()
      current = para
    } else {
      current = current ? `${current}\n\n${para}` : para
    }
  }

  flush()
  return parts
}

function formatSectionRange(labels: string[]): string {
  const unique = Array.from(new Set(labels.filter(Boolean)))
  if (unique.length === 0) return 'Document'
  if (unique.length === 1) return unique[0]
  return `${unique[0]} – ${unique[unique.length - 1]}`
}

/**
 * Chapter-aware macro-batching:
 * - Documents with `<= 5,500` combined characters fit cleanly into 1 single pass
 *   with inline `[Section: <sectionLabel>]` markers.
 * - Larger documents are partitioned into balanced macro-batches targeting
 *   `4,500` characters (`5,500`-character hard ceiling), splitting cleanly at
 *   `[Section: ...]` / chapter / page boundaries so every AI extraction call
 *   stays fast and well within the 45-second per-attempt timeout.
 */
export function chunkDocumentSections(
  fileName: string,
  sections: DocumentSection[],
): SemanticChunk[] {
  const nonEmptySections = sections
    .map((s) => ({
      sectionLabel: s.sectionLabel.trim() || 'Document',
      text: s.text.replace(/\r\n/g, '\n').trim(),
    }))
    .filter((s) => s.text.length > 0)

  if (nonEmptySections.length === 0) return []

  const totalExtractedChars = nonEmptySections.reduce(
    (sum, s) => sum + s.text.length,
    0,
  )

  if (totalExtractedChars <= SINGLE_PASS_MAX_CHARS) {
    const sectionLabel = formatSectionRange(
      nonEmptySections.map((s) => s.sectionLabel),
    )
    const unifiedBody = nonEmptySections
      .map((s) => `[Section: ${s.sectionLabel}]\n${s.text}`)
      .join('\n\n')
    const header = `Source: ${fileName} | Section: ${sectionLabel}\nFull Document (Single Pass)`
    const content = `${header}\n\n${unifiedBody}`

    return [
      {
        id: 'chunk_1',
        index: 0,
        sectionLabel,
        content,
        estimatedTokens: estimateTokens(content),
        isSinglePass: true,
      },
    ]
  }

  const rawBuckets: Array<{ labels: string[]; body: string }> = []
  let activeLabels: string[] = []
  let activeBody = ''

  const flushBucket = () => {
    if (activeBody.trim()) {
      rawBuckets.push({
        labels: [...activeLabels],
        body: activeBody.trim(),
      })
      activeLabels = []
      activeBody = ''
    }
  }

  for (const section of nonEmptySections) {
    const taggedBlock = `[Section: ${section.sectionLabel}]\n${section.text}`

    if (taggedBlock.length > MACRO_BATCH_MAX_CHARS) {
      flushBucket()
      const slices = splitLongText(
        section.text,
        MACRO_BATCH_TARGET_CHARS,
        MACRO_BATCH_MAX_CHARS,
      )
      slices.forEach((slice, sliceIdx) => {
        const label =
          slices.length > 1
            ? `${section.sectionLabel} (Part ${sliceIdx + 1}/${slices.length})`
            : section.sectionLabel
        rawBuckets.push({
          labels: [label],
          body: `[Section: ${label}]\n${slice}`,
        })
      })
      continue
    }

    const projectedLen =
      activeBody.length === 0
        ? taggedBlock.length
        : activeBody.length + 2 + taggedBlock.length

    if (
      activeBody.length > 0 &&
      (projectedLen > MACRO_BATCH_MAX_CHARS ||
        activeBody.length >= MACRO_BATCH_TARGET_CHARS)
    ) {
      flushBucket()
    }

    activeLabels.push(section.sectionLabel)
    activeBody = activeBody ? `${activeBody}\n\n${taggedBlock}` : taggedBlock
  }

  flushBucket()

  const total = rawBuckets.length
  return rawBuckets.map((bucket, index) => {
    const sectionLabel = formatSectionRange(bucket.labels)
    const header = `Source: ${fileName} | Section: ${sectionLabel}\nPart ${index + 1} of ${total}`
    const content = `${header}\n\n${bucket.body}`
    return {
      id: `chunk_${index + 1}`,
      index,
      sectionLabel,
      content,
      estimatedTokens: estimateTokens(content),
      isSinglePass: total === 1,
    }
  })
}
