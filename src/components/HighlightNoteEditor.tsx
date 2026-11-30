import { useEffect, useMemo, useRef, useState } from 'react'
import type { Concept } from '../db/schema'
import { addConceptsBulk, type NewConceptDraft } from '../db/dexie'
import {
  buildCombinedClozeSentence,
  buildHighlightedPhrases,
  canBridgeHighlightTokens,
  parseInitialCloze,
  tokenizeHighlightText,
  type HighlightedPhrase,
  type SingleCardClozeOutput,
} from '../engine/clozeHighlighter'
import { CheckIcon, PlusIcon, TrashIcon } from '../assets/purin'

export type {
  HighlightToken,
  HighlightedPhrase,
  SingleCardClozeOutput,
} from '../engine/clozeHighlighter'

const NOTES_EXAMPLE = `Photosynthesis takes place in the chloroplasts of plant cells. Chlorophyll absorbs sunlight to convert carbon dioxide and water into glucose and oxygen. The light-dependent reactions occur in the thylakoid membranes, while the Calvin cycle takes place in the stroma.`

interface HighlightNoteEditorProps {
  mode: 'notes' | 'single_card' | 'answer'
  deckId?: string
  initialText?: string
  placeholder?: string
  externalAnswerHeader?: boolean
  canvasOnly?: boolean
  clearHighlightsSignal?: number
  onRequestEditText?: () => void
  onClozeChange?: (output: SingleCardClozeOutput) => void
  onCardsCreated?: (created: Concept[]) => void
}

export function HighlightNoteEditor({
  mode,
  deckId,
  initialText = '',
  placeholder,
  externalAnswerHeader = false,
  canvasOnly = false,
  clearHighlightsSignal = 0,
  onRequestEditText,
  onClozeChange,
  onCardsCreated,
}: HighlightNoteEditorProps) {
  const initialParsed = useMemo(() => parseInitialCloze(initialText), [initialText])

  const [rawText, setRawText] = useState<string>(initialParsed.rawText)
  const [highlightedWords, setHighlightedWords] = useState<Set<number>>(
    () => new Set(initialParsed.highlightedWordIndices),
  )
  const [creating, setCreating] = useState(false)

  // Pointer drag-selection state refs for smooth mouse + touch multi-word sweep
  const dragStartIdxRef = useRef<number | null>(null)
  const dragCurrentIdxRef = useRef<number | null>(null)
  const dragTargetStateRef = useRef<boolean>(true)
  const didDragRangeRef = useRef<boolean>(false)
  const dragBaseSetRef = useRef<Set<number>>(new Set())
  const handledPointerToggleRef = useRef<boolean>(false)

  const tokens = useMemo(() => tokenizeHighlightText(rawText), [rawText])

  // End drag cleanly on global pointerup / pointercancel while keeping didDragRangeRef for that tick
  useEffect(() => {
    const endDrag = () => {
      if (dragStartIdxRef.current === null) return
      dragStartIdxRef.current = null
      dragCurrentIdxRef.current = null
      window.setTimeout(() => {
        didDragRangeRef.current = false
        handledPointerToggleRef.current = false
      }, 0)
    }
    window.addEventListener('pointerup', endDrag)
    window.addEventListener('pointercancel', endDrag)
    return () => {
      window.removeEventListener('pointerup', endDrag)
      window.removeEventListener('pointercancel', endDrag)
    }
  }, [])

  // Compute merged contiguous highlighted phrases
  const highlightedPhrases = useMemo<HighlightedPhrase[]>(
    () => buildHighlightedPhrases(rawText, tokens, highlightedWords),
    [highlightedWords, rawText, tokens],
  )

  // Build single-card combined clozeSentence when in 'single_card' or 'answer' mode
  const combinedSingleCloze = useMemo(
    () => buildCombinedClozeSentence(rawText, highlightedPhrases, mode),
    [highlightedPhrases, mode, rawText],
  )

  const lastClearSignalRef = useRef(clearHighlightsSignal)

  useEffect(() => {
    if (clearHighlightsSignal !== lastClearSignalRef.current) {
      lastClearSignalRef.current = clearHighlightsSignal
      setHighlightedWords(new Set())
    }
  }, [clearHighlightsSignal])

  // Notify parent whenever highlights or text change
  useEffect(() => {
    if (!onClozeChange) return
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
    onClozeChange,
    rawText,
  ])

  const handleTextChange = (nextText: string) => {
    setRawText(nextText)
    // Reset highlight indices when underlying text changes to keep spans accurate
    setHighlightedWords(new Set())
  }

  const handleWordPointerDown = (
    event: React.PointerEvent<HTMLSpanElement>,
    wordIndex: number,
  ) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    event.preventDefault()

    const alreadyHighlighted = highlightedWords.has(wordIndex)
    const targetState = !alreadyHighlighted

    dragStartIdxRef.current = wordIndex
    dragCurrentIdxRef.current = wordIndex
    dragTargetStateRef.current = targetState
    didDragRangeRef.current = false
    handledPointerToggleRef.current = true
    dragBaseSetRef.current = new Set(highlightedWords)

    const next = new Set(highlightedWords)
    if (targetState) {
      next.add(wordIndex)
    } else {
      next.delete(wordIndex)
    }
    setHighlightedWords(next)
  }

  const handleCanvasPointerMove = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    const startIdx = dragStartIdxRef.current
    if (startIdx === null) return

    const el = document.elementFromPoint(event.clientX, event.clientY)
    const tokenEl = el?.closest('[data-token-idx]')
    if (!tokenEl) return

    const attr = tokenEl.getAttribute('data-token-idx')
    if (attr === null) return
    const hoverIdx = Number(attr)
    if (Number.isNaN(hoverIdx) || hoverIdx === dragCurrentIdxRef.current) return

    didDragRangeRef.current = true
    dragCurrentIdxRef.current = hoverIdx

    const rangeStart = Math.min(startIdx, hoverIdx)
    const rangeEnd = Math.max(startIdx, hoverIdx)
    const next = new Set(dragBaseSetRef.current)
    for (let idx = rangeStart; idx <= rangeEnd; idx++) {
      if (dragTargetStateRef.current) {
        next.add(idx)
      } else {
        next.delete(idx)
      }
    }
    setHighlightedWords(next)
  }

  const handleWordClick = (wordIndex: number) => {
    if (didDragRangeRef.current || handledPointerToggleRef.current) {
      return
    }
    setHighlightedWords((prev) => {
      const next = new Set(prev)
      if (next.has(wordIndex)) next.delete(wordIndex)
      else next.add(wordIndex)
      return next
    })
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
    if (!tok || tok.isWord || tok.isNewline || !canBridgeHighlightTokens(tok.text)) {
      return false
    }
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
      {/* Source Text Input (hidden in canvasOnly mode so only 1 unified Answer box exists) */}
      {!canvasOnly && (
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
      )}

      {/* Interactive Custard Highlighter Canvas */}
      {rawText.trim().length > 0 && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-2)',
          }}
        >
          {!externalAnswerHeader && (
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
            className={`highlight-token-canvas highlight-editor-surface${
              canvasOnly ? ' highlight-token-canvas--inline' : ''
            }`}
            data-mode={mode}
            role="region"
            aria-label="Interactive word highlighter"
            onPointerMove={handleCanvasPointerMove}
            onDoubleClick={
              canvasOnly && onRequestEditText
                ? () => onRequestEditText()
                : undefined
            }
          >
            {tokens.map((tok, idx) => {
              if (tok.isNewline) {
                return <br key={tok.index} />
              }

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
                  data-token-idx={wordIdx}
                  aria-pressed={isHighlighted}
                  className={`highlight-word highlight-token${
                    isHighlighted
                      ? ' highlight-word--active highlight-token--highlighted'
                      : ''
                  }`}
                  data-highlighted={isHighlighted ? 'true' : 'false'}
                  onPointerDown={(e) => handleWordPointerDown(e, wordIdx)}
                  onClick={() => handleWordClick(wordIdx)}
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

          {/* Highlighted Phrases Pills (hidden when parent provides external header & live preview) */}
          {highlightedPhrases.length > 0 && !externalAnswerHeader && (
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

      {/* Notes Mode: Live Preview + Create X Cards CTA (standalone only, hidden in canvasOnly mode) */}
      {mode === 'notes' && !canvasOnly && (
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
