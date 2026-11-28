import { useEffect, useMemo, useRef, useState } from 'react'
import type { Concept, Deck } from '../db/schema'
import {
  formatGeminiError,
  gradeFeynmanTeachBack,
  hasApiKey,
  pickRelatedDeckConcepts,
  type FeynmanGradeResult,
} from '../ai'
import {
  playPaperFlip,
  playPuddingBreakTap,
  playStreakChime,
  triggerHaptic,
} from '../platform'
import {
  CheckIcon,
  CloseIcon,
  PeekingPurinHead,
  ResetIcon,
  SparklesIcon,
  StudyIcon,
  TeachBackIcon,
} from '../assets/purin'

interface FeynmanTeachBackModalProps {
  deck: Deck
  concepts: Concept[]
  initialConceptId?: string
  onClose: () => void
  onPracticeConcept?: (concept: Concept) => void
  onOpenAiSettings?: () => void
}

function getConceptLabel(concept: Concept): string {
  const core = concept.coreTerm.trim()
  if (core) return core
  const q = concept.questionPrompt.trim()
  return q.length > 64 ? `${q.slice(0, 61)}...` : q || 'Untitled Card'
}

export function FeynmanTeachBackModal({
  deck,
  concepts,
  initialConceptId,
  onClose,
  onPracticeConcept,
  onOpenAiSettings,
}: FeynmanTeachBackModalProps) {
  const initialIndex = useMemo(() => {
    if (!initialConceptId) return 0
    const found = concepts.findIndex((c) => c.id === initialConceptId)
    return found >= 0 ? found : 0
  }, [concepts, initialConceptId])

  const [selectedIndex, setSelectedIndex] = useState<number>(initialIndex)
  const [clusterMode, setClusterMode] = useState(false)
  const [explanation, setExplanation] = useState('')
  const [showReference, setShowReference] = useState(false)
  const [grading, setGrading] = useState(false)
  const [result, setResult] = useState<FeynmanGradeResult | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const abortRef = useRef<AbortController | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  const safeIndex =
    concepts.length > 0 ? Math.min(selectedIndex, concepts.length - 1) : 0
  const primaryConcept = concepts[safeIndex] ?? null

  const activeConcepts = useMemo(() => {
    if (!primaryConcept) return []
    if (!clusterMode || concepts.length < 2) return [primaryConcept]
    return pickRelatedDeckConcepts(primaryConcept, concepts, 2)
  }, [clusterMode, concepts, primaryConcept])

  const apiKeyConfigured = hasApiKey()

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        abortRef.current?.abort()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      abortRef.current?.abort()
    }
  }, [onClose])

  const resetForConceptChange = (nextIndex: number) => {
    abortRef.current?.abort()
    setSelectedIndex(nextIndex)
    setExplanation('')
    setShowReference(false)
    setResult(null)
    setErrorMsg(null)
    setGrading(false)
    playPaperFlip()
  }

  const handlePrevConcept = () => {
    if (concepts.length <= 1) return
    const next = (safeIndex - 1 + concepts.length) % concepts.length
    resetForConceptChange(next)
  }

  const handleNextConcept = () => {
    if (concepts.length <= 1) return
    const next = (safeIndex + 1) % concepts.length
    resetForConceptChange(next)
  }

  const handleGrade = async () => {
    if (!primaryConcept || grading) return
    if (!hasApiKey()) {
      setErrorMsg(
        'Add your free Google AI Studio key in AI Key settings to grade Teach-Back explanations.',
      )
      return
    }
    if (explanation.trim().length < 10) {
      setErrorMsg(
        'Write at least a couple of sentences explaining the concept in your own words.',
      )
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setGrading(true)
    setErrorMsg(null)
    try {
      const graded = await gradeFeynmanTeachBack(
        {
          concepts: activeConcepts,
          explanation,
          deckTitle: deck.title,
        },
        controller.signal,
      )
      setResult(graded)
      if (graded.score >= 70) {
        playStreakChime(3)
        triggerHaptic('success')
      } else {
        playPuddingBreakTap()
        triggerHaptic('warning')
      }
    } catch (err) {
      if (controller.signal.aborted) return
      setErrorMsg(formatGeminiError(err))
    } finally {
      if (!controller.signal.aborted) {
        setGrading(false)
      }
    }
  }

  const wordCount = useMemo(() => {
    const trimmed = explanation.trim()
    if (!trimmed) return 0
    return trimmed.split(/\s+/).filter(Boolean).length
  }, [explanation])

  const scoreTone =
    result && result.score >= 80
      ? 'pill-matcha'
      : result && result.score >= 55
        ? 'pill-caramel'
        : 'pill-apricot'

  const purinExpression = grading
    ? 'focused'
    : result
      ? result.score >= 75
        ? 'celebrate'
        : 'pudding-break'
      : 'focused'

  return (
    <div
      className="modal-backdrop quiz-settings-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feynman-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          abortRef.current?.abort()
          onClose()
        }
      }}
    >
      <div className="card-stationery feynman-modal-sheet anim-pop-in">
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-2)',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <span className="pill-caramel" style={{ padding: '6px 9px' }}>
              <TeachBackIcon size={17} />
            </span>
            <div style={{ minWidth: 0 }}>
              <h2
                id="feynman-modal-title"
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 900,
                  fontSize: 'var(--text-xl)',
                  lineHeight: 1.2,
                }}
              >
                Feynman Teach-Back
              </h2>
              <p
                style={{
                  margin: '2px 0 0',
                  fontSize: 'var(--text-xs)',
                  color: 'var(--ink-secondary)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {deck.title} — explain it like you&apos;re teaching a classmate
              </p>
            </div>
          </div>

          <button
            type="button"
            className="btn-icon"
            onClick={() => {
              abortRef.current?.abort()
              onClose()
            }}
            aria-label="Close Feynman Teach-Back"
          >
            <CloseIcon />
          </button>
        </div>

        {concepts.length === 0 || !primaryConcept ? (
          <div
            className="surface-panel"
            style={{ padding: 'var(--space-5)', textAlign: 'center' }}
          >
            <p style={{ margin: 0, color: 'var(--ink-secondary)', fontSize: 'var(--text-sm)' }}>
              Add at least one card to this deck before launching Teach-Back mode.
            </p>
          </div>
        ) : (
          <>
            {/* Concept Picker & Scope Controls */}
            <div
              className="surface-panel"
              style={{
                padding: 'var(--space-3) var(--space-4)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-3)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 'var(--space-2)',
                }}
              >
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                  <span className="pill-caramel">
                    Card {safeIndex + 1} / {concepts.length}
                  </span>
                  {concepts.length >= 2 && (
                    <button
                      type="button"
                      className="btn-stationery"
                      style={{ minHeight: '30px', padding: '0 10px', fontSize: '0.72rem' }}
                      aria-pressed={clusterMode}
                      onClick={() => {
                        setClusterMode((prev) => !prev)
                        setResult(null)
                        setErrorMsg(null)
                      }}
                    >
                      {clusterMode
                        ? `Cluster (${activeConcepts.length} related)`
                        : 'Single Concept'}
                    </button>
                  )}
                </div>

                {concepts.length > 1 && (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <button
                      type="button"
                      className="btn-stationery"
                      style={{ minHeight: '32px', padding: '0 10px', fontSize: 'var(--text-xs)' }}
                      onClick={handlePrevConcept}
                      disabled={grading}
                    >
                      ← Prev
                    </button>
                    <button
                      type="button"
                      className="btn-stationery"
                      style={{ minHeight: '32px', padding: '0 10px', fontSize: 'var(--text-xs)' }}
                      onClick={handleNextConcept}
                      disabled={grading}
                    >
                      Next →
                    </button>
                  </div>
                )}
              </div>

              {concepts.length > 1 && (
                <select
                  className="input-stationery"
                  style={{
                    padding: '8px 12px',
                    fontSize: 'var(--text-sm)',
                    fontWeight: 600,
                  }}
                  aria-label="Choose a concept to teach back"
                  value={safeIndex}
                  disabled={grading}
                  onChange={(e) => resetForConceptChange(Number(e.target.value))}
                >
                  {concepts.map((c, idx) => (
                    <option key={c.id} value={idx}>
                      {idx + 1}. {getConceptLabel(c)}
                    </option>
                  ))}
                </select>
              )}

              {/* Target Concept Prompt(s) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {activeConcepts.map((c, idx) => (
                  <div
                    key={c.id}
                    style={{
                      padding: 'var(--space-3)',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: 'var(--surface-elevated)',
                      border: '1.5px solid var(--border-caramel)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 'var(--space-2)',
                        marginBottom: '4px',
                      }}
                    >
                      <span
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontWeight: 900,
                          fontSize: 'var(--text-sm)',
                          color: 'var(--ink-primary)',
                        }}
                      >
                        {activeConcepts.length > 1 ? `${idx + 1}. ` : ''}
                        {c.coreTerm.trim() || 'Target Concept'}
                      </span>
                      {c.lapses > 0 && (
                        <span className="pill-apricot" style={{ fontSize: '0.68rem' }}>
                          {c.lapses} {c.lapses === 1 ? 'lapse' : 'lapses'}
                        </span>
                      )}
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: 'var(--text-sm)',
                        color: 'var(--ink-secondary)',
                        lineHeight: 'var(--leading-snug)',
                      }}
                    >
                      {c.questionPrompt}
                    </p>
                    {showReference && (
                      <div
                        style={{
                          marginTop: '8px',
                          paddingTop: '8px',
                          borderTop: '1px dashed var(--border-caramel)',
                          fontSize: 'var(--text-xs)',
                          color: 'var(--ink-primary)',
                          lineHeight: 'var(--leading-relaxed)',
                        }}
                      >
                        <strong>Reference:</strong> {c.idealAnswer}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Missing API Key Banner */}
            {!apiKeyConfigured && (
              <div className="ai-key-notice-banner" role="status">
                <div style={{ fontSize: 'var(--text-xs)', lineHeight: 1.45, flex: '1 1 200px' }}>
                  <strong style={{ fontFamily: 'var(--font-display)' }}>
                    Free-tier Google AI Studio key needed for grading.
                  </strong>{' '}
                  Add your BYOK key to get instant Teach-Back feedback.
                </div>
                {onOpenAiSettings && (
                  <button
                    type="button"
                    className="btn-stationery"
                    style={{ minHeight: '36px', padding: '0 12px', fontSize: 'var(--text-xs)' }}
                    onClick={onOpenAiSettings}
                  >
                    <SparklesIcon size={14} />
                    <span>Open AI Key</span>
                  </button>
                )}
              </div>
            )}

            {/* Explanation Composer */}
            {!result ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                <div>
                  <div className="field-label">
                    <label htmlFor="feynman-explanation-input">
                      Your Teach-Back Explanation
                    </label>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 'var(--text-xs)',
                        color: 'var(--ink-secondary)',
                        fontWeight: 600,
                      }}
                    >
                      {wordCount} {wordCount === 1 ? 'word' : 'words'}
                    </span>
                  </div>
                  <textarea
                    ref={textareaRef}
                    id="feynman-explanation-input"
                    className="textarea-stationery"
                    style={{ minHeight: '132px' }}
                    value={explanation}
                    onChange={(e) => setExplanation(e.target.value)}
                    disabled={grading}
                    placeholder="Teach this out loud in plain words: what is it, how does it work, and why does it matter?"
                  />
                </div>

                {errorMsg && (
                  <div
                    className="pill-apricot"
                    role="alert"
                    style={{
                      whiteSpace: 'normal',
                      borderRadius: 'var(--radius-md)',
                      padding: 'var(--space-2) var(--space-3)',
                      fontFamily: 'var(--font-body)',
                      fontWeight: 600,
                    }}
                  >
                    {errorMsg}
                  </div>
                )}

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 'var(--space-2)',
                  }}
                >
                  <button
                    type="button"
                    className="btn-stationery"
                    style={{ minHeight: '42px', padding: '0 var(--space-3)' }}
                    onClick={() => setShowReference((v) => !v)}
                    disabled={grading}
                  >
                    {showReference ? 'Hide Reference' : 'Peek Reference'}
                  </button>

                  <button
                    type="button"
                    className="btn-pudding"
                    style={{ flex: '1 1 200px' }}
                    disabled={grading || explanation.trim().length < 10}
                    onClick={() => void handleGrade()}
                  >
                    <SparklesIcon size={16} />
                    <span>
                      {grading
                        ? 'Purin is reviewing your explanation...'
                        : 'Grade My Teach-Back'}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              /* Structured Feynman Feedback View */
              <div
                className="anim-pop-in"
                style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
              >
                {/* Score & Coaching Tip Header */}
                <div
                  className="surface-panel"
                  style={{
                    padding: 'var(--space-4)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 'var(--space-3)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ flexShrink: 0, lineHeight: 0 }}>
                    <PeekingPurinHead expression={purinExpression} />
                  </div>
                  <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 'var(--space-2)',
                        marginBottom: '6px',
                      }}
                    >
                      <span className={scoreTone} style={{ fontSize: 'var(--text-sm)' }}>
                        Teach-Back Score: {result.score}%
                      </span>
                      <button
                        type="button"
                        className="btn-stationery"
                        style={{ minHeight: '28px', padding: '0 10px', fontSize: '0.72rem' }}
                        onClick={() => setShowReference((v) => !v)}
                      >
                        {showReference ? 'Hide Reference' : 'Show Reference'}
                      </button>
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: 'var(--text-sm)',
                        color: 'var(--ink-primary)',
                        lineHeight: 'var(--leading-relaxed)',
                      }}
                    >
                      {result.coachingTip}
                    </p>
                  </div>
                </div>

                {/* 3 Structured Feedback Cards: Matcha / Custard / Soft Apricot */}
                <div className="feynman-feedback-grid">
                  {/* What you nailed (Matcha) */}
                  <section className="feynman-feedback-card feynman-feedback-card--matcha">
                    <h3 className="feynman-feedback-heading">
                      <CheckIcon size={15} />
                      <span>What you nailed</span>
                    </h3>
                    {result.nailed.length === 0 ? (
                      <p className="feynman-feedback-empty">
                        Keep going — review the reference card and try explaining the core idea in one sentence.
                      </p>
                    ) : (
                      <ul className="feynman-feedback-list">
                        {result.nailed.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </section>

                  {/* What you missed (Custard) */}
                  <section className="feynman-feedback-card feynman-feedback-card--custard">
                    <h3 className="feynman-feedback-heading">
                      <SparklesIcon size={15} />
                      <span>What you missed</span>
                    </h3>
                    {result.missed.length === 0 ? (
                      <p className="feynman-feedback-empty">
                        Nothing major missed — solid coverage!
                      </p>
                    ) : (
                      <ul className="feynman-feedback-list">
                        {result.missed.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </section>

                  {/* What you misstated (Soft Apricot) */}
                  <section className="feynman-feedback-card feynman-feedback-card--apricot">
                    <h3 className="feynman-feedback-heading">
                      <ResetIcon size={15} />
                      <span>What you misstated</span>
                    </h3>
                    {result.misstated.length === 0 ? (
                      <p className="feynman-feedback-empty">
                        No factual slips spotted — clean explanation!
                      </p>
                    ) : (
                      <ul className="feynman-feedback-list">
                        {result.misstated.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>

                {/* Post-Grade Action Row with 1-Click "Practice Missed Card" */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 'var(--space-2)',
                    paddingTop: 'var(--space-1)',
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                    <button
                      type="button"
                      className="btn-stationery"
                      style={{ minHeight: '42px', padding: '0 var(--space-3)' }}
                      onClick={() => {
                        setResult(null)
                        setErrorMsg(null)
                        requestAnimationFrame(() => textareaRef.current?.focus())
                      }}
                    >
                      <ResetIcon size={15} />
                      <span>Revise</span>
                    </button>

                    {concepts.length > 1 && (
                      <button
                        type="button"
                        className="btn-stationery"
                        style={{ minHeight: '42px', padding: '0 var(--space-3)' }}
                        onClick={handleNextConcept}
                      >
                        <span>Next Card →</span>
                      </button>
                    )}
                  </div>

                  {onPracticeConcept && (
                    <button
                      type="button"
                      className="btn-pudding"
                      style={{ minHeight: '42px' }}
                      onClick={() => onPracticeConcept(primaryConcept)}
                    >
                      <StudyIcon size={17} />
                      <span>Practice Missed Card</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
