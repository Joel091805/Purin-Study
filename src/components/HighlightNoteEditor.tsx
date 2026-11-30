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

  // Pointer + Touch drag-selection state refs for smooth mouse + touch multi-word sweep
  const canvasRef = useRef<HTMLDivElement | null>(null)
  const activeTouchIdRef = useRef<number | null>(null)
  const pointerInitiatedTouchRef = useRef<boolean>(false)
  const dragStartIdxRef = useRef<number | null>(null)
  const dragCurrentIdxRef = useRef<number | null>(null)
  const dragTargetStateRef = useRef<boolean>(true)
  const didDragRangeRef = useRef<boolean>(false)
  const dragBaseSetRef = useRef<Set<number>>(new Set())
  const handledPointerToggleRef = useRef<boolean>(false)
  const clearClickGuardTimerRef = useRef<number | null>(null)

  const tokens = useMemo(() => tokenizeHighlightText(rawText), [rawText])

  const finishDrag = () => {
    const hadActiveDrag =
      dragStartIdxRef.current !== null || activeTouchIdRef.current !== null
    if (!hadActiveDrag) return
    activeTouchIdRef.current = null
    pointerInitiatedTouchRef.current = false
    dragStartIdxRef.current = null
    dragCurrentIdxRef.current = null
    if (clearClickGuardTimerRef.current !== null) {
      window.clearTimeout(clearClickGuardTimerRef.current)
    }
    clearClickGuardTimerRef.current = window.setTimeout(() => {
      didDragRangeRef.current = false
      handledPointerToggleRef.current = false
      clearClickGuardTimerRef.current = null
    }, 120)
  }

  // End drag cleanly on global pointerup / touchend / touchcancel.
  // Intentionally do NOT abort an active touch sweep on pointercancel (iOS Safari fires it ~10px into a finger slide).
  useEffect(() => {
    const handleGlobalPointerUp = (event: PointerEvent) => {
      if (event.pointerType === 'touch' && activeTouchIdRef.current !== null) {
        finishDrag()
        return
      }
      if (activeTouchIdRef.current === null) {
        finishDrag()
      }
    }

    const handleGlobalTouchEndOrCancel = (event: TouchEvent) => {
      const trackedId = activeTouchIdRef.current
      if (trackedId === null) return
      for (let i = 0; i < event.changedTouches.length; i++) {
        if (event.changedTouches[i].identifier === trackedId) {
          finishDrag()
          return
        }
      }
    }

    window.addEventListener('pointerup', handleGlobalPointerUp)
    window.addEventListener('touchend', handleGlobalTouchEndOrCancel)
    window.addEventListener('touchcancel', handleGlobalTouchEndOrCancel)
    return () => {
      window.removeEventListener('pointerup', handleGlobalPointerUp)
      window.removeEventListener('touchend', handleGlobalTouchEndOrCancel)
      window.removeEventListener('touchcancel', handleGlobalTouchEndOrCancel)
      if (clearClickGuardTimerRef.current !== null) {
        window.clearTimeout(clearClickGuardTimerRef.current)
        clearClickGuardTimerRef.current = null
      }
    }
  }, [])

  // Belt-and-suspenders non-passive touchmove scroll lock while a finger sweep is active on iOS Safari
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const preventScrollDuringSweep = (event: TouchEvent) => {
      if (activeTouchIdRef.current !== null && event.cancelable) {
        event.preventDefault()
      }
    }
    canvas.addEventListener('touchmove', preventScrollDuringSweep, {
      passive: false,
    })
    return () => {
      canvas.removeEventListener('touchmove', preventScrollDuringSweep)
    }
  }, [rawText])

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

  const resolveTokenIndexAtPoint = (
    clientX: number,
    clientY: number,
  ): number | null => {
    const canvas = canvasRef.current
    if (!canvas) return null

    const el = document.elementFromPoint(clientX, clientY)
    const directTokenEl = el?.closest('[data-token-idx]')
    if (directTokenEl && canvas.contains(directTokenEl)) {
      const attr = directTokenEl.getAttribute('data-token-idx')
      if (attr !== null) {
        const idx = Number(attr)
        if (!Number.isNaN(idx)) return idx
      }
    }

    // Fallback when finger/cursor is over inter-word space or line gap:
    // find nearest [data-token-idx] inside .highlight-token-canvas within ±16px vertical row bounds
    const tokenNodes = canvas.querySelectorAll<HTMLElement>('[data-token-idx]')
    let bestInRowIdx: number | null = null
    let bestInRowHoriz = Number.POSITIVE_INFINITY
    let bestNearIdx: number | null = null
    let bestNearVert = Number.POSITIVE_INFINITY
    let bestNearHoriz = Number.POSITIVE_INFINITY

    for (let i = 0; i < tokenNodes.length; i++) {
      const node = tokenNodes[i]
      const rect = node.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) continue
      if (clientY < rect.top - 16 || clientY > rect.bottom + 16) continue

      const attr = node.getAttribute('data-token-idx')
      if (attr === null) continue
      const idx = Number(attr)
      if (Number.isNaN(idx)) continue

      const vertDist =
        clientY < rect.top
          ? rect.top - clientY
          : clientY > rect.bottom
            ? clientY - rect.bottom
            : 0
      const horizDist =
        clientX < rect.left
          ? rect.left - clientX
          : clientX > rect.right
            ? clientX - rect.right
            : 0

      if (vertDist === 0) {
        if (horizDist < bestInRowHoriz) {
          bestInRowHoriz = horizDist
          bestInRowIdx = idx
        }
      } else if (
        vertDist < bestNearVert - 2 ||
        (Math.abs(vertDist - bestNearVert) <= 2 && horizDist < bestNearHoriz)
      ) {
        bestNearVert = vertDist
        bestNearHoriz = horizDist
        bestNearIdx = idx
      }
    }

    return bestInRowIdx !== null ? bestInRowIdx : bestNearIdx
  }

  const beginDragAt = (wordIndex: number) => {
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

  const extendDragToPoint = (clientX: number, clientY: number) => {
    const startIdx = dragStartIdxRef.current
    if (startIdx === null) return

    const resolvedIdx = resolveTokenIndexAtPoint(clientX, clientY)
    if (resolvedIdx === null || resolvedIdx === dragCurrentIdxRef.current) {
      return
    }

    didDragRangeRef.current = true
    dragCurrentIdxRef.current = resolvedIdx

    const rangeStart = Math.min(startIdx, resolvedIdx)
    const rangeEnd = Math.max(startIdx, resolvedIdx)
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

  const handleWordPointerDown = (
    event: React.PointerEvent<HTMLSpanElement>,
    wordIndex: number,
  ) => {
    // Always release implicit pointer capture so iOS Safari never locks moves onto word #1
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId)
      } catch {
        // Ignore capture release errors
      }
    }

    if (event.button !== 0 && event.pointerType === 'mouse') return
    if (activeTouchIdRef.current !== null) return

    if (event.pointerType !== 'touch') {
      event.preventDefault()
    }
    pointerInitiatedTouchRef.current = event.pointerType === 'touch'
    beginDragAt(wordIndex)
  }

  const handleCanvasPointerMove = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (dragStartIdxRef.current === null) return
    if (event.pointerType === 'touch' && activeTouchIdRef.current !== null) {
      return
    }
    extendDragToPoint(event.clientX, event.clientY)
  }

  const handleCanvasTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    if (activeTouchIdRef.current !== null) return
    const touch = event.changedTouches[0] ?? event.touches[0]
    if (!touch) return

    // If pointerdown already initiated this touch on the same tick, claim the touch id without double-toggling
    if (dragStartIdxRef.current !== null && pointerInitiatedTouchRef.current) {
      activeTouchIdRef.current = touch.identifier
      pointerInitiatedTouchRef.current = false
      return
    }

    const targetEl = (event.target as Element | null)?.closest(
      '[data-token-idx]',
    )
    let startIdx: number | null = null
    if (targetEl && canvasRef.current?.contains(targetEl)) {
      const attr = targetEl.getAttribute('data-token-idx')
      if (attr !== null) {
        const parsed = Number(attr)
        if (!Number.isNaN(parsed)) startIdx = parsed
      }
    }
    if (startIdx === null) {
      startIdx = resolveTokenIndexAtPoint(touch.clientX, touch.clientY)
    }
    if (startIdx === null) return

    activeTouchIdRef.current = touch.identifier
    pointerInitiatedTouchRef.current = false
    beginDragAt(startIdx)
  }

  const handleCanvasTouchMove = (event: React.TouchEvent<HTMLDivElement>) => {
    const trackedId = activeTouchIdRef.current
    if (trackedId === null || dragStartIdxRef.current === null) return

    let activeTouch: React.Touch | null = null
    for (let i = 0; i < event.touches.length; i++) {
      if (event.touches[i].identifier === trackedId) {
        activeTouch = event.touches[i]
        break
      }
    }
    if (!activeTouch) return

    extendDragToPoint(activeTouch.clientX, activeTouch.clientY)
  }

  const handleCanvasTouchEndOrCancel = (
    event: React.TouchEvent<HTMLDivElement>,
  ) => {
    const trackedId = activeTouchIdRef.current
    if (trackedId === null) return
    for (let i = 0; i < event.changedTouches.length; i++) {
      if (event.changedTouches[i].identifier === trackedId) {
        finishDrag()
        return
      }
    }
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
            ref={canvasRef}
            className={`highlight-token-canvas highlight-editor-surface${
              canvasOnly ? ' highlight-token-canvas--inline' : ''
            }`}
            data-mode={mode}
            role="region"
            aria-label="Interactive word highlighter"
            onPointerMove={handleCanvasPointerMove}
            onTouchStart={handleCanvasTouchStart}
            onTouchMove={handleCanvasTouchMove}
            onTouchEnd={handleCanvasTouchEndOrCancel}
            onTouchCancel={handleCanvasTouchEndOrCancel}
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
