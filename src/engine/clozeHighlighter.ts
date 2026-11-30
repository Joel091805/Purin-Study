export interface HighlightToken {
  index: number
  wordIndex: number | null
  text: string
  isWord: boolean
  isNewline: boolean
  start: number
  end: number
}

export interface HighlightedPhrase {
  start: number
  end: number
  phrase: string
  clozeSentence: string
  questionPrompt: string
}

export interface SingleCardClozeOutput {
  rawText: string
  clozeSentence: string
  phrases: string[]
  wordCount?: number
}

const WORD_NEWLINE_OR_GAP_REGEX =
  /([\p{L}\p{N}][\p{L}\p{N}'’/-]*)|(\r?\n)|([^\p{L}\p{N}\r\n]+)/gu
const CLOZE_PARSE_REGEX = /\{\{c\d+::([^}]+)\}\}/g

export function tokenizeHighlightText(text: string): HighlightToken[] {
  const tokens: HighlightToken[] = []
  let wordCounter = 0
  let tokenCounter = 0

  for (const match of text.matchAll(WORD_NEWLINE_OR_GAP_REGEX)) {
    const start = match.index ?? 0
    const value = match[0]
    const isWord = Boolean(match[1])
    const isNewline = Boolean(match[2])
    tokens.push({
      index: tokenCounter++,
      wordIndex: isWord ? wordCounter++ : null,
      text: value,
      isWord,
      isNewline,
      start,
      end: start + value.length,
    })
  }
  return tokens
}

export function canBridgeHighlightTokens(gapText: string): boolean {
  // Merge adjacent highlighted words across spaces, commas, or inline connectors,
  // but never merge across newlines or sentence-ending punctuation.
  if (/[\r\n.!?]/.test(gapText)) return false
  return gapText.length <= 4
}

function extractContainingSentence(
  fullText: string,
  spanStart: number,
  spanEnd: number,
): { sentence: string; offsetStart: number } {
  let left = spanStart
  while (left > 0) {
    const ch = fullText[left - 1]
    if (ch === '\n' || ch === '\r' || ch === '.' || ch === '!' || ch === '?') {
      break
    }
    left--
  }
  while (left < spanStart && /\s/.test(fullText[left])) {
    left++
  }

  let right = spanEnd
  while (right < fullText.length) {
    const ch = fullText[right]
    if (ch === '\n' || ch === '\r') break
    right++
    if (ch === '.' || ch === '!' || ch === '?') break
  }

  const sentence = fullText.slice(left, right).trim()
  return { sentence, offsetStart: left }
}

export function parseInitialCloze(clozeText: string): {
  rawText: string
  highlightedWordIndices: Set<number>
} {
  if (!clozeText.trim()) {
    return { rawText: '', highlightedWordIndices: new Set() }
  }

  const spans: Array<{ start: number; end: number }> = []
  let raw = ''
  let lastIndex = 0

  for (const match of clozeText.matchAll(CLOZE_PARSE_REGEX)) {
    const matchStart = match.index ?? 0
    const inner = match[1] ?? ''
    raw += clozeText.slice(lastIndex, matchStart)
    const spanStart = raw.length
    raw += inner
    spans.push({ start: spanStart, end: raw.length })
    lastIndex = matchStart + match[0].length
  }
  raw += clozeText.slice(lastIndex)

  if (spans.length === 0) {
    return { rawText: clozeText, highlightedWordIndices: new Set() }
  }

  const tokens = tokenizeHighlightText(raw)
  const highlighted = new Set<number>()
  for (const token of tokens) {
    if (!token.isWord || token.wordIndex === null) continue
    const inside = spans.some(
      (span) => token.start >= span.start && token.end <= span.end,
    )
    if (inside) highlighted.add(token.wordIndex)
  }

  return { rawText: raw, highlightedWordIndices: highlighted }
}

export function buildHighlightedPhrases(
  rawText: string,
  tokens: HighlightToken[],
  highlightedWords: Set<number>,
): HighlightedPhrase[] {
  if (!rawText.trim() || highlightedWords.size === 0) return []

  const spans: Array<{ start: number; end: number }> = []
  let currentStart: number | null = null
  let currentEnd: number | null = null

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]
    if (tok.isWord && tok.wordIndex !== null) {
      if (highlightedWords.has(tok.wordIndex)) {
        if (currentStart === null) {
          currentStart = tok.start
        }
        currentEnd = tok.end
      } else if (currentStart !== null && currentEnd !== null) {
        spans.push({ start: currentStart, end: currentEnd })
        currentStart = null
        currentEnd = null
      }
    } else if (currentStart !== null && currentEnd !== null) {
      const nextWord = tokens[i + 1]
      const nextIsHighlighted =
        nextWord?.isWord &&
        nextWord.wordIndex !== null &&
        highlightedWords.has(nextWord.wordIndex)

      if (!nextIsHighlighted || !canBridgeHighlightTokens(tok.text)) {
        spans.push({ start: currentStart, end: currentEnd })
        currentStart = null
        currentEnd = null
      }
    }
  }

  if (currentStart !== null && currentEnd !== null) {
    spans.push({ start: currentStart, end: currentEnd })
  }

  return spans
    .map((span) => {
      const phrase = rawText.slice(span.start, span.end).trim()
      if (!phrase) return null
      const { sentence, offsetStart } = extractContainingSentence(
        rawText,
        span.start,
        span.end,
      )
      const relStart = Math.max(0, span.start - offsetStart)
      const relEnd = Math.min(sentence.length, span.end - offsetStart)
      const clozeSentence =
        sentence.slice(0, relStart) +
        `{{c1::${phrase}}}` +
        sentence.slice(relEnd)
      const questionPrompt =
        sentence.slice(0, relStart) + '______' + sentence.slice(relEnd)

      return {
        start: span.start,
        end: span.end,
        phrase,
        clozeSentence,
        questionPrompt,
      }
    })
    .filter((item): item is HighlightedPhrase => item !== null)
}

export function buildCombinedClozeSentence(
  rawText: string,
  highlightedPhrases: HighlightedPhrase[],
  mode: 'notes' | 'single_card' | 'answer',
): string {
  if (!rawText.trim()) return ''
  if (highlightedPhrases.length === 0) {
    return mode === 'answer' ? '' : rawText.trim()
  }

  let out = ''
  let cursor = 0
  for (const item of highlightedPhrases) {
    if (item.start < cursor) continue
    out += rawText.slice(cursor, item.start)
    out += `{{c1::${item.phrase}}}`
    cursor = item.end
  }
  out += rawText.slice(cursor)
  return out.trim()
}

export function applyTextareaRangeToCloze(
  rawText: string,
  existingCloze: string,
  selectionStart: number,
  selectionEnd: number,
): SingleCardClozeOutput | null {
  if (selectionEnd <= selectionStart) return null
  if (!rawText.slice(selectionStart, selectionEnd).trim()) return null

  const tokens = tokenizeHighlightText(rawText)
  const matchingWordIndices: number[] = []
  for (const tok of tokens) {
    if (
      tok.isWord &&
      tok.wordIndex !== null &&
      tok.end > selectionStart &&
      tok.start < selectionEnd
    ) {
      matchingWordIndices.push(tok.wordIndex)
    }
  }
  if (matchingWordIndices.length === 0) return null

  const parsedExisting = existingCloze.trim()
    ? parseInitialCloze(existingCloze)
    : null
  const nextSet =
    parsedExisting && parsedExisting.rawText.trim() === rawText.trim()
      ? new Set(parsedExisting.highlightedWordIndices)
      : new Set<number>()

  for (const idx of matchingWordIndices) {
    nextSet.add(idx)
  }

  const phrases = buildHighlightedPhrases(rawText, tokens, nextSet)
  const clozeSentence = buildCombinedClozeSentence(rawText, phrases, 'answer')

  return {
    rawText: rawText.trim(),
    clozeSentence,
    phrases: phrases.map((p) => p.phrase),
    wordCount: nextSet.size,
  }
}
