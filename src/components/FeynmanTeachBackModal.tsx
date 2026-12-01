import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Concept, Deck } from '../db/schema'
import {
  buildFallbackFeynmanPrompt,
  buildFeynmanTopicClusters,
  formatGeminiError,
  generateFeynmanPrompt,
  gradeFeynmanTeachBack,
  hasApiKey,
  prioritizeConceptualConcepts,
  reconstructConceptStatement,
  type FeynmanGradeResult,
} from '../ai'
import { filterCleanStudyTags } from '../engine/testModes'
import {
  playPaperFlip,
  playPuddingBreakTap,
  playStreakChime,
  triggerHaptic,
  useSheetDragDismiss,
} from '../platform'
import {
  CheckIcon,
  CloseIcon,
  PeekingPurinHead,
  PurinSticker,
  ResetIcon,
  SparklesIcon,
  StudyIcon,
  TeachBackIcon,
  type PurinExpression,
} from '../assets/purin'
import { Portal } from './Portal'

interface FeynmanTeachBackModalProps {
  deck: Deck
  concepts: Concept[]
  initialConceptId?: string
  initialTopicTag?: string
  onClose: () => void
  onPracticeConcept?: (concept: Concept) => void
  onOpenAiSettings?: () => void
}

function pickWeakestConcept(list: readonly Concept[]): Concept | null {
  if (list.length === 0) return null
  let weakest = list[0]
  for (let i = 1; i < list.length; i++) {
    const candidate = list[i]
    if (
      candidate.lapses > weakest.lapses ||
      (candidate.lapses === weakest.lapses &&
        candidate.stability < weakest.stability)
    ) {
      weakest = candidate
    }
  }
  return weakest
}

export function FeynmanTeachBackModal({
  deck,
  concepts,
  initialConceptId,
  initialTopicTag,
  onClose,
  onPracticeConcept,
  onOpenAiSettings,
}: FeynmanTeachBackModalProps) {
  const orderedConcepts = useMemo(
    () => prioritizeConceptualConcepts(concepts),
    [concepts],
  )

  const topicClusters = useMemo(
    () => buildFeynmanTopicClusters(concepts),
    [concepts],
  )

  const hasTopicSelector = topicClusters.length >= 2

  const initialConceptIndex = useMemo(() => {
    if (!initialConceptId) return 0
    const found = orderedConcepts.findIndex((c) => c.id === initialConceptId)
    return found >= 0 ? found : 0
  }, [initialConceptId, orderedConcepts])

  const initialSelectedTopicTag = useMemo(() => {
    if (!hasTopicSelector || !initialTopicTag) return null
    const target = initialTopicTag.trim().toLowerCase()
    const match = topicClusters.find((t) => t.tag.toLowerCase() === target)
    return match ? match.tag : null
  }, [hasTopicSelector, initialTopicTag, topicClusters])

  const [selectedTopicTag, setSelectedTopicTag] = useState<string | null>(
    initialSelectedTopicTag,
  )
  const [selectedConceptIndex, setSelectedConceptIndex] =
    useState<number>(initialConceptIndex)
  const [angleIndex, setAngleIndex] = useState(0)
  const [questionCache, setQuestionCache] = useState<Record<string, string>>({})
  const [activeFollowUpQuestion, setActiveFollowUpQuestion] = useState<
    string | null
  >(null)
  const [explanation, setExplanation] = useState('')
  const [grading, setGrading] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [result, setResult] = useState<FeynmanGradeResult | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [reactionKey, setReactionKey] = useState(0)

  const abortRef = useRef<AbortController | null>(null)
  const promptAbortRef = useRef<AbortController | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  const handleCloseModal = useCallback(() => {
    abortRef.current?.abort()
    promptAbortRef.current?.abort()
    onClose()
  }, [onClose])

  const { sheetRef, backdropRef, grabZoneProps } = useSheetDragDismiss({
    isOpen: true,
    onClose: handleCloseModal,
  })

  const activeTopicCluster = useMemo(() => {
    if (!hasTopicSelector || !selectedTopicTag) return null
    return topicClusters.find((t) => t.tag === selectedTopicTag) ?? null
  }, [hasTopicSelector, selectedTopicTag, topicClusters])

  const isTopicMode = activeTopicCluster !== null

  const safeConceptIndex =
    orderedConcepts.length > 0
      ? Math.min(selectedConceptIndex, orderedConcepts.length - 1)
      : 0
  const primaryConcept = orderedConcepts[safeConceptIndex] ?? null

  const activeTopicIndex = activeTopicCluster
    ? topicClusters.findIndex((t) => t.tag === activeTopicCluster.tag)
    : -1

  const totalItems = isTopicMode
    ? topicClusters.length
    : orderedConcepts.length
  const currentItemIndex = isTopicMode
    ? Math.max(0, activeTopicIndex)
    : safeConceptIndex

  const itemKey = isTopicMode
    ? `topic:${activeTopicCluster.id}`
    : primaryConcept
      ? `concept:${primaryConcept.id}`
      : null
  const cacheKey = itemKey ? `${itemKey}:${angleIndex}` : null

  const fallbackQuestion = useMemo(() => {
    if (!itemKey) return ''
    return buildFallbackFeynmanPrompt({
      concept: isTopicMode ? null : primaryConcept,
      topicCluster: activeTopicCluster,
      deckTitle: deck.title,
      subjectTag: deck.subjectTag,
      angleIndex,
    })
  }, [
    activeTopicCluster,
    angleIndex,
    deck.subjectTag,
    deck.title,
    isTopicMode,
    itemKey,
    primaryConcept,
  ])

  const apiKeyConfigured = hasApiKey()
  const cachedQuestion = cacheKey ? questionCache[cacheKey] : undefined
  const activeProfessorQuestion =
    activeFollowUpQuestion ?? cachedQuestion ?? fallbackQuestion

  const isGeneratingPrompt =
    Boolean(itemKey && cacheKey) &&
    activeFollowUpQuestion === null &&
    apiKeyConfigured &&
    (typeof navigator === 'undefined' || navigator.onLine !== false) &&
    cachedQuestion === undefined

  const activeTopicTitle = isTopicMode
    ? activeTopicCluster.topicTitle
    : primaryConcept?.coreTerm.trim() ||
      filterCleanStudyTags(primaryConcept?.tags)[0] ||
      (primaryConcept
        ? reconstructConceptStatement(primaryConcept).slice(0, 80)
        : '')

  const activeConceptsForGrading = useMemo(() => {
    if (isTopicMode) return activeTopicCluster.concepts
    return primaryConcept ? [primaryConcept] : []
  }, [activeTopicCluster, isTopicMode, primaryConcept])

  const practiceConcept = useMemo(() => {
    if (isTopicMode) return pickWeakestConcept(activeTopicCluster.concepts)
    return primaryConcept
  }, [activeTopicCluster, isTopicMode, primaryConcept])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        abortRef.current?.abort()
        promptAbortRef.current?.abort()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      abortRef.current?.abort()
      promptAbortRef.current?.abort()
    }
  }, [onClose])

  useEffect(() => {
    if (!isGeneratingPrompt || !cacheKey) return

    const controller = new AbortController()
    promptAbortRef.current?.abort()
    promptAbortRef.current = controller

    void generateFeynmanPrompt({
      concept: isTopicMode ? null : primaryConcept,
      topicCluster: activeTopicCluster,
      deckTitle: deck.title,
      subjectTag: deck.subjectTag,
      angleIndex,
      signal: controller.signal,
    })
      .then((question) => {
        if (controller.signal.aborted) return
        setQuestionCache((prev) =>
          prev[cacheKey] === question ? prev : { ...prev, [cacheKey]: question },
        )
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setQuestionCache((prev) =>
          prev[cacheKey] ? prev : { ...prev, [cacheKey]: fallbackQuestion },
        )
      })
      .finally(() => {
        if (promptAbortRef.current === controller) {
          promptAbortRef.current = null
        }
      })

    return () => {
      controller.abort()
      if (promptAbortRef.current === controller) {
        promptAbortRef.current = null
      }
    }
  }, [
    activeTopicCluster,
    angleIndex,
    cacheKey,
    deck.subjectTag,
    deck.title,
    fallbackQuestion,
    isGeneratingPrompt,
    isTopicMode,
    primaryConcept,
  ])

  useEffect(() => {
    if (!grading) return
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1)
    }, 1000)
    return () => window.clearInterval(id)
  }, [grading])

  const resetDraftState = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setExplanation('')
    setResult(null)
    setErrorMsg(null)
    setGrading(false)
    setElapsedSeconds(0)
    playPaperFlip()
    requestAnimationFrame(() => textareaRef.current?.focus())
  }, [])

  const handleStopGrading = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setGrading(false)
    setElapsedSeconds(0)
    setErrorMsg(null)
    triggerHaptic('light')
    requestAnimationFrame(() => textareaRef.current?.focus())
  }, [])

  const handleSelectTopicMode = (tag: string | null) => {
    if (grading) return
    if (tag === selectedTopicTag) return
    triggerHaptic('light')
    setSelectedTopicTag(tag)
    setAngleIndex(0)
    setActiveFollowUpQuestion(null)
    resetDraftState()
  }

  const handleStepItem = useCallback(
    (delta: -1 | 1) => {
      if (totalItems <= 1 || grading) return
      if (isTopicMode) {
        const nextIdx =
          (currentItemIndex + delta + topicClusters.length) %
          topicClusters.length
        setSelectedTopicTag(topicClusters[nextIdx].tag)
      } else {
        const nextIdx =
          (safeConceptIndex + delta + orderedConcepts.length) %
          orderedConcepts.length
        setSelectedConceptIndex(nextIdx)
      }
      setAngleIndex(0)
      setActiveFollowUpQuestion(null)
      resetDraftState()
    },
    [
      currentItemIndex,
      grading,
      isTopicMode,
      orderedConcepts.length,
      resetDraftState,
      safeConceptIndex,
      topicClusters,
      totalItems,
    ],
  )

  const handleNewAngle = useCallback(() => {
    if (grading || isGeneratingPrompt) return
    promptAbortRef.current?.abort()
    promptAbortRef.current = null
    setActiveFollowUpQuestion(null)
    setAngleIndex((prev) => prev + 1)
    setErrorMsg(null)
    if (result) {
      setResult(null)
      setExplanation('')
    }
    playPaperFlip()
    triggerHaptic('light')
    requestAnimationFrame(() => textareaRef.current?.focus())
  }, [grading, isGeneratingPrompt, result])

  const handleAnswerFollowUp = useCallback((followUp: string) => {
    const trimmed = followUp.trim()
    if (!trimmed) return
    abortRef.current?.abort()
    abortRef.current = null
    promptAbortRef.current?.abort()
    promptAbortRef.current = null
    setActiveFollowUpQuestion(trimmed)
    setExplanation('')
    setResult(null)
    setErrorMsg(null)
    setGrading(false)
    setElapsedSeconds(0)
    playPaperFlip()
    triggerHaptic('light')
    requestAnimationFrame(() => textareaRef.current?.focus())
  }, [])

  const handleGrade = useCallback(async () => {
    if (grading || !activeProfessorQuestion) return
    if (!hasApiKey()) {
      setErrorMsg(
        'Add your free Google AI Studio key in AI Key settings to grade Teach-Back explanations.',
      )
      return
    }
    if (explanation.trim().length < 10) {
      setErrorMsg(
        'Write at least a couple of sentences explaining the idea in your own words.',
      )
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setElapsedSeconds(0)
    setGrading(true)
    setErrorMsg(null)
    try {
      const graded = await gradeFeynmanTeachBack(
        {
          mode: isTopicMode ? 'topic' : 'concept',
          topicTitle: activeTopicTitle,
          promptText: activeProfessorQuestion,
          professorQuestion: activeProfessorQuestion,
          deckTitle: deck.title,
          subjectTag: deck.subjectTag,
          concepts: activeConceptsForGrading,
          explanation,
        },
        controller.signal,
      )
      if (controller.signal.aborted) return
      setResult(graded)
      setReactionKey((k) => k + 1)
      if (graded.score >= 85) {
        playStreakChime(4)
        triggerHaptic('success')
      } else if (graded.score >= 65) {
        playStreakChime(2)
        triggerHaptic('success')
      } else {
        playPuddingBreakTap()
        triggerHaptic('warning')
      }
    } catch (err) {
      if (controller.signal.aborted) return
      setErrorMsg(formatGeminiError(err))
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null
      }
      if (!controller.signal.aborted) {
        setGrading(false)
        setElapsedSeconds(0)
      }
    }
  }, [
    activeConceptsForGrading,
    activeProfessorQuestion,
    activeTopicTitle,
    deck.subjectTag,
    deck.title,
    explanation,
    grading,
    isTopicMode,
  ])

  const wordCount = useMemo(() => {
    const trimmed = explanation.trim()
    if (!trimmed) return 0
    return trimmed.split(/\s+/).filter(Boolean).length
  }, [explanation])

  const scoreTone =
    result && result.score >= 85
      ? 'pill-matcha'
      : result && result.score >= 65
        ? 'pill-gold'
        : 'pill-apricot'

  const purinExpression: PurinExpression = result
    ? result.score >= 85
      ? 'celebrate'
      : result.score >= 65
        ? 'happy'
        : 'pudding-break'
    : 'focused'

  const canCheck = !grading && explanation.trim().length >= 10
  const hasContent =
    orderedConcepts.length > 0 && Boolean(activeProfessorQuestion)

  return (
    <Portal>
      <div
        ref={backdropRef}
        className="modal-backdrop quiz-settings-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="feynman-modal-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            handleCloseModal()
          }
        }}
      >
      <div
        ref={sheetRef}
        className="card-stationery stationery-modal stationery-modal--sheet feynman-modal anim-pop-in"
      >
        {/* Part 1: Fixed Header */}
        <header className="modal-header modal-sheet-grab-zone" {...grabZoneProps}>
          <div className="feynman-header-leading">
            <span className="feynman-header-badge" aria-hidden="true">
              <TeachBackIcon size={16} />
            </span>
            <h2 id="feynman-modal-title" className="feynman-header-title">
              <span>Feynman Teach-Back</span>
              <span className="feynman-header-sep" aria-hidden="true">
                ·
              </span>
              <span className="feynman-header-deck">{deck.title}</span>
            </h2>
          </div>

          <button
            type="button"
            className="btn-icon--ghost"
            onClick={() => {
              abortRef.current?.abort()
              promptAbortRef.current?.abort()
              onClose()
            }}
            aria-label="Close Feynman Teach-Back"
          >
            <CloseIcon />
          </button>
        </header>

        {/* Part 2: Scrollable Body */}
        <div className="modal-body">
          {!hasContent ? (
            <div className="feynman-empty-state">
              <p>Add at least one card to this deck before launching Teach-Back.</p>
            </div>
          ) : (
            <>
              {/* Topic / Concept Selector Pill Row (strictly when >= 2 clean chapter/topic tags exist) */}
              {hasTopicSelector && (
                <div
                  className="filter-pill-row filter-pill-row--scroll"
                  role="tablist"
                  aria-label="Choose a chapter topic or individual concepts"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!isTopicMode}
                    className="filter-pill"
                    data-active={!isTopicMode ? 'true' : 'false'}
                    disabled={grading}
                    onClick={() => handleSelectTopicMode(null)}
                  >
                    <span>Concepts</span>
                  </button>
                  {topicClusters.map((cluster) => {
                    const isSelected =
                      isTopicMode && activeTopicCluster.tag === cluster.tag
                    return (
                      <button
                        key={cluster.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        className="filter-pill"
                        data-active={isSelected ? 'true' : 'false'}
                        disabled={grading}
                        onClick={() => handleSelectTopicMode(cluster.tag)}
                      >
                        <span>{cluster.tag}</span>
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Stable AI Professor Sub-Header + Conceptual Prompt */}
              <section className="feynman-prompt-header">
                <div className="feynman-sub-bar">
                  <span className="feynman-role-badge">
                    <TeachBackIcon size={13} />
                    <span>Professor&apos;s Question</span>
                  </span>

                  {totalItems > 1 && (
                    <div className="feynman-prompt-nav">
                      <span className="feynman-counter">
                        {currentItemIndex + 1} / {totalItems}
                      </span>
                      <button
                        type="button"
                        className="btn-icon--ghost feynman-nav-btn"
                        onClick={() => handleStepItem(-1)}
                        disabled={grading}
                        aria-label={
                          isTopicMode ? 'Previous chapter' : 'Previous concept'
                        }
                        title={
                          isTopicMode ? 'Previous topic' : 'Previous concept'
                        }
                      >
                        <span aria-hidden="true">←</span>
                      </button>
                      <button
                        type="button"
                        className="btn-icon--ghost feynman-nav-btn"
                        onClick={() => handleStepItem(1)}
                        disabled={grading}
                        aria-label={
                          isTopicMode ? 'Next chapter' : 'Next concept'
                        }
                        title={isTopicMode ? 'Next topic' : 'Next concept'}
                      >
                        <span aria-hidden="true">→</span>
                      </button>
                    </div>
                  )}
                </div>

                <p className="feynman-prompt-text">{activeProfessorQuestion}</p>

                <div className="feynman-prompt-actions">
                  <button
                    type="button"
                    className="btn-ghost feynman-angle-btn"
                    disabled={grading || isGeneratingPrompt}
                    onClick={handleNewAngle}
                    title="Ask the professor for a fresh conceptual angle"
                  >
                    <ResetIcon size={13} />
                    <span>New Angle</span>
                  </button>

                  {isGeneratingPrompt && (
                    <div
                      className="feynman-prompt-status"
                      role="status"
                      aria-live="polite"
                    >
                      <SparklesIcon size={13} />
                      <span>Professor is framing a question...</span>
                    </div>
                  )}
                </div>
              </section>

              {/* Missing API Key Banner */}
              {!apiKeyConfigured && (
                <div className="ai-key-notice-banner" role="status">
                  <div
                    style={{
                      fontSize: 'var(--text-xs)',
                      lineHeight: 1.45,
                      flex: '1 1 200px',
                    }}
                  >
                    <strong style={{ fontFamily: 'var(--font-display)' }}>
                      AI Key needed for Teach-Back grading.
                    </strong>{' '}
                    Add your free Google AI Studio key to get professor feedback.
                  </div>
                  {onOpenAiSettings && (
                    <button
                      type="button"
                      className="btn-stationery"
                      style={{
                        minHeight: '36px',
                        padding: '0 12px',
                        fontSize: 'var(--text-xs)',
                      }}
                      onClick={onOpenAiSettings}
                    >
                      <SparklesIcon size={14} />
                      <span>Open AI Key</span>
                    </button>
                  )}
                </div>
              )}

              {/* Drafting Composer vs. Graded Professor Summary */}
              {!result ? (
                <div className="feynman-composer">
                  <div className="field-label">
                    <label htmlFor="feynman-explanation-input">
                      Explain in your own words
                    </label>
                    <span className="feynman-word-count">
                      {wordCount} {wordCount === 1 ? 'word' : 'words'}
                    </span>
                  </div>
                  <textarea
                    ref={textareaRef}
                    id="feynman-explanation-input"
                    className="textarea-stationery feynman-textarea"
                    value={explanation}
                    onChange={(e) => setExplanation(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                        e.preventDefault()
                        if (canCheck) {
                          void handleGrade()
                        }
                      }
                    }}
                    disabled={grading}
                    placeholder="Explain this in your own words as if teaching a classmate..."
                  />

                  {grading && (
                    <div
                      className="feynman-grading-banner anim-pop-in"
                      role="status"
                      aria-live="polite"
                    >
                      <PurinSticker
                        name="quiz-loading"
                        size={56}
                        animation="megaphone"
                        decorative
                      />
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontWeight: 900,
                            fontSize: 'var(--text-sm)',
                            color: 'var(--ink-primary)',
                          }}
                        >
                          Professor Purin is reviewing...{' '}
                          {elapsedSeconds > 0 ? `${elapsedSeconds}s` : ''}
                        </div>
                        <div
                          style={{
                            fontSize: 'var(--text-xs)',
                            color: 'var(--ink-secondary)',
                            marginTop: '2px',
                          }}
                        >
                          Checking your explanation and preparing a mini-lesson.
                        </div>
                      </div>
                    </div>
                  )}

                  {errorMsg && (
                    <div
                      className="pill-apricot feynman-error-banner"
                      role="alert"
                    >
                      {errorMsg}
                    </div>
                  )}
                </div>
              ) : (
                <div className="feynman-results anim-pop-in">
                  {/* Unified Purin Tutor Summary (Mascot + Understanding Pill + Professor Mini-Lesson) */}
                  <section
                    className="feynman-tutor-summary"
                    aria-label="Tutor summary and mini-lesson"
                  >
                    <div className="feynman-tutor-top">
                      <div className="feynman-tutor-avatar">
                        {result.score >= 85 ? (
                          <PurinSticker
                            name="graduate"
                            size={76}
                            animation="graduate"
                            alt="Pompompurin celebrating a high Teach-Back score"
                          />
                        ) : (
                          <PeekingPurinHead
                            expression={purinExpression}
                            reactionKey={reactionKey}
                          />
                        )}
                      </div>
                      <div className="feynman-tutor-meta">
                        <span className="feynman-tutor-eyebrow">
                          Professor Purin
                        </span>
                        <span className={scoreTone}>
                          Understanding: {result.score}%
                        </span>
                      </div>
                    </div>

                    <p className="feynman-mini-lesson">{result.miniLesson}</p>
                  </section>

                  {/* Clean Conditional Feedback Sections (Zero Empty Alert Boxes) */}
                  {(result.nailed.length > 0 ||
                    result.missed.length > 0 ||
                    result.misstated.length > 0) && (
                    <div className="feynman-feedback-grid">
                      {result.nailed.length > 0 && (
                        <section className="feynman-feedback-card feynman-feedback-card--matcha">
                          <h3 className="feynman-feedback-heading">
                            <CheckIcon size={15} />
                            <span>What you nailed</span>
                          </h3>
                          <ul className="feynman-feedback-list">
                            {result.nailed.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        </section>
                      )}

                      {result.missed.length > 0 && (
                        <section className="feynman-feedback-card feynman-feedback-card--custard">
                          <h3 className="feynman-feedback-heading">
                            <SparklesIcon size={15} />
                            <span>Concepts to deepen</span>
                          </h3>
                          <ul className="feynman-feedback-list">
                            {result.missed.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        </section>
                      )}

                      {result.misstated.length > 0 && (
                        <section className="feynman-feedback-card feynman-feedback-card--apricot">
                          <h3 className="feynman-feedback-heading">
                            <ResetIcon size={15} />
                            <span>Factual slips to fix</span>
                          </h3>
                          <ul className="feynman-feedback-list">
                            {result.misstated.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        </section>
                      )}
                    </div>
                  )}

                  {/* Socratic Follow-Up Dialogue Loop */}
                  {result.followUpQuestion && (
                    <section
                      className="feynman-followup-card"
                      aria-label="Professor's follow-up question"
                    >
                      <div className="feynman-followup-label">
                        <TeachBackIcon size={14} />
                        <span>Professor&apos;s Follow-Up:</span>
                      </div>
                      <p className="feynman-followup-question">
                        {result.followUpQuestion}
                      </p>
                      <div className="feynman-followup-actions">
                        <button
                          type="button"
                          className="btn-stationery feynman-followup-btn"
                          onClick={() =>
                            handleAnswerFollowUp(result.followUpQuestion)
                          }
                        >
                          <SparklesIcon size={15} />
                          <span>Answer Follow-Up</span>
                        </button>
                      </div>
                    </section>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Part 3: Sticky Footer (Fitts's Law + Strict 3-Tier Hierarchy) */}
        <footer className="modal-footer feynman-modal-footer">
          {!hasContent ? (
            <button
              type="button"
              className="btn-pudding feynman-footer-cta"
              onClick={onClose}
            >
              Done
            </button>
          ) : !result ? (
            <>
              <div className="feynman-footer-left">
                {grading ? (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={handleStopGrading}
                  >
                    Stop
                  </button>
                ) : explanation.trim().length > 0 ? (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                      setExplanation('')
                      setErrorMsg(null)
                      requestAnimationFrame(() => textareaRef.current?.focus())
                    }}
                  >
                    Clear
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                      abortRef.current?.abort()
                      promptAbortRef.current?.abort()
                      onClose()
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>

              <button
                type="button"
                className="btn-pudding feynman-footer-cta"
                disabled={!canCheck}
                onClick={() => void handleGrade()}
              >
                <SparklesIcon size={16} />
                <span>
                  {grading
                    ? `Reviewing... ${elapsedSeconds}s`
                    : 'Check Understanding'}
                </span>
                {!grading && <span className="keycap">Ctrl+↵</span>}
              </button>
            </>
          ) : (
            <>
              <div className="feynman-footer-left">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    setResult(null)
                    setErrorMsg(null)
                    requestAnimationFrame(() => textareaRef.current?.focus())
                  }}
                >
                  <ResetIcon size={15} />
                  <span>Try Again</span>
                </button>

                {result.score < 80 &&
                  onPracticeConcept &&
                  practiceConcept && (
                    <button
                      type="button"
                      className="btn-stationery feynman-practice-btn"
                      onClick={() => onPracticeConcept(practiceConcept)}
                    >
                      <StudyIcon size={16} />
                      <span>Practice Card</span>
                    </button>
                  )}
              </div>

              {totalItems > 1 ? (
                <button
                  type="button"
                  className="btn-pudding feynman-footer-cta"
                  onClick={() => handleStepItem(1)}
                >
                  <span>Next Topic</span>
                  <span aria-hidden="true">→</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-pudding feynman-footer-cta"
                  onClick={onClose}
                >
                  <span>Done</span>
                </button>
              )}
            </>
          )}
        </footer>
      </div>
      </div>
    </Portal>
  )
}
