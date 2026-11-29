import { useEffect, useImperativeHandle, useMemo, useRef, useState, type RefObject } from 'react'
import type { Concept } from '../db/schema'
import { addConceptsBulk, type NewConceptDraft } from '../db/dexie'
import { CheckIcon, PlusIcon, TrashIcon } from '../assets/purin'

export interface HighlightToken {
  index: number
  wordIndex: number | null
  text: string
  isWord: boolean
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

export interface TextareaSelectionRange {
  text: string
  start: number
  end: number
}

export interface HighlightNoteEditorHandle {
  toggleSelectionRange: (start: number, end: number) => void
}

const WORD_OR_GAP_REGEX =
  /([\p{L}\p{N}][\p{L}\p{N}'’/-]*)|([^\p{L}\p{N}]+)/gu
const CLOZE_PARSE_REGEX = /\{\{c\d+::([^}]+)\}\}/g

const NOTES_EXAMPLE = `Photosynthesis takes place in the chloroplasts of plant cells. Chlorophyll absorbs sunlight to convert carbon dioxide and water into glucose and oxygen. The light-dependent reactions occur in the thylakoid membranes, while the Calvin cycle takes place in the stroma.`

function tokenizeText(text: string): HighlightToken[] {
  const tokens: HighlightToken[] = []
  let wordCounter = 0
  let tokenCounter = 0

  for (const match of text.matchAll(WORD_OR_GAP_REGEX)) {
    const start = match.index ?? 0
    const value = match[0]
    const isWord = Boolean(match[1])
    tokens.push({
      index: tokenCounter++,
      wordIndex: isWord ? wordCounter++ : null,
      text: value,
      isWord,
      start,
      end: start + value.length,
    })
  }
  return tokens
}

function canBridgeTokens(gapText: string): boolean {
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

function parseInitialCloze(clozeText: string): {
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

  const tokens = tokenizeText(raw)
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

interface HighlightNoteEditorProps {
  mode: 'notes' | 'single_card' | 'answer'
  deckId?: string
  initialText?: string
  placeholder?: string
  externalAnswerHeader?: boolean
  clearHighlightsSignal?: number
  editorHandleRef?: RefObject<HighlightNoteEditorHandle | null>
  onSelectionChange?: (selection: TextareaSelectionRange | null) => void
  onClozeChange?: (output: SingleCardClozeOutput) => void
  onCardsCreated?: (created: Concept[]) => void
}

export function HighlightNoteEditor({
  mode,
  deckId,
  initialText = '',
  placeholder,
  externalAnswerHeader = false,
  clearHighlightsSignal = 0,
  editorHandleRef,
  onSelectionChange,
  onClozeChange,
  onCardsCreated,
}: HighlightNoteEditorProps) {
  const initialParsed = useMemo(() => parseInitialCloze(initialText), [initialText])

  const [rawText, setRawText] = useState<string>(initialParsed.rawText)
  const [highlightedWords, setHighlightedWords] = useState<Set<number>>(
    () => new Set(initialParsed.highlightedWordIndices),
  )
  const [creating, setCreating] = useState(false)

  // Drag-selection state refs for smooth desktop mouse drag + mobile tap
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const dragActiveRef = useRef(false)
  const dragStartWordRef = useRef<number | null>(null)
  const dragTargetHighlightRef = useRef(true)
  const dragBaseSetRef = useRef<Set<number>>(new Set())

  const tokens = useMemo(() => tokenizeText(rawText), [rawText])

  // End drag cleanly on global pointerup / pointercancel
  useEffect(() => {
    const endDrag = () => {
      dragActiveRef.current = false
      dragStartWordRef.current = null
    }
    window.addEventListener('pointerup', endDrag)
    window.addEventListener('pointercancel', endDrag)
    return () => {
      window.removeEventListener('pointerup', endDrag)
      window.removeEventListener('pointercancel', endDrag)
    }
  }, [])

  // Compute merged contiguous highlighted phrases
  const highlightedPhrases = useMemo<HighlightedPhrase[]>(() => {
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
        // Non-word gap: check if next word is highlighted and bridgeable
        const nextWord = tokens[i + 1]
        const nextIsHighlighted =
          nextWord?.isWord &&
          nextWord.wordIndex !== null &&
          highlightedWords.has(nextWord.wordIndex)

        if (!nextIsHighlighted || !canBridgeTokens(tok.text)) {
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
  }, [highlightedWords, rawText, tokens])

  // Build single-card combined clozeSentence when in 'single_card' or 'answer' mode
  const combinedSingleCloze = useMemo(() => {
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
  }, [highlightedPhrases, mode, rawText])

  const lastClearSignalRef = useRef(clearHighlightsSignal)

  useEffect(() => {
    if (clearHighlightsSignal !== lastClearSignalRef.current) {
      lastClearSignalRef.current = clearHighlightsSignal
      setHighlightedWords(new Set())
    }
  }, [clearHighlightsSignal])

  useImperativeHandle(
    editorHandleRef,
    () => ({
      toggleSelectionRange: (start: number, end: number) => {
        const matchingWordIndices: number[] = []
        for (const tok of tokens) {
          if (
            tok.isWord &&
            tok.wordIndex !== null &&
            tok.end > start &&
            tok.start < end
          ) {
            matchingWordIndices.push(tok.wordIndex)
          }
        }

        if (matchingWordIndices.length > 0) {
          setHighlightedWords((prev) => {
            const next = new Set(prev)
            const allHighlighted = matchingWordIndices.every((idx) =>
              next.has(idx),
            )
            for (const idx of matchingWordIndices) {
              if (allHighlighted) {
                next.delete(idx)
              } else {
                next.add(idx)
              }
            }
            return next
          })
        }

        const el = textareaRef.current
        if (el) {
          const collapsePos = Math.min(end, el.value.length)
          try {
            el.setSelectionRange(collapsePos, collapsePos)
          } catch {
            // Ignore selection collapse restrictions
          }
        }
      },
    }),
    [tokens],
  )

  // Notify parent in single_card / answer mode
  useEffect(() => {
    if ((mode !== 'single_card' && mode !== 'answer') || !onClozeChange) return
    onClozeChange({
      rawText: rawText.trim(),
      clozeSentence: combinedSingleCloze,
      phrases: highlightedPhrases.map((p) => p.phrase),
      wordCount: highlightedWords.size,
    })
  }, [
    combinedSingleCloze,
    highlightedPhrases,
    highlightedWords.size,
    mode,
    onClozeChange,
    rawText,
  ])

  const handleTextChange = (nextText: string) => {
    setRawText(nextText)
    // Reset highlight indices when underlying text changes to keep spans accurate
    setHighlightedWords(new Set())
    onSelectionChange?.(null)
  }

  const reportTextareaSelection = () => {
    if (!onSelectionChange) return
    const el = textareaRef.current
    if (!el) {
      onSelectionChange(null)
      return
    }
    const start = el.selectionStart ?? 0
    const end = el.selectionEnd ?? 0
    if (end <= start) {
      onSelectionChange(null)
      return
    }
    const selected = rawText.slice(start, end)
    const trimmed = selected.trim()
    if (!trimmed) {
      onSelectionChange(null)
      return
    }
    const hasOverlappingWord = tokens.some(
      (tok) =>
        tok.isWord &&
        tok.wordIndex !== null &&
        tok.end > start &&
        tok.start < end,
    )
    if (!hasOverlappingWord) {
      onSelectionChange(null)
      return
    }
    onSelectionChange({ text: trimmed, start, end })
  }

  const handleWordPointerDown = (
    event: React.PointerEvent,
    wordIndex: number,
  ) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    event.preventDefault()

    const alreadyHighlighted = highlightedWords.has(wordIndex)
    const targetHighlight = !alreadyHighlighted

    dragActiveRef.current = true
    dragStartWordRef.current = wordIndex
    dragTargetHighlightRef.current = targetHighlight
    dragBaseSetRef.current = new Set(highlightedWords)

    const next = new Set(highlightedWords)
    if (targetHighlight) {
      next.add(wordIndex)
    } else {
      next.delete(wordIndex)
    }
    setHighlightedWords(next)
  }

  const handleWordPointerEnter = (wordIndex: number) => {
    if (!dragActiveRef.current || dragStartWordRef.current === null) return
    const start = Math.min(dragStartWordRef.current, wordIndex)
    const end = Math.max(dragStartWordRef.current, wordIndex)

    const next = new Set(dragBaseSetRef.current)
    for (let idx = start; idx <= end; idx++) {
      if (dragTargetHighlightRef.current) {
        next.add(idx)
      } else {
        next.delete(idx)
      }
    }
    setHighlightedWords(next)
  }

  const handleCreateCardsFromHighlights = async () => {
    if (
      mode !== 'notes' ||
      !deckId ||
      highlightedPhrases.length === 0 ||
      creating
    ) {
      return
    }
    setCreating(true)
    try {
      const drafts: NewConceptDraft[] = highlightedPhrases.map((item) => ({
        deckId,
        coreTerm: item.phrase.slice(0, 60),
        questionPrompt: item.questionPrompt,
        idealAnswer: item.phrase,
        clozeSentence: item.clozeSentence,
        cardFormat: 'cloze',
      }))
      const created = await addConceptsBulk(drafts)
      setHighlightedWords(new Set())
      onCardsCreated?.(created)
    } finally {
      setCreating(false)
    }
  }

  const isTokenBridgedHighlight = (tokenIdx: number): boolean => {
    const tok = tokens[tokenIdx]
    if (!tok || tok.isWord || !canBridgeTokens(tok.text)) return false
    const prev = tokens[tokenIdx - 1]
    const next = tokens[tokenIdx + 1]
    return Boolean(
      prev?.isWord &&
        prev.wordIndex !== null &&
        highlightedWords.has(prev.wordIndex) &&
        next?.isWord &&
        next.wordIndex !== null &&
        highlightedWords.has(next.wordIndex),
    )
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-3)',
      }}
    >
      {/* Source Text Input */}
      <div>
        {!(mode === 'answer' && externalAnswerHeader) && (
          <div
            className={
              mode === 'answer' ? 'unified-card-section-header' : 'field-label'
            }
          >
            <label
              htmlFor={`highlight-source-${mode}`}
              className={mode === 'answer' ? 'unified-card-label' : undefined}
            >
              {mode === 'notes'
                ? 'Paste or type study notes'
                : mode === 'answer'
                  ? 'Answer'
                  : 'Sentence or passage to blank out'}
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              {mode === 'notes' && !rawText.trim() && (
                <button
                  type="button"
                  className="btn-stationery"
                  style={{
                    minHeight: '30px',
                    padding: '0 10px',
                    fontSize: 'var(--text-xs)',
                  }}
                  onClick={() => handleTextChange(NOTES_EXAMPLE)}
                >
                  Load Example
                </button>
              )}
              {highlightedWords.size > 0 && (
                <button
                  type="button"
                  className="btn-stationery"
                  style={{
                    minHeight: '30px',
                    padding: '0 10px',
                    fontSize: 'var(--text-xs)',
                  }}
                  onClick={() => setHighlightedWords(new Set())}
                >
                  <TrashIcon size={13} />
                  <span>Clear Highlights</span>
                </button>
              )}
            </div>
          </div>
        )}

        <textarea
          ref={textareaRef}
          id={`highlight-source-${mode}`}
          className={
            mode === 'answer' ? 'unified-card-textarea' : 'textarea-stationery'
          }
          style={
            mode === 'answer'
              ? undefined
              : {
                  minHeight: mode === 'notes' ? '120px' : '84px',
                }
          }
          value={rawText}
          onChange={(e) => handleTextChange(e.target.value)}
          onSelect={reportTextareaSelection}
          onMouseUp={reportTextareaSelection}
          onKeyUp={reportTextareaSelection}
          placeholder={
            placeholder ??
            (mode === 'notes'
              ? 'Paste a paragraph from your notes, then drag or tap words below to turn them into flashcards...'
              : mode === 'answer'
                ? 'Type or paste an answer...'
                : 'Type or paste a sentence, then drag or tap words below to blank them out...')
          }
        />
      </div>

      {/* Interactive Custard Highlighter Canvas */}
      {rawText.trim().length > 0 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-2)',
          }}
        >
          {!(mode === 'answer' && externalAnswerHeader) && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 'var(--space-2)',
              }}
            >
              <span
                style={{
                  fontFamily: 'var(--font-display)',
                  fontWeight: 800,
                  fontSize: 'var(--text-xs)',
                  color: 'var(--ink-secondary)',
                }}
              >
                {mode === 'answer'
                  ? 'Drag or tap key words to highlight the exact answer (optional)'
                  : 'Drag across or tap words to highlight answers'}
              </span>
              <span className="pill-caramel">
                {highlightedPhrases.length}{' '}
                {highlightedPhrases.length === 1 ? 'highlight' : 'highlights'}
              </span>
            </div>
          )}

          <div
            className="highlight-token-canvas highlight-editor-surface"
            data-mode={mode}
            role="region"
            aria-label="Interactive word highlighter"
          >
            {tokens.map((tok, idx) => {
              if (!tok.isWord || tok.wordIndex === null) {
                const bridged = isTokenBridgedHighlight(idx)
                return (
                  <span
                    key={tok.index}
                    className="highlight-bridge"
                    data-highlighted={bridged ? 'true' : 'false'}
                  >
                    {tok.text}
                  </span>
                )
              }

              const wordIdx = tok.wordIndex
              const isHighlighted = highlightedWords.has(wordIdx)
              return (
                <span
                  key={tok.index}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isHighlighted}
                  className="highlight-word highlight-token"
                  data-highlighted={isHighlighted ? 'true' : 'false'}
                  onPointerDown={(e) => handleWordPointerDown(e, wordIdx)}
                  onPointerEnter={() => handleWordPointerEnter(wordIdx)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setHighlightedWords((prev) => {
                        const next = new Set(prev)
                        if (next.has(wordIdx)) next.delete(wordIdx)
                        else next.add(wordIdx)
                        return next
                      })
                    }
                  }}
                >
                  {tok.text}
                </span>
              )
            })}
          </div>

          {/* Highlighted Phrases Pills (hidden in external-header answer mode where Study Preview renders) */}
          {highlightedPhrases.length > 0 &&
            !(mode === 'answer' && externalAnswerHeader) && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '6px',
                alignItems: 'center',
              }}
            >
              {highlightedPhrases.map((item, idx) => (
                <span key={`${item.start}_${idx}`} className="pill-cloze">
                  {item.phrase}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Notes Mode: Live Preview + Create X Cards CTA */}
      {mode === 'notes' && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-3)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 'var(--space-2)',
            }}
          >
            <span
              style={{
                fontSize: 'var(--text-xs)',
                color: 'var(--ink-secondary)',
              }}
            >
              Each highlighted phrase creates one Fill-the-Blanks card.
            </span>

            <button
              type="button"
              className="btn-pudding"
              disabled={highlightedPhrases.length === 0 || creating || !deckId}
              onClick={() => void handleCreateCardsFromHighlights()}
            >
              <PlusIcon size={18} />
              <span>
                Create {highlightedPhrases.length}{' '}
                {highlightedPhrases.length === 1 ? 'Card' : 'Cards'} from
                Highlights
              </span>
            </button>
          </div>

          {highlightedPhrases.length > 0 && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-2)',
              }}
            >
              {highlightedPhrases.slice(0, 6).map((item, idx) => (
                <div
                  key={`${item.start}_${idx}`}
                  className="card-list-row"
                  style={{ flexDirection: 'column', gap: '4px' }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-2)',
                    }}
                  >
                    <span className="pill-sky">Fill Blanks</span>
                    <span
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontWeight: 800,
                        fontSize: 'var(--text-xs)',
                        color: 'var(--state-matcha)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <CheckIcon size={13} />
                      <span>{item.phrase}</span>
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: 'var(--text-xs)',
                      color: 'var(--ink-secondary)',
                      lineHeight: 'var(--leading-snug)',
                    }}
                  >
                    {item.questionPrompt}
                  </div>
                </div>
              ))}
              {highlightedPhrases.length > 6 && (
                <span
                  style={{
                    fontSize: 'var(--text-xs)',
                    color: 'var(--ink-muted)',
                  }}
                >
                  + {highlightedPhrases.length - 6} more highlighted cards ready
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
