import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Concept, Deck } from '../db/schema'
import { persistReviewOutcome } from '../db/dexie'
import { scheduleConceptReview } from '../engine/fsrsScheduler'
import type { McqChoice } from '../engine/testModes'
import {
  buildOfflineBossRoundQuestions,
  countWeakSpotConcepts,
  generateBossRound,
  selectBossRoundConcepts,
  type BossRoundQuestion,
} from '../ai'
import {
  playPaperFlip,
  playPuddingBreakTap,
  playStreakChime,
  triggerHaptic,
  type ThemeMode,
} from '../platform'
import { StationeryBackdrop } from './StationeryBackdrop'
import {
  BeretStamp,
  CheckIcon,
  CloseIcon,
  CrownIcon,
  MoonIcon,
  PeekingPurinHead,
  PeekingPurinPaws,
  PuddingMeter,
  ResetIcon,
  SleepingPurinMuffin,
  SparklesIcon,
  SunIcon,
  VolumeOffIcon,
  VolumeOnIcon,
  type PurinExpression,
} from '../assets/purin'

interface BossRoundStageProps {
  decks: Deck[]
  allConcepts: Concept[]
  muted: boolean
  onToggleMute: () => void
  theme: ThemeMode
  onToggleTheme: () => void
  onClose: () => void
}

interface BossAnswerRecord {
  questionId: string
  conceptId: string
  selectedChoiceId: string
  isCorrect: boolean
}

const MCQ_LETTERS = ['A', 'B', 'C', 'D'] as const

export function BossRoundStage({
  decks,
  allConcepts,
  muted,
  onToggleMute,
  theme,
  onToggleTheme,
  onClose,
}: BossRoundStageProps) {
  const [roundNonce, setRoundNonce] = useState(0)
  const [loading, setLoading] = useState(true)
  const [questions, setQuestions] = useState<BossRoundQuestion[]>([])
  const [mode, setMode] = useState<'ai' | 'offline'>('offline')
  const [weakSpotCount, setWeakSpotCount] = useState(0)
  const [fallbackNotice, setFallbackNotice] = useState<string | undefined>(
    undefined,
  )

  const [currentIndex, setCurrentIndex] = useState(0)
  const [answers, setAnswers] = useState<BossAnswerRecord[]>([])
  const [streak, setStreak] = useState(0)
  const [bestStreak, setBestStreak] = useState(0)
  const [wobbleKey, setWobbleKey] = useState(0)
  const [shakeKey, setShakeKey] = useState(0)

  const abortRef = useRef<AbortController | null>(null)
  const questionShownAtRef = useRef<number>(0)

  const conceptMap = useMemo(() => {
    const map = new Map<string, Concept>()
    for (const c of allConcepts) map.set(c.id, c)
    return map
  }, [allConcepts])

  // Snapshot the concepts/decks when starting a round so FSRS updates during
  // the round don't trigger a regeneration mid-quiz.
  const initialSnapshotRef = useRef<{
    allConcepts: Concept[]
    decks: Deck[]
  }>({ allConcepts, decks })

  useEffect(() => {
    initialSnapshotRef.current = { allConcepts, decks }
  }, [allConcepts, decks])

  useEffect(() => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    const snapshot = initialSnapshotRef.current

    void generateBossRound({
      allConcepts: snapshot.allConcepts,
      decks: snapshot.decks,
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return
        setQuestions(res.questions)
        setMode(res.mode)
        setWeakSpotCount(res.weakSpotCount)
        setFallbackNotice(res.fallbackNotice)
        setLoading(false)
      })
      .catch(() => {
        if (controller.signal.aborted) return
        const selected = selectBossRoundConcepts(snapshot.allConcepts)
        setQuestions(
          buildOfflineBossRoundQuestions(
            selected,
            snapshot.allConcepts,
            snapshot.decks,
            String(Date.now()),
          ),
        )
        setMode('offline')
        setWeakSpotCount(countWeakSpotConcepts(selected))
        setFallbackNotice('Using offline Boss Round cards.')
        setLoading(false)
      })

    return () => {
      controller.abort()
    }
  }, [roundNonce])

  const handleStartNewRound = () => {
    setLoading(true)
    setCurrentIndex(0)
    setAnswers([])
    setStreak(0)
    setBestStreak(0)
    setFallbackNotice(undefined)
    setRoundNonce((n) => n + 1)
  }

  const handleUseOfflineNow = () => {
    abortRef.current?.abort()
    const snapshot = initialSnapshotRef.current
    const selected = selectBossRoundConcepts(snapshot.allConcepts)
    setQuestions(
      buildOfflineBossRoundQuestions(
        selected,
        snapshot.allConcepts,
        snapshot.decks,
        String(Date.now()),
      ),
    )
    setMode('offline')
    setWeakSpotCount(countWeakSpotConcepts(selected))
    setFallbackNotice('Offline Boss Round ready.')
    setLoading(false)
  }

  const isComplete = !loading && questions.length > 0 && currentIndex >= questions.length
  const currentQuestion = !loading && !isComplete ? questions[currentIndex] ?? null : null
  const activeAnswer = currentQuestion
    ? answers.find((a) => a.questionId === currentQuestion.id) ?? null
    : null

  useEffect(() => {
    questionShownAtRef.current = Date.now()
  }, [currentIndex, loading])

  const handleSelectChoice = useCallback(
    async (choice: McqChoice) => {
      if (!currentQuestion || activeAnswer) return
      const now = new Date()
      const elapsed = Math.max(
        0,
        now.getTime() - (questionShownAtRef.current || now.getTime()),
      )

      const record: BossAnswerRecord = {
        questionId: currentQuestion.id,
        conceptId: currentQuestion.conceptId,
        selectedChoiceId: choice.id,
        isCorrect: choice.isCorrect,
      }
      setAnswers((prev) => [...prev, record])

      if (choice.isCorrect) {
        const nextStreak = streak + 1
        setStreak(nextStreak)
        setBestStreak((prev) => Math.max(prev, nextStreak))
        setWobbleKey((k) => k + 1)
        playStreakChime(nextStreak)
        triggerHaptic('success')
      } else {
        setStreak(0)
        setShakeKey((k) => k + 1)
        playPuddingBreakTap()
        triggerHaptic('warning')
      }

      const concept = conceptMap.get(currentQuestion.conceptId)
      if (concept) {
        const rating = choice.isCorrect ? 3 : 1
        const schedulingPatch = scheduleConceptReview(concept, rating, now)
        await persistReviewOutcome({
          conceptId: concept.id,
          deckId: concept.deckId,
          rating,
          renderMode: 'mcq',
          responseTimeMs: elapsed,
          schedulingPatch,
        })
      }
    },
    [activeAnswer, conceptMap, currentQuestion, streak],
  )

  const handleAdvance = useCallback(() => {
    if (!activeAnswer) return
    playPaperFlip()
    triggerHaptic('light')
    setCurrentIndex((prev) => prev + 1)
  }, [activeAnswer])

  // Keyboard shortcuts: 1-4 to pick an answer, Space/Enter to advance
  useEffect(() => {
    if (loading || isComplete || !currentQuestion) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement
      ) {
        return
      }

      if (!activeAnswer) {
        const idx = ['1', '2', '3', '4'].indexOf(event.key)
        if (idx >= 0 && currentQuestion.choices[idx]) {
          event.preventDefault()
          void handleSelectChoice(currentQuestion.choices[idx])
        }
      } else if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault()
        handleAdvance()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeAnswer, currentQuestion, handleAdvance, handleSelectChoice, isComplete, loading])

  const correctCount = useMemo(
    () => answers.filter((a) => a.isCorrect).length,
    [answers],
  )
  const accuracyPct =
    questions.length > 0
      ? Math.round((correctCount / questions.length) * 100)
      : 0

  const progressPct =
    questions.length > 0
      ? Math.min(100, Math.round((answers.length / questions.length) * 100))
      : 0

  const expression: PurinExpression = isComplete
    ? 'celebrate'
    : activeAnswer && !activeAnswer.isCorrect
      ? 'pudding-break'
      : streak >= 3
        ? 'streak'
        : 'focused'

  const missedQuestions = useMemo(() => {
    const missedIds = new Set(
      answers.filter((a) => !a.isCorrect).map((a) => a.questionId),
    )
    return questions.filter((q) => missedIds.has(q.id))
  }, [answers, questions])

  return (
    <div className="bg-paper-grain purin-shell study-overlay-shell">
      <StationeryBackdrop />
      <header className="purin-top-chrome purin-top-chrome--study">
        <button
          type="button"
          className="btn-icon"
          onClick={() => {
            abortRef.current?.abort()
            onClose()
          }}
          aria-label="Exit Weekly Boss Round"
          title="Exit Weekly Boss Round"
        >
          <CloseIcon />
        </button>

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontFamily: 'var(--font-display)',
            fontWeight: 900,
            fontSize: 'var(--text-base)',
            color: 'var(--ink-primary)',
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          <CrownIcon size={18} />
          <span>Weekly Boss Round</span>
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <button
            type="button"
            className="btn-icon"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute study chimes' : 'Mute study chimes'}
            aria-pressed={muted}
            title={muted ? 'Sound Muted' : 'Sound On'}
          >
            {muted ? <VolumeOffIcon /> : <VolumeOnIcon />}
          </button>

          <button
            type="button"
            className="btn-icon"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'Night Roasted Caramel' : 'Day Custard'} theme`}
            title={theme === 'light' ? 'Night Roasted Caramel' : 'Day Custard'}
          >
            {theme === 'light' ? <MoonIcon /> : <SunIcon />}
          </button>
        </div>
      </header>

      {loading ? (
        <>
          <main className="purin-stage" style={{ justifyContent: 'center' }}>
            <div className="card-stage-wrapper">
              <div className="peeking-purin-head-layer">
                <PeekingPurinHead expression="focused" />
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
                <span className="pill-sky">
                  <SparklesIcon size={14} />
                  <span>Preparing Boss Scenarios</span>
                </span>
                <h2
                  style={{
                    margin: 0,
                    fontFamily: 'var(--font-display)',
                    fontWeight: 900,
                    fontSize: 'var(--text-xl)',
                  }}
                >
                  Purin is assembling your toughest cards...
                </h2>
                <p
                  style={{
                    margin: 0,
                    maxWidth: '40ch',
                    color: 'var(--ink-secondary)',
                    fontSize: 'var(--text-sm)',
                    lineHeight: 'var(--leading-relaxed)',
                  }}
                >
                  Picking your trickiest cards across decks...
                </p>
                <button
                  type="button"
                  className="btn-stationery"
                  onClick={handleUseOfflineNow}
                >
                  <span>Start Offline Round Right Away</span>
                </button>
              </section>
            </div>
          </main>
          <div
            className="purin-bottom-dock purin-bottom-dock--overlay"
            aria-hidden="true"
          />
        </>
      ) : isComplete ? (
        <>
          <main className="purin-stage" style={{ justifyContent: 'center' }}>
            <div className="card-stage-wrapper">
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
                  padding: 'var(--space-6)',
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 'var(--space-4)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                  <SleepingPurinMuffin width={150} />
                  {accuracyPct >= 70 && <BeretStamp size={62} />}
                </div>

                <span className={accuracyPct >= 70 ? 'pill-matcha' : 'pill-caramel'}>
                  <CrownIcon size={14} />
                  <span>Boss Round Victory</span>
                </span>

                <h2
                  style={{
                    margin: 0,
                    fontFamily: 'var(--font-display)',
                    fontWeight: 900,
                    fontSize: 'var(--text-xl)',
                  }}
                >
                  {accuracyPct >= 80
                    ? 'Purin salutes you! Boss Round conquered.'
                    : 'Great workout! Every missed scenario sharpened your memory.'}
                </h2>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'center',
                    gap: 'var(--space-2)',
                  }}
                >
                  <span className="pill-matcha">
                    Score: {correctCount} / {questions.length} ({accuracyPct}%)
                  </span>
                  <span className="pill-caramel">Best streak: {bestStreak}</span>
                  <span className="pill-sky">
                    {mode === 'ai' ? 'AI Scenarios' : 'Offline Cards'}
                  </span>
                </div>

                {missedQuestions.length > 0 && (
                  <div
                    className="surface-panel"
                    style={{
                      width: '100%',
                      padding: 'var(--space-3) var(--space-4)',
                      textAlign: 'left',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 'var(--space-2)',
                    }}
                  >
                    <div
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontWeight: 900,
                        fontSize: 'var(--text-xs)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        color: 'var(--state-apricot)',
                      }}
                    >
                      Cards to Review Again ({missedQuestions.length})
                    </div>
                    {missedQuestions.map((q) => (
                      <div
                        key={q.id}
                        style={{
                          fontSize: 'var(--text-xs)',
                          lineHeight: 1.45,
                          color: 'var(--ink-primary)',
                        }}
                      >
                        <strong>{q.coreTerm}:</strong> {q.correctAnswer}
                      </div>
                    ))}
                  </div>
                )}

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'center',
                    gap: 'var(--space-3)',
                    marginTop: 'var(--space-1)',
                  }}
                >
                  <button
                    type="button"
                    className="btn-pudding"
                    onClick={handleStartNewRound}
                  >
                    <ResetIcon size={17} />
                    <span>New Boss Round</span>
                  </button>
                  <button
                    type="button"
                    className="btn-stationery"
                    onClick={onClose}
                  >
                    <span>Back to Decks</span>
                  </button>
                </div>
              </section>
            </div>
          </main>
          <div
            className="purin-bottom-dock purin-bottom-dock--overlay"
            aria-hidden="true"
          />
        </>
      ) : currentQuestion ? (
        <>
          <main className="purin-stage">
            {/* Boss Round Progress Header */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 'var(--space-2)',
                }}
              >
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                  <span className="pill-caramel">
                    Scenario {currentIndex + 1} / {questions.length}
                  </span>
                  <span className={mode === 'ai' ? 'pill-sky' : 'pill-caramel'}>
                    {mode === 'ai' ? 'AI Scenario' : 'Offline Mode'}
                  </span>
                  {weakSpotCount > 0 && (
                    <span className="pill-apricot">
                      {weakSpotCount} weak {weakSpotCount === 1 ? 'spot' : 'spots'}
                    </span>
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
                  {correctCount} correct
                </span>
              </div>

              <div
                className="pudding-meter-bar"
                aria-label={`Boss Round progress ${progressPct}%`}
              >
                <div className="pudding-track">
                  <div
                    className="pudding-fill"
                    style={{ width: `${Math.max(4, progressPct)}%` }}
                  />
                </div>
                <PuddingMeter wobbleKey={wobbleKey} size={32} />
              </div>

              {fallbackNotice && (
                <div
                  style={{
                    fontSize: 'var(--text-xs)',
                    color: 'var(--ink-secondary)',
                    textAlign: 'center',
                  }}
                >
                  {fallbackNotice}
                </div>
              )}
            </div>

            {/* Scenario MCQ Card with Peeking Purin ("Paws Over the Border") */}
            <div
              key={`${currentQuestion.id}_${shakeKey}`}
              className={`card-stage-wrapper${shakeKey > 0 && activeAnswer && !activeAnswer.isCorrect ? ' anim-shake' : ''}`}
            >
              <div className="peeking-purin-head-layer">
                <PeekingPurinHead expression={expression} />
              </div>
              <div className="peeking-purin-paws-layer">
                <PeekingPurinPaws />
              </div>

              <article className="card-stationery study-quiz-card anim-pop-in">
                <header
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 'var(--space-2)',
                  }}
                >
                  <span className="pill-caramel">{currentQuestion.deckTitle}</span>
                  <span className="pill-sky">{currentQuestion.coreTerm}</span>
                </header>

                <p className="study-prompt-centered study-prompt-centered--mcq">
                  {currentQuestion.scenarioPrompt}
                </p>

                <div
                  className="mcq-list"
                  role="group"
                  aria-label="Boss Round answer choices"
                >
                  {currentQuestion.choices.map((choice, idx) => {
                    let state: 'correct' | 'wrong' | undefined
                    if (activeAnswer) {
                      if (choice.isCorrect) state = 'correct'
                      else if (activeAnswer.selectedChoiceId === choice.id)
                        state = 'wrong'
                    }
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        className="mcq-option"
                        data-state={state}
                        disabled={Boolean(activeAnswer)}
                        onClick={() => void handleSelectChoice(choice)}
                      >
                        <span className="mcq-index-badge">
                          {MCQ_LETTERS[idx] ?? choice.shortcut}
                        </span>
                        <span>{choice.text}</span>
                      </button>
                    )
                  })}
                </div>

                {/* Immediate Explanation Feedback */}
                {activeAnswer && (
                  <div
                    className={
                      activeAnswer.isCorrect
                        ? 'recall-feedback-banner anim-pop-in'
                        : 'pudding-break-drawer anim-drawer-unfold'
                    }
                    data-verdict={activeAnswer.isCorrect ? 'exact' : undefined}
                    role="status"
                    style={{ marginTop: 'var(--space-2)', marginBottom: 0 }}
                  >
                    <div
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontWeight: 900,
                        fontSize: 'var(--text-sm)',
                        color: activeAnswer.isCorrect
                          ? 'var(--state-matcha)'
                          : 'var(--state-apricot)',
                        marginBottom: '4px',
                      }}
                    >
                      {activeAnswer.isCorrect
                        ? 'Nailed it!'
                        : 'Pudding break! Logged for extra practice.'}
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: 'var(--text-sm)',
                        color: 'var(--ink-primary)',
                        lineHeight: 'var(--leading-relaxed)',
                      }}
                    >
                      {currentQuestion.explanation}
                    </p>
                  </div>
                )}
              </article>
            </div>
          </main>

          <footer className="purin-bottom-dock purin-bottom-dock--overlay">
            {activeAnswer ? (
              <button
                type="button"
                className="btn-pudding"
                style={{ width: '100%' }}
                onClick={handleAdvance}
              >
                <CheckIcon size={18} />
                <span>
                  {currentIndex + 1 >= questions.length
                    ? 'View Boss Round Summary'
                    : 'Next Scenario'}
                </span>
                <span className="keycap">Space</span>
              </button>
            ) : (
              <div
                style={{
                  fontSize: 'var(--text-xs)',
                  color: 'var(--ink-muted)',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 800,
                }}
              >
                <span className="touch-only-hint">Tap an answer above</span>
                <span className="desktop-only-hint">
                  Pick an answer above (keys 1–4)
                </span>
              </div>
            )}
          </footer>
        </>
      ) : null}
    </div>
  )
}
