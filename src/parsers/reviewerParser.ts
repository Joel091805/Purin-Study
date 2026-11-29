import type { ExtractedConceptDraft } from '../ai/conceptExtractor'
import { filterCleanStudyTags } from '../engine/testModes'
import type { DocumentSection } from './chunker'

const CHAPTER_HEADING_RE =
  /^(?:#{1,3}\s*)?(chapter|unit|module|lesson|part)\s+([0-9]+|[ivxlcdm]+)(?:\s*[:–—-]\s*(.+))?$/i

const SUBSECTION_PATTERNS: ReadonlyArray<{ pattern: RegExp; label: string }> = [
  {
    pattern:
      /^(?:(?:part|test|section)\s+)?(?:(?:[ivxlcdm]+|\d+|[a-z])[.)\s:-]+)?identification(?:\s*[:–—-].*|\s*\(.*\))?$/i,
    label: 'Identification',
  },
  {
    pattern:
      /^(?:(?:part|test|section)\s+)?(?:(?:[ivxlcdm]+|\d+|[a-z])[.)\s:-]+)?(?:modified\s+)?true\s*(?:or|\/|&)\s*false(?:\s*[:–—-].*|\s*\(.*\))?$/i,
    label: 'True or False',
  },
  {
    pattern:
      /^(?:(?:part|test|section)\s+)?(?:(?:[ivxlcdm]+|\d+|[a-z])[.)\s:-]+)?matching(?:\s+type)?(?:\s*[:–—-].*|\s*\(.*\))?$/i,
    label: 'Matching Type',
  },
  {
    pattern:
      /^(?:(?:part|test|section)\s+)?(?:(?:[ivxlcdm]+|\d+|[a-z])[.)\s:-]+)?enumeration(?:\s*[:–—-].*|\s*\(.*\))?$/i,
    label: 'Enumeration',
  },
  {
    pattern:
      /^(?:(?:part|test|section)\s+)?(?:(?:[ivxlcdm]+|\d+|[a-z])[.)\s:-]+)?multiple\s+choice(?:\s*[:–—-].*|\s*\(.*\))?$/i,
    label: 'Multiple Choice',
  },
  {
    pattern:
      /^(?:(?:part|test|section)\s+)?(?:(?:[ivxlcdm]+|\d+|[a-z])[.)\s:-]+)?fill\s+in\s+the\s+blanks?(?:\s*[:–—-].*|\s*\(.*\))?$/i,
    label: 'Fill in the Blanks',
  },
]

const PAGE_NOISE_RE =
  /^(?:page\s+\d+(?:\s*(?:of|\/)\s*\d+)?|[-–—]\s*\d+\s*[-–—]|\d+\s*\/\s*\d+|[-_=•*]{3,})$/i

// Matches `1. Crisostomo Ibarra`, `12) FALSE`, `1. W. Doña Victoria`
// Uses 1-3 digits so wrapped 4-digit years like `1887.` are never misread as item numbers.
const NUMBERED_ITEM_RE = /^(\d{1,3})[.)]\s+(.+)$/
// Require a colon after single-letter Q/A prefixes (`Q:`, `A:`, `Q1:`, `A1:`) so wrapped
// name initials like `A. Bonifacio` or `A. Luna` never falsely break an active Question block.
const QUESTION_LABEL_RE =
  /^(?:(?:\d{1,3}[.)]\s+)?)(?:question\s*[:.]|q\d*\s*:)\s*(.*)$/i
const ANSWER_LABEL_RE =
  /^(?:(?:\d{1,3}[.)]\s+)?)(?:answer\s*[:.]|ans\.?\s*:|a\d*\s*:)\s*(.*)$/i
const INLINE_QUESTION_RE = /^(.*?)\s+(?:question)\s*:\s*(.+)$/i
const INLINE_ANSWER_RE = /^(.*?)\s+(?:answer|ans)\s*:\s*(.+)$/i

const STRICT_TF_RE = /^(true|false)\.?$/i
const SHORT_TF_RE = /^(t|f)\.?$/i
const MODIFIED_TF_RE = /^(true|false)\s*(?:[:–—-]|[(])\s*(.+?)\)?$/i

function normalizeVerbatimLines(lines: string[]): string {
  return lines
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function toDisplayCaseIfAllCaps(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim()
  if (!cleaned) return ''
  const letters = cleaned.replace(/[^A-Za-z]/g, '')
  if (letters.length === 0 || letters !== letters.toUpperCase()) {
    return cleaned
  }
  return cleaned
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
}

function parseChapterHeading(line: string): string | null {
  const trimmed = line.trim()
  if (!trimmed || trimmed.length > 88) return null
  // Never misclassify lowercase wrapped continuation lines or sentence fragments
  if (/^[a-z]/.test(trimmed)) return null
  if (/[.?,;:]$/.test(trimmed)) return null

  const match = trimmed.match(CHAPTER_HEADING_RE)
  if (!match) return null

  const kindRaw = match[1]
  const numRaw = match[2]
  const subtitleRaw = match[3]?.trim() ?? ''

  // Avoid matching prose sentences like "Part 1 of the story" when not a heading
  if (/^part$/i.test(kindRaw) && /^(of|in|to|that|which|is|was)\b/i.test(subtitleRaw)) {
    return null
  }

  const kind = kindRaw.charAt(0).toUpperCase() + kindRaw.slice(1).toLowerCase()
  const num = /^\d+$/.test(numRaw) ? numRaw : numRaw.toUpperCase()
  if (!subtitleRaw) {
    return `${kind} ${num}`
  }

  const subtitle = toDisplayCaseIfAllCaps(subtitleRaw)
  // Keep chapter label crisp when combined with subsection badges
  return subtitle.length <= 36 ? `${kind} ${num}: ${subtitle}` : `${kind} ${num}`
}

function parseSubsectionHeading(line: string): string | null {
  const trimmed = line.trim()
  if (!trimmed || trimmed.length > 72) return null
  // Never misclassify lowercase wrapped words like "identification" or "enumeration" mid-sentence
  if (/^[a-z]/.test(trimmed)) return null
  if (/[.?,;:]$/.test(trimmed)) return null

  for (const { pattern, label } of SUBSECTION_PATTERNS) {
    if (pattern.test(trimmed)) {
      return label
    }
  }
  return null
}

function composeSectionLabel(
  activeChapter: string,
  activeSubsection: string,
  fallbackSection: string,
): string {
  if (activeChapter && activeSubsection) {
    return `${activeChapter} • ${activeSubsection}`
  }
  if (activeChapter) return activeChapter
  if (activeSubsection) return activeSubsection
  return fallbackSection || 'Reviewer'
}

function stripMatchingLetterPrefix(
  rawAnswer: string,
  activeSubsection: string,
): string {
  const trimmed = rawAnswer.trim()
  const match = trimmed.match(/^([A-Z]{1,2})([.)])\s+(.+)$/)
  if (!match) return trimmed

  const delimiter = match[2]
  const remainder = match[3].trim()
  if (!remainder) return trimmed

  // Inside a Matching Type section, always strip letter prefixes like `W. Doña Victoria` or `A. Elias`.
  if (activeSubsection === 'Matching Type') {
    return remainder
  }

  // Never strip initials in names like `J. P. Rizal` or `M. H. del Pilar`
  if (/^[A-Z]\.\s/.test(remainder)) {
    return trimmed
  }

  // Outside explicit Matching Type headings, strip `W. Doña Victoria` (2+ remaining words)
  // or `W) ...` while keeping single-initial names like `J. Rizal`.
  const wordCount = remainder.split(/\s+/).filter(Boolean).length
  if (delimiter === ')' || wordCount >= 2) {
    return remainder
  }

  return trimmed
}

function deriveCoreTerm(text: string, fallback: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim()
  if (!cleaned) return fallback
  if (cleaned.length <= 80) return cleaned
  const sliced = cleaned.slice(0, 77)
  const lastSpace = sliced.lastIndexOf(' ')
  return `${(lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trim()}...`
}

interface PendingBlock {
  mode: 'answer_then_question' | 'question_then_answer'
  answerLines: string[]
  questionLines: string[]
  readingField: 'answer' | 'question'
  sectionLabel: string
  activeChapter: string
  activeSubsection: string
}

function finalizePendingBlock(block: PendingBlock): ExtractedConceptDraft | null {
  const rawQuestion = normalizeVerbatimLines(block.questionLines)
  const rawAnswer = normalizeVerbatimLines(block.answerLines)
  if (!rawQuestion || !rawAnswer) return null

  // Save only clean study topic/chapter tags (never exam-section noise like "Identification" or "Matching Type")
  const tags = filterCleanStudyTags(
    block.activeChapter ? [block.activeChapter] : [],
  )
    .filter((t) => t.length <= 40)
    .slice(0, 4)

  const strictTf = rawAnswer.match(STRICT_TF_RE)
  const shortTf =
    block.activeSubsection === 'True or False'
      ? rawAnswer.match(SHORT_TF_RE)
      : null
  const modifiedTf =
    block.activeSubsection === 'True or False'
      ? rawAnswer.match(MODIFIED_TF_RE)
      : null

  if (strictTf || shortTf || modifiedTf) {
    const token = (strictTf?.[1] ?? shortTf?.[1] ?? modifiedTf?.[1] ?? '').toLowerCase()
    const isTrue = token === 'true' || token === 't'
    const correctionNote = modifiedTf?.[2]?.trim() ?? ''

    return {
      coreTerm: deriveCoreTerm(rawQuestion, isTrue ? 'True Statement' : 'False Statement'),
      sectionLabel: block.sectionLabel,
      questionPrompt: rawQuestion,
      idealAnswer: isTrue ? 'True' : 'False',
      isTrueAnswer: isTrue,
      clozeSentence: '',
      plausibleDistractors: [],
      remediationNote: correctionNote,
      cognitiveLevel: 'recall',
      cardFormat: 'true_false',
      tags,
    }
  }

  const cleanedAnswer = stripMatchingLetterPrefix(rawAnswer, block.activeSubsection)
  if (!cleanedAnswer) return null

  return {
    coreTerm: deriveCoreTerm(cleanedAnswer, 'Reviewer Item'),
    sectionLabel: block.sectionLabel,
    questionPrompt: rawQuestion,
    idealAnswer: cleanedAnswer,
    clozeSentence: '',
    plausibleDistractors: [],
    remediationNote: '',
    cognitiveLevel: 'recall',
    cardFormat: 'qa',
    tags,
  }
}

/**
 * Deterministically extracts pre-written reviewer items 100% word-for-word with
 * zero AI calls and zero paraphrasing.
 *
 * Supports:
 * - Active chapter/heading & subsection tracking (`Chapter 5 • Identification`)
 * - Numbered Answer + `Question:` blocks (Identification, Matching Type, Enumeration)
 * - Numbered `TRUE` / `FALSE` + `Question:` blocks → native `cardFormat: 'true_false'`
 * - Standard `Q:` / `A:` or `Question:` / `Answer:` blocks
 * - Soft PDF line-wrap normalization preserving every word intact
 */
export function parseVerbatimReviewer(
  sections: Array<Pick<DocumentSection, 'sectionLabel' | 'text'>>,
): ExtractedConceptDraft[] {
  const results: ExtractedConceptDraft[] = []
  let activeChapter = ''
  let activeSubsection = ''
  let currentFallbackSection = 'Reviewer'
  let pending: PendingBlock | null = null

  const flushPending = () => {
    if (!pending) return
    const draft = finalizePendingBlock(pending)
    if (draft) {
      results.push(draft)
    }
    pending = null
  }

  for (const section of sections) {
    currentFallbackSection = section.sectionLabel.trim() || currentFallbackSection
    const lines = section.text.replace(/\r\n/g, '\n').split('\n')

    for (const rawLine of lines) {
      const line = rawLine.trim()
      if (!line) continue
      if (PAGE_NOISE_RE.test(line)) continue

      // 1. Check for Chapter / Unit / Module heading
      const chapterHeading = parseChapterHeading(line)
      if (chapterHeading) {
        flushPending()
        activeChapter = chapterHeading
        activeSubsection = ''
        continue
      }

      // 2. Check for Subsection heading (Identification, True or False, Matching Type, Enumeration)
      const subsectionHeading = parseSubsectionHeading(line)
      if (subsectionHeading) {
        flushPending()
        activeSubsection = subsectionHeading
        continue
      }

      // 3. Check for explicit `Question:` / `Q:` line
      const qMatch = line.match(QUESTION_LABEL_RE)
      if (qMatch) {
        const qBody = qMatch[1].trim()

        // Inline `Question: ... Answer: ...` on one line
        const inlineAns = qBody.match(INLINE_ANSWER_RE)
        if (inlineAns) {
          flushPending()
          const sectionLabel = composeSectionLabel(
            activeChapter,
            activeSubsection,
            currentFallbackSection,
          )
          const draft = finalizePendingBlock({
            mode: 'question_then_answer',
            questionLines: [inlineAns[1].trim()],
            answerLines: [inlineAns[2].trim()],
            readingField: 'answer',
            sectionLabel,
            activeChapter,
            activeSubsection,
          })
          if (draft) results.push(draft)
          continue
        }

        // If we were collecting a numbered Answer block (e.g., `1. Crisostomo Ibarra` -> `Question: ...`),
        // attach this `Question:` directly to that pending block.
        if (
          pending &&
          pending.mode === 'answer_then_question' &&
          pending.readingField === 'answer' &&
          pending.answerLines.length > 0
        ) {
          pending.readingField = 'question'
          if (qBody) pending.questionLines.push(qBody)
          continue
        }

        // Otherwise start a new `Question:` -> `Answer:` block
        flushPending()
        pending = {
          mode: 'question_then_answer',
          questionLines: qBody ? [qBody] : [],
          answerLines: [],
          readingField: 'question',
          sectionLabel: composeSectionLabel(
            activeChapter,
            activeSubsection,
            currentFallbackSection,
          ),
          activeChapter,
          activeSubsection,
        }
        continue
      }

      // 4. Check for explicit `Answer:` / `A:` line
      const aMatch = line.match(ANSWER_LABEL_RE)
      if (aMatch) {
        const aBody = aMatch[1].trim()

        // Inline `Answer: ... Question: ...` on one line
        const inlineQ = aBody.match(INLINE_QUESTION_RE)
        if (inlineQ) {
          flushPending()
          const sectionLabel = composeSectionLabel(
            activeChapter,
            activeSubsection,
            currentFallbackSection,
          )
          const draft = finalizePendingBlock({
            mode: 'answer_then_question',
            answerLines: [inlineQ[1].trim()],
            questionLines: [inlineQ[2].trim()],
            readingField: 'question',
            sectionLabel,
            activeChapter,
            activeSubsection,
          })
          if (draft) results.push(draft)
          continue
        }

        if (
          pending &&
          pending.mode === 'question_then_answer' &&
          pending.questionLines.length > 0
        ) {
          pending.readingField = 'answer'
          if (aBody) pending.answerLines.push(aBody)
          continue
        }

        // Support `Answer:` before `Question:`
        flushPending()
        pending = {
          mode: 'answer_then_question',
          answerLines: aBody ? [aBody] : [],
          questionLines: [],
          readingField: 'answer',
          sectionLabel: composeSectionLabel(
            activeChapter,
            activeSubsection,
            currentFallbackSection,
          ),
          activeChapter,
          activeSubsection,
        }
        continue
      }

      // 5. Check for Numbered Answer line (`1. Crisostomo Ibarra`, `1. FALSE`, `1. W. Doña Victoria`)
      const numMatch = line.match(NUMBERED_ITEM_RE)
      if (numMatch) {
        const itemRest = numMatch[2].trim()

        // Check if `Question:` appears inline after the numbered answer
        const inlineQ = itemRest.match(INLINE_QUESTION_RE)
        if (inlineQ) {
          flushPending()
          pending = {
            mode: 'answer_then_question',
            answerLines: [inlineQ[1].trim()],
            questionLines: [inlineQ[2].trim()],
            readingField: 'question',
            sectionLabel: composeSectionLabel(
              activeChapter,
              activeSubsection,
              currentFallbackSection,
            ),
            activeChapter,
            activeSubsection,
          }
          continue
        }

        flushPending()
        pending = {
          mode: 'answer_then_question',
          answerLines: [itemRest],
          questionLines: [],
          readingField: 'answer',
          sectionLabel: composeSectionLabel(
            activeChapter,
            activeSubsection,
            currentFallbackSection,
          ),
          activeChapter,
          activeSubsection,
        }
        continue
      }

      // 6. Continuation line (soft PDF line-wrap inside the active question or answer)
      if (pending) {
        if (pending.readingField === 'question') {
          pending.questionLines.push(line)
        } else {
          pending.answerLines.push(line)
        }
      }
    }
  }

  flushPending()
  return results
}
