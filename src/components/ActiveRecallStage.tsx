import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Concept, Deck, ReviewRating } from '../db/schema'
import { persistReviewOutcome } from '../db/dexie'
import {
  getRatingPreviews,
  scheduleConceptReview,
} from '../engine/fsrsScheduler'
import {
  applyReviewToSession,
  createSessionState,
  dismissPuddingBreak,
  getCurrentQueueItem,
  isSessionComplete,
  type SessionState,
} from '../engine/sessionQueue'
import {
  buildMcqChoices,
  evaluateClozeRecall,
  evaluateTypedRecall,
  extractClozeTargets,
  MASTERY_STABILITY_DAYS,
  resolveRecallLadder,
  type AnswerCheckResult,
  type McqChoice,
} from '../engine/recallLadder'
import {
  playPaperFlip,
  playPuddingBreakTap,
  playStreakChime,
  triggerHaptic,
} from '../platform'
import {
  BeretStamp,
  DecksIcon,
  PeekingPurinHead,
  PeekingPurinPaws,
  PuddingMeter,
  SleepingPurinMuffin,
  StudioIcon,
  type PurinExpression,
} from '../assets/purin'
import { ClozeText } from './ClozeText'
import { InlineCardEditorModal } from './InlineCardEditorModal'

interface ActiveRecallStageProps {
  deck: Deck
  concepts: Concept[]
  onOpenStudio: () => void
  onOpenDecks: () => void
}

interface AttemptFeedback {
  entryId: string
  kind: 'mcq' | 'cloze' | 'typed'
  verdict: 'exact' | 'close' | 'miss' | 'skipped'
  message: string
  userText?: string
  selectedChoiceId?: string
}

export function ActiveRecallStage({
  deck,
  concepts,
  onOpenStudio,
  onOpenDecks,
}: ActiveRecallStageProps) {
  const [session, setSession] = useState<SessionState>(() =>
    createSessionState(deck.id, concepts, Date.now(), false),
  )
  const [flippedEntryId, setFlippedEntryId] = useState<string | null>(null)
  const [wobbleKey, setWobbleKey] = useState(0)
  const [shakeKey, setShakeKey] = useState(0)
  const [isEditing, setIsEditing] = useState(false)
  const [responseDraft, setResponseDraft] = useState('')
  const [attemptFeedback, setAttemptFeedback] = useState<AttemptFeedback | null>(
    null,
  )
  const cardShownAtRef = useRef<number>(0)
  const flipTimerRef = useRef<number | null>(null)

  // Keep a lookup map so live edits in Dexie immediately reflect on the active card
  const conceptMap = useMemo(() => {
    const map = new Map<string, Concept>()
    for (const c of concepts) map.set(c.id, c)
    return map
  }, [concepts])

  const currentQueueItem = getCurrentQueueItem(session)
  const currentConcept = currentQueueItem
    ? conceptMap.get(currentQueueItem.conceptId) ?? null
    : null
  const complete = isSessionComplete(session)

  const activeEntryId = currentQueueItem?.entryId ?? null
  const isFlipped = activeEntryId !== null && flippedEntryId === activeEntryId

  const activeFeedback =
    attemptFeedback && attemptFeedback.entryId === activeEntryId
      ? attemptFeedback
      : null

  // Resolve Progressive Recall Ladder mode with graceful fallback
  const ladder = useMemo(() => {
    if (!currentConcept) return null
    return resolveRecallLadder(currentConcept)
  }, [currentConcept])

  const mcqChoices: McqChoice[] = useMemo(() => {
    if (!currentConcept || !activeEntryId || ladder?.mode !== 'mcq') return []
    return buildMcqChoices(currentConcept, activeEntryId)
  }, [activeEntryId, currentConcept, ladder?.mode])

  const clozeTargets = useMemo(() => {
    if (!currentConcept) return []
    return extractClozeTargets(currentConcept.clozeSentence)
  }, [currentConcept])

  // Track response start time and clear draft/timers whenever the active queue entry changes
  useEffect(() => {
    cardShownAtRef.current = Date.now()
    if (flipTimerRef.current !== null) {
      window.clearTimeout(flipTimerRef.current)
      flipTimerRef.current = null
    }
  }, [activeEntryId])

  useEffect(() => {
    return () => {
      if (flipTimerRef.current !== null) {
        window.clearTimeout(flipTimerRef.current)
      }
    }
  }, [])

  const ratingPreviews = useMemo(() => {
    if (!currentConcept) return []
    return getRatingPreviews(currentConcept, new Date())
  }, [currentConcept])

  const expression: PurinExpression = useMemo(() => {
    if (complete) return 'celebrate'
    if (session.puddingBreakActive) return 'pudding-break'
    if (session.streak >= 5) return 'streak'
    return 'focused'
  }, [complete, session.puddingBreakActive, session.streak])

  const progressPct = useMemo(() => {
    if (session.initialConceptCount === 0) return 0
    return Math.min(
      100,
      Math.round(
        (session.clearedConceptIds.length / session.initialConceptCount) * 100,
      ),
    )
  }, [session.clearedConceptIds.length, session.initialConceptCount])

  const handleReveal = useCallback(() => {
    if (!currentConcept || !activeEntryId || isFlipped) return
    playPaperFlip()
    triggerHaptic('light')
    setFlippedEntryId(activeEntryId)
  }, [activeEntryId, currentConcept, isFlipped])

  const handleSelectMcq = useCallback(
    (choice: McqChoice) => {
      if (
        !currentConcept ||
        !activeEntryId ||
        isFlipped ||
        activeFeedback?.selectedChoiceId
      ) {
        return
      }

      if (choice.isCorrect) {
        playStreakChime(session.streak + 1)
        triggerHaptic('success')
      } else {
        playPuddingBreakTap()
        triggerHaptic('warning')
      }

      setAttemptFeedback({
        entryId: activeEntryId,
        kind: 'mcq',
        verdict: choice.isCorrect ? 'exact' : 'miss',
        message: choice.isCorrect
          ? 'Nice recall! You picked the right answer—rate how easy it felt below.'
          : 'Missed on MCQ—check the ideal answer below, or tap Again for a Pudding Break.',
        userText: choice.text,
        selectedChoiceId: choice.id,
      })

      flipTimerRef.current = window.setTimeout(() => {
        playPaperFlip()
        setFlippedEntryId(activeEntryId)
      }, 360)
    },
    [
      activeEntryId,
      activeFeedback?.selectedChoiceId,
      currentConcept,
      isFlipped,
      session.streak,
    ],
  )

  const handleCheckTextAttempt = useCallback(() => {
    if (!currentConcept || !activeEntryId || !ladder || isFlipped) return

    let result: AnswerCheckResult
    if (ladder.mode === 'cloze') {
      result = evaluateClozeRecall(responseDraft, clozeTargets)
    } else {
      result = evaluateTypedRecall(
        responseDraft,
        currentConcept.idealAnswer,
        currentConcept.coreTerm,
      )
    }

    if (result.verdict === 'exact') {
      playStreakChime(session.streak + 1)
      triggerHaptic('success')
    } else if (result.verdict === 'miss') {
      playPuddingBreakTap()
      triggerHaptic('warning')
    } else {
      playPaperFlip()
      triggerHaptic('light')
    }

    setAttemptFeedback({
      entryId: activeEntryId,
      kind: ladder.mode === 'cloze' ? 'cloze' : 'typed',
      verdict: result.verdict,
      message: result.feedback,
      userText: responseDraft.trim() || undefined,
    })

    setFlippedEntryId(activeEntryId)
  }, [
    activeEntryId,
    clozeTargets,
    currentConcept,
    isFlipped,
    ladder,
    responseDraft,
    session.streak,
  ])

  const handleRate = useCallback(
    async (rating: ReviewRating) => {
      if (!currentConcept || !isFlipped || session.puddingBreakActive || !ladder) {
        return
      }

      const now = new Date()
      const startedAt = cardShownAtRef.current || now.getTime()
      const responseTimeMs = Math.max(0, now.getTime() - startedAt)
      const schedulingPatch = scheduleConceptReview(currentConcept, rating, now)

      await persistReviewOutcome({
        conceptId: currentConcept.id,
        deckId: deck.id,
        rating,
        renderMode: ladder.mode,
        responseTimeMs,
        schedulingPatch,
      })

      const result = applyReviewToSession(session, rating)
      setSession(result.nextState)
      setResponseDraft('')

      if (result.enteredPuddingBreak) {
        playPuddingBreakTap()
        triggerHaptic('warning')
        setShakeKey((k) => k + 1)
      } else {
        playStreakChime(result.nextState.streak)
        triggerHaptic('success')
        setWobbleKey((k) => k + 1)
      }
    },
    [currentConcept, deck.id, isFlipped, ladder, session],
  )

  const handleContinueAfterBreak = useCallback(() => {
    if (!session.puddingBreakActive) return
    playPaperFlip()
    triggerHaptic('light')
    setResponseDraft('')
    setSession((prev) => dismissPuddingBreak(prev))
  }, [session.puddingBreakActive])

  const handleRestartAll = () => {
    playPaperFlip()
    setSession(createSessionState(deck.id, concepts, Date.now(), true))
    setFlippedEntryId(null)
    setResponseDraft('')
    setAttemptFeedback(null)
  }

  // Desktop keyboard shortcuts: Space, 1-4 (MCQ on front, FSRS on back), E
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditing) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }

      if (event.code === 'Space') {
        event.preventDefault()
        if (session.puddingBreakActive) {
          handleContinueAfterBreak()
        } else if (!isFlipped && currentConcept) {
          handleReveal()
        }
        return
      }

      if (event.key === 'e' || event.key === 'E') {
        if (currentConcept) {
          event.preventDefault()
          setIsEditing(true)
        }
        return
      }

      // Front face Level 1 MCQ: 1-4 selects choice
      if (
        !isFlipped &&
        !session.puddingBreakActive &&
        currentConcept &&
        ladder?.mode === 'mcq' &&
        mcqChoices.length === 4
      ) {
        const idx = Number(event.key) - 1
        if (idx >= 0 && idx <= 3) {
          event.preventDefault()
          handleSelectMcq(mcqChoices[idx])
          return
        }
      }

      // Back face FSRS rating: 1-4 rates recall
      if (isFlipped && !session.puddingBreakActive && currentConcept) {
        if (event.key === '1') {
          event.preventDefault()
          void handleRate(1)
        } else if (event.key === '2') {
          event.preventDefault()
          void handleRate(2)
        } else if (event.key === '3') {
          event.preventDefault()
          void handleRate(3)
        } else if (event.key === '4') {
          event.preventDefault()
          void handleRate(4)
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    currentConcept,
    handleContinueAfterBreak,
    handleRate,
    handleReveal,
    handleSelectMcq,
    isEditing,
    isFlipped,
    ladder?.mode,
    mcqChoices,
    session.puddingBreakActive,
  ])

  // Empty Deck State
  if (concepts.length === 0) {
    return (
      <>
        <main className="purin-stage" style={{ justifyContent: 'center' }}>
          <section
            className="card-stationery anim-pop-in"
            style={{
              padding: 'var(--space-8) var(--space-6)',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 'var(--space-4)',
            }}
          >
            <SleepingPurinMuffin width={210} />
            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-xl)',
              }}
            >
              {deck.title}
            </h2>
            <p
              style={{
                margin: 0,
                maxWidth: '38ch',
                color: 'var(--ink-secondary)',
                lineHeight: 'var(--leading-relaxed)',
              }}
            >
              Purin &amp; Muffin are waiting! Drop your notes to cook up a study
              deck.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
              <button
                type="button"
                className="btn-pudding"
                onClick={onOpenStudio}
              >
                <StudioIcon size={18} />
                <span>Open Manual Studio</span>
              </button>
              <button
                type="button"
                className="btn-stationery"
                onClick={onOpenDecks}
              >
                <DecksIcon size={18} />
                <span>All Decks</span>
              </button>
            </div>
          </section>
        </main>
        <div className="purin-bottom-dock" aria-hidden="true" />
      </>
    )
  }

  // Session Complete or All Due Cleared State
  if (complete || !currentConcept || !ladder) {
    return (
      <>
        <main className="purin-stage" style={{ justifyContent: 'center' }}>
          <div
            className="card-stage-wrapper"
            style={{ flex: '0 0 auto', minHeight: 'auto' }}
          >
            <div className="peeking-purin-head-layer">
              <PeekingPurinHead expression="celebrate" />
            </div>
            <div className="peeking-purin-paws-layer">
              <PeekingPurinPaws />
            </div>
            <section
              className="card-stationery anim-pop-in"
              style={{
                position: 'relative',
                zIndex: 'var(--z-card)',
                padding: 'var(--space-8) var(--space-6)',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 'var(--space-4)',
              }}
            >
              <SleepingPurinMuffin width={196} />
              <span className="pill-matcha">Daily Stack Cleared</span>
              <h2
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 900,
                  fontSize: 'var(--text-xl)',
                }}
              >
                Nap time! You cleared today&apos;s stack. Streak +1.
              </h2>
              <p
                style={{
                  margin: 0,
                  color: 'var(--ink-secondary)',
                  fontSize: 'var(--text-sm)',
                }}
              >
                {session.totalReviews > 0
                  ? `Completed ${session.totalReviews} reviews across ${session.clearedConceptIds.length} concepts in ${deck.title}.`
                  : `All ${concepts.length} concepts in ${deck.title} are scheduled for later.`}
              </p>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                  gap: 'var(--space-3)',
                  marginTop: 'var(--space-2)',
                }}
              >
                <button
                  type="button"
                  className="btn-pudding"
                  onClick={handleRestartAll}
                >
                  Practice All ({concepts.length})
                </button>
                <button
                  type="button"
                  className="btn-stationery"
                  onClick={onOpenDecks}
                >
                  <DecksIcon size={18} />
                  <span>Study Hub</span>
                </button>
                <button
                  type="button"
                  className="btn-stationery"
                  onClick={onOpenStudio}
                >
                  <StudioIcon size={18} />
                  <span>Add Cards</span>
                </button>
              </div>
            </section>
          </div>
        </main>
        <div className="purin-bottom-dock" aria-hidden="true" />
      </>
    )
  }

  const isMastered = currentConcept.stability >= MASTERY_STABILITY_DAYS
  const remainingCount = Math.max(0, session.items.length - session.currentIndex)
  const reinsertOffset = session.lastReinsertOffset ?? 3

  return (
    <>
      <main className="purin-stage">
        {/* Session Progress & Pudding Meter */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-2)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 'var(--space-2)',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <span className="pill-caramel">{deck.title}</span>
              {session.streak >= 2 && (
                <span className="pill-matcha">Streak {session.streak}</span>
              )}
            </div>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 'var(--text-xs)',
                fontWeight: 600,
                color: 'var(--ink-secondary)',
              }}
            >
              {session.clearedConceptIds.length}/{session.initialConceptCount} cleared ·{' '}
              {remainingCount} left
            </span>
          </div>

          <div
            className="pudding-meter-bar"
            aria-label={`Session progress ${progressPct}%`}
          >
            <div className="pudding-track">
              <div
                className="pudding-fill"
                style={{ width: `${Math.max(4, progressPct)}%` }}
              />
            </div>
            <PuddingMeter wobbleKey={wobbleKey} size={32} />
          </div>
        </div>

        {/* Soul Anchor: Active Recall Card with Paws Over the Border */}
        <div className="card-stage-wrapper">
          <div className="peeking-purin-head-layer">
            <PeekingPurinHead expression={expression} />
          </div>
          <div className="peeking-purin-paws-layer">
            <PeekingPurinPaws />
          </div>

          <div
            key={shakeKey > 0 ? `shake_${shakeKey}` : 'steady'}
            className={`flip-scene ${shakeKey > 0 && session.puddingBreakActive ? 'anim-shake' : ''}`}
          >
            <div
              className="flip-card"
              data-flipped={isFlipped ? 'true' : 'false'}
            >
              {/* FRONT FACE */}
              <article className="card-stationery flip-face flip-face--front">
                <header
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 'var(--space-2)',
                    marginBottom: 'var(--space-4)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 'var(--space-2)',
                    }}
                  >
                    <span className="pill-caramel">{currentConcept.coreTerm}</span>
                    <span className="pill-sky" title={ladder.levelLabel}>
                      {ladder.modeLabel}
                    </span>
                    {currentQueueItem?.isRemediationPass && (
                      <span className="pill-apricot">Pudding Retry</span>
                    )}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-2)',
                    }}
                  >
                    {isMastered && <BeretStamp size={44} />}
                    <button
                      type="button"
                      className="btn-icon"
                      aria-label="Edit card (E)"
                      title="Edit card (E)"
                      onClick={() => setIsEditing(true)}
                    >
                      <StudioIcon size={17} />
                    </button>
                  </div>
                </header>

                {/* Progressive Recall Ladder Body */}
                <div
                  style={{
                    flex: '1 1 auto',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: 'var(--space-4)',
                  }}
                >
                  {ladder.mode === 'mcq' && (
                    <>
                      <p
                        style={{
                          margin: 0,
                          fontFamily: 'var(--font-body)',
                          fontSize: 'var(--text-lg)',
                          fontWeight: 600,
                          lineHeight: 'var(--leading-relaxed)',
                          color: 'var(--ink-primary)',
                        }}
                      >
                        {currentConcept.questionPrompt}
                      </p>

                      <div
                        className="mcq-list"
                        role="group"
                        aria-label="Multiple choice answers"
                      >
                        {mcqChoices.map((choice) => {
                          const picked = activeFeedback?.selectedChoiceId
                          let optionState: 'correct' | 'wrong' | undefined
                          if (picked) {
                            if (choice.isCorrect) {
                              optionState = 'correct'
                            } else if (picked === choice.id) {
                              optionState = 'wrong'
                            }
                          }

                          return (
                            <button
                              key={choice.id}
                              type="button"
                              className="mcq-option"
                              data-state={optionState}
                              disabled={Boolean(picked)}
                              onClick={() => handleSelectMcq(choice)}
                            >
                              <span className="mcq-index-badge">
                                {choice.shortcut}
                              </span>
                              <span>{choice.text}</span>
                            </button>
                          )
                        })}
                      </div>
                    </>
                  )}

                  {ladder.mode === 'cloze' && (
                    <>
                      <p
                        style={{
                          margin: 0,
                          fontSize: 'var(--text-sm)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        {currentConcept.questionPrompt}
                      </p>
                      <div
                        style={{
                          padding: 'var(--space-4)',
                          backgroundColor: 'var(--surface-elevated)',
                          border: 'var(--border-hairline)',
                          borderRadius: 'var(--radius-md)',
                          fontSize: 'var(--text-lg)',
                          fontWeight: 600,
                          lineHeight: 'var(--leading-relaxed)',
                          color: 'var(--ink-primary)',
                        }}
                      >
                        <ClozeText
                          text={currentConcept.clozeSentence}
                          reveal={false}
                        />
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault()
                          handleCheckTextAttempt()
                        }}
                        style={{
                          display: 'flex',
                          gap: 'var(--space-2)',
                          alignItems: 'center',
                        }}
                      >
                        <input
                          type="text"
                          className="input-stationery"
                          value={responseDraft}
                          onChange={(e) => setResponseDraft(e.target.value)}
                          placeholder="Type the missing blank (or press Reveal)..."
                          aria-label="Type the missing cloze phrase"
                        />
                        <button type="submit" className="btn-stationery">
                          Check
                        </button>
                      </form>
                    </>
                  )}

                  {ladder.mode === 'typed' && (
                    <>
                      <p
                        style={{
                          margin: 0,
                          fontFamily: 'var(--font-body)',
                          fontSize: 'var(--text-lg)',
                          fontWeight: 600,
                          lineHeight: 'var(--leading-relaxed)',
                          color: 'var(--ink-primary)',
                        }}
                      >
                        {currentConcept.questionPrompt}
                      </p>

                      {currentQueueItem?.isRemediationPass &&
                        currentConcept.clozeSentence && (
                          <div
                            className="code-block-stationery"
                            style={{
                              fontFamily: 'var(--font-body)',
                              fontSize: 'var(--text-sm)',
                              lineHeight: 'var(--leading-relaxed)',
                            }}
                          >
                            <span
                              style={{
                                display: 'block',
                                fontFamily: 'var(--font-display)',
                                fontWeight: 800,
                                fontSize: 'var(--text-xs)',
                                color: 'var(--state-apricot)',
                                marginBottom: '4px',
                              }}
                            >
                              Scaffolded Hint
                            </span>
                            <ClozeText
                              text={currentConcept.clozeSentence}
                              reveal={false}
                            />
                          </div>
                        )}

                      <form
                        onSubmit={(e) => {
                          e.preventDefault()
                          handleCheckTextAttempt()
                        }}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 'var(--space-2)',
                        }}
                      >
                        <textarea
                          className="textarea-stationery"
                          style={{ minHeight: '78px' }}
                          value={responseDraft}
                          onChange={(e) => setResponseDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault()
                              handleCheckTextAttempt()
                            }
                          }}
                          placeholder="Type your recall from memory (Enter to check, or Reveal below)..."
                          aria-label="Type your answer from memory"
                        />
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'flex-end',
                          }}
                        >
                          <button type="submit" className="btn-stationery">
                            Check Answer
                          </button>
                        </div>
                      </form>
                    </>
                  )}
                </div>

                <footer
                  style={{
                    marginTop: 'var(--space-4)',
                    paddingTop: 'var(--space-3)',
                    borderTop: 'var(--border-hairline)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: 'var(--text-xs)',
                    color: 'var(--ink-muted)',
                  }}
                >
                  <span>
                    {ladder.mode === 'mcq'
                      ? 'Pick 1–4 or press Space to reveal'
                      : 'Press Enter to check or Space to reveal'}
                  </span>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <span className="keycap">E</span>
                    <span>Edit</span>
                  </span>
                </footer>
              </article>

              {/* BACK FACE */}
              <article className="card-stationery flip-face flip-face--back">
                <header
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 'var(--space-2)',
                    marginBottom: 'var(--space-3)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 'var(--space-2)',
                    }}
                  >
                    <span className="pill-matcha">Ideal Answer</span>
                    <span className="pill-caramel">{currentConcept.coreTerm}</span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-2)',
                    }}
                  >
                    {isMastered && <BeretStamp size={40} />}
                    <button
                      type="button"
                      className="btn-icon"
                      aria-label="Edit card (E)"
                      title="Edit card (E)"
                      onClick={() => setIsEditing(true)}
                    >
                      <StudioIcon size={17} />
                    </button>
                  </div>
                </header>

                {activeFeedback && activeFeedback.verdict !== 'skipped' && (
                  <div
                    className="recall-feedback-banner anim-pop-in"
                    data-verdict={activeFeedback.verdict}
                    role="status"
                  >
                    <div
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontWeight: 800,
                      }}
                    >
                      {activeFeedback.message}
                    </div>
                    {activeFeedback.userText && (
                      <div
                        style={{
                          marginTop: '4px',
                          fontSize: 'var(--text-xs)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        Your response: &ldquo;{activeFeedback.userText}&rdquo;
                      </div>
                    )}
                  </div>
                )}

                <p
                  style={{
                    margin: '0 0 var(--space-3)',
                    fontSize: 'var(--text-sm)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  {currentConcept.questionPrompt}
                </p>

                <div
                  style={{
                    padding: 'var(--space-4)',
                    backgroundColor: 'var(--surface-elevated)',
                    border: 'var(--border-hairline)',
                    borderRadius: 'var(--radius-md)',
                    fontSize: 'var(--text-base)',
                    fontWeight: 600,
                    lineHeight: 'var(--leading-relaxed)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  {currentConcept.idealAnswer}
                </div>

                {currentConcept.clozeSentence && (
                  <p
                    style={{
                      margin: 'var(--space-3) 0 0',
                      fontSize: 'var(--text-sm)',
                      lineHeight: 'var(--leading-relaxed)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    <ClozeText text={currentConcept.clozeSentence} reveal />
                  </p>
                )}

                {/* Inline Pudding Break Remediation Drawer */}
                {session.puddingBreakActive && (
                  <div
                    className="pudding-break-drawer anim-drawer-unfold"
                    role="status"
                  >
                    <div
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontWeight: 900,
                        fontSize: 'var(--text-sm)',
                        color: 'var(--state-apricot)',
                        marginBottom: 'var(--space-1)',
                      }}
                    >
                      Pudding break! Let&apos;s see why this works—we&apos;ll try
                      again in {reinsertOffset}{' '}
                      {reinsertOffset === 1 ? 'card' : 'cards'}.
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: 'var(--text-sm)',
                        lineHeight: 'var(--leading-relaxed)',
                      }}
                    >
                      {currentConcept.remediationNote ||
                        'Take a calm breath, picture how the core term connects to the answer above, and we will revisit it shortly.'}
                    </p>
                  </div>
                )}
              </article>
            </div>
          </div>
        </div>
      </main>

      {/* Fixed-Height 96px Bottom Thumb-Zone Dock (CLS = 0) */}
      <footer className="purin-bottom-dock">
        {!isFlipped ? (
          <button
            type="button"
            className="btn-pudding"
            style={{ width: '100%' }}
            onClick={
              ladder.mode !== 'mcq' && responseDraft.trim().length > 0
                ? handleCheckTextAttempt
                : handleReveal
            }
          >
            <span>
              {ladder.mode !== 'mcq' && responseDraft.trim().length > 0
                ? 'Check & Reveal'
                : 'Reveal Answer'}
            </span>
            <span className="keycap">Space</span>
          </button>
        ) : session.puddingBreakActive ? (
          <button
            type="button"
            className="btn-pudding"
            style={{ width: '100%' }}
            onClick={handleContinueAfterBreak}
          >
            <span>Got it — Next Card</span>
            <span className="keycap">Space</span>
          </button>
        ) : (
          <div className="rating-grid" role="group" aria-label="Rate your recall">
            {ratingPreviews.map((preview) => (
              <button
                key={preview.rating}
                type="button"
                className="btn-rating"
                data-rating={preview.key}
                onClick={() => void handleRate(preview.rating)}
              >
                <span className="btn-rating-label">{preview.label}</span>
                <span className="btn-rating-interval">
                  {preview.intervalLabel}
                </span>
                <span
                  className="keycap"
                  style={{ position: 'absolute', top: '4px', right: '4px' }}
                >
                  {preview.shortcut}
                </span>
              </button>
            ))}
          </div>
        )}
      </footer>

      {isEditing && (
        <InlineCardEditorModal
          concept={currentConcept}
          onClose={() => setIsEditing(false)}
        />
      )}
    </>
  )
}
