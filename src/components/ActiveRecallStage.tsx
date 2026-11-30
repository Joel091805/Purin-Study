import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { explainConceptInline, formatGeminiError, hasApiKey } from '../ai'
import type { Concept, Deck, ReviewRating, TestMode } from '../db/schema'
import { persistReviewOutcome, updateConceptContent } from '../db/dexie'
import { scheduleConceptReview } from '../engine/fsrsScheduler'
import {
  applyReviewToSession,
  createSessionState,
  dismissPuddingBreak,
  getCurrentQueueItem,
  isSessionComplete,
  type SessionState,
} from '../engine/sessionQueue'
import {
  buildConceptMatchPairsBoard,
  buildFillBlanksChallenge,
  buildMatchPairsBoard,
  buildMcqChoices,
  buildOrderItemsChallenge,
  buildProgressiveAnswerPlan,
  buildTrueFalseChallenge,
  DEFAULT_TEST_MODE,
  evaluateFillBlanks,
  evaluateTypedQa,
  extractQaTargetPhrases,
  filterImageConcepts,
  filterMatchPairsEligibleConcepts,
  filterOrderConcepts,
  formatSlotHintMask,
  getConceptMasteryStatus,
  getTestModeMeta,
  matchProgressiveInput,
  resolveEffectiveTestMode,
  sanitizeTestMode,
  TEST_MODES,
  type McqChoice,
  type OrderChip,
  type TrueFalseChallenge,
} from '../engine/testModes'
import {
  playPaperFlip,
  playPuddingBreakTap,
  playStreakChime,
  triggerHaptic,
  type QuizSettings,
  type ThemeMode,
} from '../platform'
import {
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  ExplainFlameIcon,
  FillBlanksIcon,
  HintKeyIcon,
  ImageIcon,
  MatchPairsIcon,
  McqModeIcon,
  MoonIcon,
  OrderItemsIcon,
  PeekingPurinHead,
  PeekingPurinPaws,
  PuddingMeterTrack,
  PurinSticker,
  QaModeIcon,
  RevealEyeIcon,
  SendArrowIcon,
  SettingsIcon,
  SleepingPurinMuffin,
  StudioIcon,
  SunIcon,
  TeachBackIcon,
  TrueFalseIcon,
  VolumeOffIcon,
  VolumeOnIcon,
  type PurinExpression,
} from '../assets/purin'
import { ClozeText } from './ClozeText'
import { FeynmanTeachBackModal } from './FeynmanTeachBackModal'
import { InlineCardEditorModal } from './InlineCardEditorModal'
import { MobileSheetPortal } from './Portal'
import { QuizSettingsModal } from './QuizSettingsModal'

const CLOZE_MARKER_CHECK = /\{\{c\d+::([^}]+)\}\}/g

function renderAnswerWithTargetHighlights(concept: Concept) {
  const cloze = concept.clozeSentence.trim()
  const ideal = concept.idealAnswer.trim()
  if (cloze && /\{\{c\d+::([^}]+)\}\}/.test(cloze)) {
    const stripped = cloze.replace(CLOZE_MARKER_CHECK, '$1').trim()
    if (stripped === ideal) {
      return <ClozeText text={cloze} reveal />
    }
    // Fallback for legacy cards where clozeSentence differs from idealAnswer:
    // emphasize matching target phrases inside idealAnswer as custard .pill-cloze badges
    const targets = extractQaTargetPhrases(concept).filter(Boolean)
    if (targets.length > 0) {
      const escaped = targets
        .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .sort((a, b) => b.length - a.length)
      const regex = new RegExp(`(${escaped.join('|')})`, 'gi')
      const parts = ideal.split(regex)
      return (
        <>
          {parts.map((part, idx) =>
            targets.some((t) => t.toLowerCase() === part.toLowerCase()) ? (
              <span key={idx} className="pill-cloze">
                {part}
              </span>
            ) : (
              <span key={idx}>{part}</span>
            ),
          )}
        </>
      )
    }
  }
  return ideal
}

function renderTestModeIcon(mode: TestMode, size = 16) {
  switch (mode) {
    case 'qa':
      return <QaModeIcon size={size} />
    case 'mcq':
      return <McqModeIcon size={size} />
    case 'fill_blanks':
      return <FillBlanksIcon size={size} />
    case 'match_pairs':
      return <MatchPairsIcon size={size} />
    case 'true_false':
      return <TrueFalseIcon size={size} />
    case 'order_items':
      return <OrderItemsIcon size={size} />
    case 'image_question':
      return <ImageIcon size={size} />
  }
}

function getCompactModeLabel(mode: TestMode): string {
  switch (mode) {
    case 'qa':
      return 'Q&A'
    case 'mcq':
      return 'MCQ'
    case 'fill_blanks':
      return 'Blanks'
    case 'match_pairs':
      return 'Match'
    case 'true_false':
      return 'T/F'
    case 'order_items':
      return 'Order'
    case 'image_question':
      return 'Image'
  }
}

interface ActiveRecallStageProps {
  deck: Deck
  concepts: Concept[]
  allConcepts?: Concept[]
  initialTestMode?: TestMode
  focusConceptId?: string
  quizSettings: QuizSettings
  onUpdateQuizSettings: (next: QuizSettings) => void
  onOpenAiSettings?: () => void
  muted: boolean
  onToggleMute: () => void
  theme: ThemeMode
  onToggleTheme: () => void
  onClose: () => void
}

interface QuizResolution {
  entryId: string
  isCorrect: boolean
  skipped?: boolean
  earnedRating?: ReviewRating
  selectedChoiceId?: string
  pickedTrueFalse?: boolean
  blankResults?: boolean[]
}

const MATCH_BATCH_SIZE = 5
const MCQ_LETTERS = ['A', 'B', 'C', 'D'] as const
const CLOSING_PUNCT_RE = /^[.,;:!?)\]]+$/
const OPENING_PUNCT_RE = /^[([]+$/

function stripLeadingBooleanPrefix(note: string): string {
  const trimmed = note.trim()
  if (
    /^(?:(?:this\s+statement\s+is\s+|answer\s*:\s*)?(?:true|false))[.!?]*$/i.test(
      trimmed,
    )
  ) {
    return ''
  }
  return trimmed
    .replace(
      /^(?:(?:this\s+statement\s+is\s+|answer\s*:\s*)?(?:true|false))[\s.:;!–—-]+/i,
      '',
    )
    .trim()
}

function buildTrueFalseHintClue(
  concept: Concept,
  challenge: TrueFalseChallenge,
): string | null {
  const note = concept.remediationNote.trim()
  if (note.length > 0) {
    const sanitized = stripLeadingBooleanPrefix(note)
    if (sanitized.length > 0) {
      return sanitized
    }
  }
  if (
    !challenge.isNativeStatement &&
    challenge.actualAnswer.trim().length > 0
  ) {
    const masked = challenge.actualAnswer
      .trim()
      .split(/\s+/)
      .map((word) => formatSlotHintMask(word))
      .join(' ')
    return `Answer clue: ${masked}`
  }
  return null
}

function pickNextEliminatedMcqIndex(
  choices: readonly McqChoice[],
  eliminated: readonly number[],
  seedKey: string,
): number | null {
  const remainingWrong = choices
    .map((choice, idx) => ({ choice, idx }))
    .filter(({ choice, idx }) => !choice.isCorrect && !eliminated.includes(idx))
  if (remainingWrong.length === 0) return null
  let hash = 2166136261
  const key = `${seedKey}::${eliminated.length}`
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return remainingWrong[(hash >>> 0) % remainingWrong.length].idx
}

export function ActiveRecallStage({
  deck,
  concepts,
  allConcepts,
  initialTestMode = DEFAULT_TEST_MODE,
  focusConceptId,
  quizSettings,
  onUpdateQuizSettings,
  onOpenAiSettings,
  muted,
  onToggleMute,
  theme,
  onToggleTheme,
  onClose,
}: ActiveRecallStageProps) {
  const safeInitialMode = sanitizeTestMode(initialTestMode)
  const [testMode, setTestMode] = useState<TestMode>(safeInitialMode)
  const [modeMenuOpen, setModeMenuOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [teachBackOpen, setTeachBackOpen] = useState(false)
  const [nowMs, setNowMs] = useState<number>(() => Date.now())

  const effectiveConcepts = useMemo(
    () =>
      testMode === 'image_question'
        ? filterImageConcepts(concepts)
        : testMode === 'order_items'
          ? filterOrderConcepts(concepts)
          : testMode === 'match_pairs'
            ? filterMatchPairsEligibleConcepts(concepts)
            : concepts,
    [concepts, testMode],
  )

  const [session, setSession] = useState<SessionState>(() => {
    if (focusConceptId) {
      const target = concepts.find((c) => c.id === focusConceptId)
      if (target) {
        return createSessionState(deck.id, [target], Date.now(), true, 'all')
      }
    }
    return createSessionState(
      deck.id,
      safeInitialMode === 'image_question'
        ? filterImageConcepts(concepts)
        : safeInitialMode === 'order_items'
          ? filterOrderConcepts(concepts)
          : safeInitialMode === 'match_pairs'
            ? filterMatchPairsEligibleConcepts(concepts)
            : concepts,
      Date.now(),
      false,
      quizSettings.cardScope,
    )
  })

  const [flippedEntryId, setFlippedEntryId] = useState<string | null>(null)
  const [wobbleKey, setWobbleKey] = useState(0)
  const [shakeKey, setShakeKey] = useState(0)
  const [mascotReactionKey, setMascotReactionKey] = useState(0)
  const [joyfulPulse, setJoyfulPulse] = useState<'happy' | 'streak' | null>(null)
  const [isEditing, setIsEditing] = useState(false)

  // Interactive quiz state (reset cleanly when activeEntryId changes)
  const [quizResolution, setQuizResolution] = useState<QuizResolution | null>(
    null,
  )
  const [blankInputs, setBlankInputs] = useState<string[]>([])
  const [typedQaInput, setTypedQaInput] = useState('')
  const [placedChipIds, setPlacedChipIds] = useState<string[]>([])
  const [eliminatedMcqIndices, setEliminatedMcqIndices] = useState<number[]>([])
  const [trueFalseHintRevealed, setTrueFalseHintRevealed] = useState(false)
  const [orderLockedCount, setOrderLockedCount] = useState(0)

  // Progressive word-slot & helper strip state (Phase 6.10)
  const [solvedSlotIds, setSolvedSlotIds] = useState<string[]>([])
  const [hintedMaskSlotIds, setHintedMaskSlotIds] = useState<string[]>([])
  const [hintedRevealSlotIds, setHintedRevealSlotIds] = useState<string[]>([])
  const [revealedMissSlotIds, setRevealedMissSlotIds] = useState<string[]>([])
  const [usedHint, setUsedHint] = useState(false)
  const [usedExplain, setUsedExplain] = useState(false)
  const [nonSlotHintText, setNonSlotHintText] = useState<string | null>(null)
  const [inputShakeKey, setInputShakeKey] = useState(0)
  const [inputErrorFlash, setInputErrorFlash] = useState(false)
  const [explainOpen, setExplainOpen] = useState(false)
  const [explainStatus, setExplainStatus] = useState<
    'idle' | 'loading' | 'ready' | 'no-key' | 'error'
  >('idle')
  const [explainText, setExplainText] = useState('')
  const [explainError, setExplainError] = useState<string | null>(null)
  const [explainElapsedSec, setExplainElapsedSec] = useState(0)
  const [pausedAdvanceRating, setPausedAdvanceRating] =
    useState<ReviewRating | null>(null)

  // Match Pairs board state
  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(null)
  const [selectedRightId, setSelectedRightId] = useState<string | null>(null)
  const [matchedConceptIds, setMatchedConceptIds] = useState<string[]>([])
  const [missedMatchIds, setMissedMatchIds] = useState<string[]>([])
  const [wrongMatchPair, setWrongMatchPair] = useState<{
    leftId: string
    rightId: string
  } | null>(null)

  const cardShownAtRef = useRef<number>(0)
  const advanceTimerRef = useRef<number | null>(null)
  const pendingAutoAdvanceRatingRef = useRef<ReviewRating | null>(null)
  const explainOpenRef = useRef(false)
  const autoAdvanceCancelledRef = useRef(false)
  const turnGenRef = useRef(0)
  const lastTurnSyncRef = useRef<{
    index: number
    conceptId: string | undefined
    testMode: TestMode
    questionStyle: QuizSettings['questionStyle']
    clozeSentence: string | undefined
    idealAnswer: string | undefined
    questionPrompt: string | undefined
    cardFormat: Concept['cardFormat']
    orderedItemsKey: string | undefined
    distractorsKey: string | undefined
    isTrueAnswer: boolean | undefined
  } | null>(null)
  const wrongMatchTimerRef = useRef<number | null>(null)
  const joyfulTimerRef = useRef<number | null>(null)
  const inputErrorTimerRef = useRef<number | null>(null)
  const explainAbortRef = useRef<AbortController | null>(null)
  const explainTimerRef = useRef<number | null>(null)
  const modeMenuRef = useRef<HTMLDivElement | null>(null)
  const modeMenuSheetRef = useRef<HTMLDivElement | null>(null)
  const typedQaInputRef = useRef<HTMLInputElement | null>(null)

  const abortInFlightExplain = useCallback(() => {
    if (explainAbortRef.current) {
      explainAbortRef.current.abort()
      explainAbortRef.current = null
    }
    if (explainTimerRef.current !== null) {
      window.clearInterval(explainTimerRef.current)
      explainTimerRef.current = null
    }
  }, [])

  const clearTimers = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current)
      advanceTimerRef.current = null
    }
    pendingAutoAdvanceRatingRef.current = null
    if (wrongMatchTimerRef.current !== null) {
      window.clearTimeout(wrongMatchTimerRef.current)
      wrongMatchTimerRef.current = null
    }
    if (joyfulTimerRef.current !== null) {
      window.clearTimeout(joyfulTimerRef.current)
      joyfulTimerRef.current = null
    }
    if (inputErrorTimerRef.current !== null) {
      window.clearTimeout(inputErrorTimerRef.current)
      inputErrorTimerRef.current = null
    }
    abortInFlightExplain()
  }, [abortInFlightExplain])

  const triggerJoyfulReaction = useCallback((projectedStreak: number) => {
    if (joyfulTimerRef.current !== null) {
      window.clearTimeout(joyfulTimerRef.current)
    }
    setJoyfulPulse(projectedStreak >= 2 ? 'streak' : 'happy')
    setMascotReactionKey((k) => k + 1)
    joyfulTimerRef.current = window.setTimeout(() => {
      setJoyfulPulse(null)
      joyfulTimerRef.current = null
    }, 950)
  }, [])

  const clearJoyfulReaction = useCallback(() => {
    if (joyfulTimerRef.current !== null) {
      window.clearTimeout(joyfulTimerRef.current)
      joyfulTimerRef.current = null
    }
    setJoyfulPulse(null)
  }, [])

  useEffect(() => {
    return () => clearTimers()
  }, [clearTimers])

  // Close mode switcher dropdown on outside click or Escape
  useEffect(() => {
    if (!modeMenuOpen) return
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (
        !modeMenuRef.current?.contains(target) &&
        !modeMenuSheetRef.current?.contains(target)
      ) {
        setModeMenuOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setModeMenuOpen(false)
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [modeMenuOpen])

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

  const activeResolution =
    quizResolution && quizResolution.entryId === activeEntryId
      ? quizResolution
      : null

  const clearCardDraftState = useCallback(() => {
    turnGenRef.current += 1
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current)
      advanceTimerRef.current = null
    }
    abortInFlightExplain()
    if (inputErrorTimerRef.current !== null) {
      window.clearTimeout(inputErrorTimerRef.current)
      inputErrorTimerRef.current = null
    }
    explainOpenRef.current = false
    autoAdvanceCancelledRef.current = false
    pendingAutoAdvanceRatingRef.current = null
    setQuizResolution(null)
    setBlankInputs([])
    setTypedQaInput('')
    setPlacedChipIds([])
    setEliminatedMcqIndices([])
    setTrueFalseHintRevealed(false)
    setOrderLockedCount(0)
    setSelectedLeftId(null)
    setSelectedRightId(null)
    setMatchedConceptIds([])
    setMissedMatchIds([])
    setWrongMatchPair(null)
    setSolvedSlotIds([])
    setHintedMaskSlotIds([])
    setHintedRevealSlotIds([])
    setRevealedMissSlotIds([])
    setUsedHint(false)
    setUsedExplain(false)
    setNonSlotHintText(null)
    setInputErrorFlash(false)
    setExplainOpen(false)
    setExplainStatus('idle')
    setExplainText('')
    setExplainError(null)
    setExplainElapsedSec(0)
    setPausedAdvanceRating(null)
  }, [abortInFlightExplain])

  // Reset all per-card interactive state & response timing on every queue turn
  // AND whenever mid-session card edits (E / InlineCardEditorModal) update the active card's
  // highlights or answer content (while ignoring review-scheduling / explain-cache updatedAt ticks)
  const currentOrderedItemsKey = currentConcept?.orderedItems?.join('\u0001')
  const currentDistractorsKey =
    currentConcept?.plausibleDistractors?.join('\u0001')

  useEffect(() => {
    const nextSig = {
      index: session.currentIndex,
      conceptId: currentConcept?.id,
      testMode,
      questionStyle: quizSettings.questionStyle,
      clozeSentence: currentConcept?.clozeSentence,
      idealAnswer: currentConcept?.idealAnswer,
      questionPrompt: currentConcept?.questionPrompt,
      cardFormat: currentConcept?.cardFormat,
      orderedItemsKey: currentOrderedItemsKey,
      distractorsKey: currentDistractorsKey,
      isTrueAnswer: currentConcept?.isTrueAnswer,
    }
    const prevSig = lastTurnSyncRef.current
    const shouldReset =
      !prevSig ||
      prevSig.index !== nextSig.index ||
      prevSig.conceptId !== nextSig.conceptId ||
      prevSig.testMode !== nextSig.testMode ||
      prevSig.questionStyle !== nextSig.questionStyle ||
      prevSig.clozeSentence !== nextSig.clozeSentence ||
      prevSig.idealAnswer !== nextSig.idealAnswer ||
      prevSig.questionPrompt !== nextSig.questionPrompt ||
      prevSig.cardFormat !== nextSig.cardFormat ||
      prevSig.orderedItemsKey !== nextSig.orderedItemsKey ||
      prevSig.distractorsKey !== nextSig.distractorsKey ||
      prevSig.isTrueAnswer !== nextSig.isTrueAnswer

    lastTurnSyncRef.current = nextSig
    if (!shouldReset) return

    cardShownAtRef.current = Date.now()
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      setFlippedEntryId(null)
      clearCardDraftState()
    })
    return () => {
      cancelled = true
    }
  }, [
    session.currentIndex,
    currentConcept?.id,
    currentConcept?.updatedAt,
    currentConcept?.clozeSentence,
    currentConcept?.idealAnswer,
    currentConcept?.questionPrompt,
    currentConcept?.cardFormat,
    currentConcept?.isTrueAnswer,
    currentOrderedItemsKey,
    currentDistractorsKey,
    testMode,
    quizSettings.questionStyle,
    clearCardDraftState,
  ])

  const resetInteractiveDrafts = useCallback(() => {
    clearJoyfulReaction()
    clearCardDraftState()
  }, [clearCardDraftState, clearJoyfulReaction])

  const handleSwitchMode = useCallback(
    (nextMode: TestMode) => {
      const safeMode = sanitizeTestMode(nextMode)
      clearTimers()
      setModeMenuOpen(false)
      setTestMode(safeMode)
      const pool =
        safeMode === 'image_question'
          ? filterImageConcepts(concepts)
          : safeMode === 'order_items'
            ? filterOrderConcepts(concepts)
            : safeMode === 'match_pairs'
              ? filterMatchPairsEligibleConcepts(concepts)
              : concepts
      setSession(
        createSessionState(
          deck.id,
          pool,
          Date.now(),
          false,
          quizSettings.cardScope,
        ),
      )
      setFlippedEntryId(null)
      resetInteractiveDrafts()
      playPaperFlip()
    },
    [
      clearTimers,
      concepts,
      deck.id,
      quizSettings.cardScope,
      resetInteractiveDrafts,
    ],
  )

  const handleApplyQuizSettings = useCallback(
    (next: QuizSettings) => {
      const styleChanged = next.questionStyle !== quizSettings.questionStyle
      const scopeChanged = next.cardScope !== quizSettings.cardScope
      onUpdateQuizSettings(next)

      if (styleChanged || scopeChanged) {
        clearTimers()
        setFlippedEntryId(null)
        resetInteractiveDrafts()
      }

      if (styleChanged && testMode !== DEFAULT_TEST_MODE) {
        setTestMode(DEFAULT_TEST_MODE)
      }

      if (scopeChanged) {
        const nextMode = styleChanged ? DEFAULT_TEST_MODE : testMode
        const pool =
          nextMode === 'image_question'
            ? filterImageConcepts(concepts)
            : nextMode === 'order_items'
              ? filterOrderConcepts(concepts)
              : nextMode === 'match_pairs'
                ? filterMatchPairsEligibleConcepts(concepts)
                : concepts
        setSession(
          createSessionState(deck.id, pool, Date.now(), false, next.cardScope),
        )
        playPaperFlip()
      } else if (styleChanged) {
        playPaperFlip()
      }
    },
    [
      clearTimers,
      concepts,
      deck.id,
      onUpdateQuizSettings,
      quizSettings.cardScope,
      quizSettings.questionStyle,
      resetInteractiveDrafts,
      testMode,
    ],
  )

  const handlePracticeFocusedConcept = (concept: Concept) => {
    clearTimers()
    playPaperFlip()
    setTeachBackOpen(false)
    setSession(createSessionState(deck.id, [concept], Date.now(), true, 'all'))
    setFlippedEntryId(null)
    resetInteractiveDrafts()
  }

  const handleRestartAll = () => {
    clearTimers()
    playPaperFlip()
    setSession(
      createSessionState(
        deck.id,
        effectiveConcepts,
        Date.now(),
        false,
        quizSettings.cardScope,
      ),
    )
    setFlippedEntryId(null)
    resetInteractiveDrafts()
  }

  const effectiveMode: TestMode = useMemo(() => {
    if (!currentConcept) return sanitizeTestMode(testMode)
    return resolveEffectiveTestMode(
      currentConcept,
      testMode,
      quizSettings.questionStyle,
      activeEntryId ?? '',
    )
  }, [activeEntryId, currentConcept, quizSettings.questionStyle, testMode])

  const isSingleCardMatch = Boolean(
    effectiveMode === 'match_pairs' &&
      currentConcept?.matchPairs &&
      currentConcept.matchPairs.length >= 2,
  )
  const isBatchMatch = testMode === 'match_pairs' && !isSingleCardMatch

  // Mode-specific challenge builders
  const mcqChoices: McqChoice[] = useMemo(() => {
    if (!currentConcept || !activeEntryId || effectiveMode !== 'mcq') return []
    return buildMcqChoices(currentConcept, concepts, activeEntryId, allConcepts)
  }, [activeEntryId, allConcepts, concepts, currentConcept, effectiveMode])

  const fillChallenge = useMemo(() => {
    if (!currentConcept || !activeEntryId || effectiveMode !== 'fill_blanks') {
      return null
    }
    return buildFillBlanksChallenge(currentConcept, activeEntryId)
  }, [activeEntryId, currentConcept, effectiveMode])

  const trueFalseChallenge = useMemo(() => {
    if (!currentConcept || !activeEntryId || effectiveMode !== 'true_false') {
      return null
    }
    return buildTrueFalseChallenge(
      currentConcept,
      concepts,
      activeEntryId,
      allConcepts,
    )
  }, [activeEntryId, allConcepts, concepts, currentConcept, effectiveMode])

  const orderChallenge = useMemo(() => {
    if (!currentConcept || !activeEntryId || effectiveMode !== 'order_items') {
      return null
    }
    return buildOrderItemsChallenge(currentConcept, activeEntryId)
  }, [activeEntryId, currentConcept, effectiveMode])

  // Match Pairs current batch (4–5 unique concepts from remaining queue)
  const matchBatchConcepts = useMemo(() => {
    if (!isBatchMatch || complete) return []
    const seen = new Set<string>()
    const batch: Concept[] = []
    for (let i = session.currentIndex; i < session.items.length; i++) {
      const cid = session.items[i].conceptId
      if (seen.has(cid)) continue
      const concept = conceptMap.get(cid)
      if (!concept) continue
      seen.add(cid)
      batch.push(concept)
      if (batch.length >= MATCH_BATCH_SIZE) break
    }
    return batch
  }, [complete, conceptMap, isBatchMatch, session.currentIndex, session.items])

  const matchBoard = useMemo(() => {
    if (isSingleCardMatch && currentConcept && activeEntryId) {
      return buildConceptMatchPairsBoard(currentConcept, activeEntryId)
    }
    if (!isBatchMatch || matchBatchConcepts.length === 0) {
      return null
    }
    return buildMatchPairsBoard(
      matchBatchConcepts,
      `${deck.id}_${session.currentIndex}_${matchBatchConcepts.map((c) => c.id).join('_')}`,
    )
  }, [
    activeEntryId,
    currentConcept,
    deck.id,
    isBatchMatch,
    isSingleCardMatch,
    matchBatchConcepts,
    session.currentIndex,
  ])

  const renderedMode: TestMode = useMemo(() => {
    if (!currentConcept) {
      return effectiveMode === 'match_pairs' &&
        matchBoard &&
        matchBoard.leftItems.length > 0
        ? 'match_pairs'
        : 'qa'
    }
    switch (effectiveMode) {
      case 'qa':
      case 'image_question':
        return effectiveMode
      case 'mcq':
        return mcqChoices.length > 0 ? 'mcq' : 'qa'
      case 'fill_blanks':
        return fillChallenge && fillChallenge.targets.length > 0
          ? 'fill_blanks'
          : 'qa'
      case 'match_pairs':
        return matchBoard && matchBoard.leftItems.length > 0
          ? 'match_pairs'
          : 'qa'
      case 'true_false':
        return trueFalseChallenge ? 'true_false' : 'qa'
      case 'order_items':
        return orderChallenge && orderChallenge.correctOrder.length > 0
          ? 'order_items'
          : 'qa'
      default:
        return 'qa'
    }
  }, [
    currentConcept,
    effectiveMode,
    fillChallenge,
    matchBoard,
    mcqChoices.length,
    orderChallenge,
    trueFalseChallenge,
  ])

  const isQaOrImageMode =
    renderedMode === 'qa' || renderedMode === 'image_question'
  const isFlipCardMode =
    isQaOrImageMode && quizSettings.questionStyle === 'flashcards_only'
  const isTypedQaMode =
    isQaOrImageMode && quizSettings.questionStyle !== 'flashcards_only'
  const isFillBlanksMode = renderedMode === 'fill_blanks'

  const progressivePlan = useMemo(() => {
    if (!currentConcept || (!isTypedQaMode && !isFillBlanksMode)) {
      return { enabled: false, tokens: [] }
    }
    return buildProgressiveAnswerPlan(currentConcept, {
      forceFillBlanks: isFillBlanksMode,
    })
  }, [currentConcept, isFillBlanksMode, isTypedQaMode])

  const isUnifiedFillBlanks = isFillBlanksMode && progressivePlan.enabled
  const isInlineTypedMode = isTypedQaMode || isUnifiedFillBlanks
  const isHelperChoiceMode =
    renderedMode === 'mcq' ||
    renderedMode === 'true_false' ||
    renderedMode === 'order_items'

  const trueFalseHintClue = useMemo(() => {
    if (
      renderedMode !== 'true_false' ||
      !currentConcept ||
      !trueFalseChallenge
    ) {
      return null
    }
    return buildTrueFalseHintClue(currentConcept, trueFalseChallenge)
  }, [currentConcept, renderedMode, trueFalseChallenge])

  const isCardResolved =
    Boolean(activeResolution) || session.puddingBreakActive
  const hasSavedBreakExplanation = Boolean(
    currentConcept && currentConcept.remediationNote.trim().length > 0,
  )
  const isPuddingBreakOpen =
    session.puddingBreakActive ||
    (activeResolution !== null && !activeResolution.isCorrect)

  const isHelperChoiceHintDisabled = useMemo(() => {
    if (isCardResolved) return true
    if (renderedMode === 'mcq') {
      const remainingWrong = mcqChoices.filter(
        (c, idx) => !c.isCorrect && !eliminatedMcqIndices.includes(idx),
      ).length
      return (
        eliminatedMcqIndices.length >= Math.max(0, mcqChoices.length - 2) ||
        remainingWrong === 0
      )
    }
    if (renderedMode === 'true_false') {
      return trueFalseHintRevealed || trueFalseHintClue === null
    }
    if (renderedMode === 'order_items') {
      if (!orderChallenge) return true
      const unplacedCount =
        orderChallenge.correctOrder.length - placedChipIds.length
      const hasMismatch = orderChallenge.correctOrder.some(
        (chip, idx) => placedChipIds[idx] !== chip.id,
      )
      return unplacedCount < 2 || !hasMismatch
    }
    return true
  }, [
    eliminatedMcqIndices,
    isCardResolved,
    mcqChoices,
    orderChallenge,
    placedChipIds,
    renderedMode,
    trueFalseHintClue,
    trueFalseHintRevealed,
  ])

  const expression: PurinExpression = useMemo(() => {
    if (complete) return 'celebrate'
    if (
      session.puddingBreakActive ||
      Boolean(wrongMatchPair) ||
      (activeResolution !== null && !activeResolution.isCorrect)
    ) {
      return 'pudding-break'
    }
    if (activeResolution?.isCorrect) {
      return session.streak + 1 >= 2 ? 'streak' : 'happy'
    }
    if (joyfulPulse) {
      return joyfulPulse
    }
    return 'focused'
  }, [
    activeResolution,
    complete,
    joyfulPulse,
    session.puddingBreakActive,
    session.streak,
    wrongMatchPair,
  ])

  const progressPct = useMemo(() => {
    if (session.initialConceptCount === 0) return 0
    return Math.min(
      100,
      Math.round(
        (session.clearedConceptIds.length / session.initialConceptCount) * 100,
      ),
    )
  }, [session.clearedConceptIds.length, session.initialConceptCount])

  const commitReviewRating = useCallback(
    async (
      concept: Concept,
      rating: ReviewRating,
      options?: { autoAdvanceDelayMs?: number; skipFeedback?: boolean },
    ) => {
      const turnGen = turnGenRef.current
      const delay = options?.autoAdvanceDelayMs ?? 0
      if (rating > 1 && delay > 0) {
        pendingAutoAdvanceRatingRef.current = rating
      }

      const now = new Date()
      const startedAt = cardShownAtRef.current || now.getTime()
      const responseTimeMs = Math.max(0, now.getTime() - startedAt)
      const schedulingPatch = scheduleConceptReview(concept, rating, now)

      await persistReviewOutcome({
        conceptId: concept.id,
        deckId: concept.deckId,
        rating,
        renderMode: renderedMode,
        responseTimeMs,
        schedulingPatch,
        wasMissedInSession: session.missedConceptIds.includes(concept.id),
      })

      if (turnGenRef.current !== turnGen) {
        return
      }

      const applyNow = () => {
        setSession((prev) => {
          const result = applyReviewToSession(prev, rating)
          return result.nextState
        })
        if (rating === 1) {
          setShakeKey((k) => k + 1)
        } else {
          if (!options?.skipFeedback) {
            setWobbleKey((k) => k + 1)
          }
          setFlippedEntryId(null)
          clearCardDraftState()
        }
      }

      if (rating === 1) {
        clearJoyfulReaction()
        setMascotReactionKey((k) => k + 1)
        if (!options?.skipFeedback) {
          playPuddingBreakTap()
          triggerHaptic('warning')
        }
        applyNow()
      } else {
        if (!options?.skipFeedback) {
          const nextStreak = session.streak + 1
          playStreakChime(nextStreak)
          triggerHaptic('success')
          setWobbleKey((k) => k + 1)
          triggerJoyfulReaction(nextStreak)
        }
        if (delay > 0) {
          if (explainOpenRef.current || autoAdvanceCancelledRef.current) {
            pendingAutoAdvanceRatingRef.current = null
            setPausedAdvanceRating(rating)
          } else {
            pendingAutoAdvanceRatingRef.current = rating
            advanceTimerRef.current = window.setTimeout(() => {
              advanceTimerRef.current = null
              pendingAutoAdvanceRatingRef.current = null
              setSession((prev) => applyReviewToSession(prev, rating).nextState)
              setFlippedEntryId(null)
              clearCardDraftState()
            }, delay)
          }
        } else {
          pendingAutoAdvanceRatingRef.current = null
          setSession((prev) => applyReviewToSession(prev, rating).nextState)
          setFlippedEntryId(null)
          clearCardDraftState()
        }
      }
    },
    [
      clearCardDraftState,
      clearJoyfulReaction,
      renderedMode,
      session.missedConceptIds,
      session.streak,
      triggerJoyfulReaction,
    ],
  )

  const handleReveal = useCallback(() => {
    if (!currentConcept || !activeEntryId || isFlipped) return
    playPaperFlip()
    triggerHaptic('light')
    setFlippedEntryId(activeEntryId)
  }, [activeEntryId, currentConcept, isFlipped])

  const handleBinaryRate = useCallback(
    async (rating: 1 | 3) => {
      if (!currentConcept || !isFlipped || session.puddingBreakActive) return
      await commitReviewRating(currentConcept, rating)
    },
    [commitReviewRating, currentConcept, isFlipped, session.puddingBreakActive],
  )

  const handleContinueAfterBreak = useCallback(() => {
    if (!session.puddingBreakActive) return
    playPaperFlip()
    triggerHaptic('light')
    setFlippedEntryId(null)
    clearCardDraftState()
    setSession((prev) => dismissPuddingBreak(prev))
  }, [clearCardDraftState, session.puddingBreakActive])

  const handleCheckTypedQa = useCallback(() => {
    if (
      !currentConcept ||
      !activeEntryId ||
      activeResolution ||
      session.puddingBreakActive ||
      !typedQaInput.trim()
    ) {
      return
    }

    if (progressivePlan.enabled) {
      const lockedSet = new Set([...solvedSlotIds, ...hintedRevealSlotIds])
      const { matchedIds, remainingBlankCount } = matchProgressiveInput(
        typedQaInput,
        progressivePlan,
        lockedSet,
      )

      if (matchedIds.length > 0) {
        const matchedSet = new Set(matchedIds)
        setSolvedSlotIds((prev) => [...prev, ...matchedIds])
        setHintedMaskSlotIds((prev) => prev.filter((id) => !matchedSet.has(id)))
        setTypedQaInput('')
        setInputErrorFlash(false)

        if (remainingBlankCount === 0) {
          const earnedRating: ReviewRating = usedHint || usedExplain ? 2 : 3
          setQuizResolution({
            entryId: activeEntryId,
            isCorrect: true,
            skipped: false,
            earnedRating,
          })
          const nextStreak = session.streak + 1
          playStreakChime(nextStreak)
          triggerHaptic('success')
          setWobbleKey((k) => k + 1)
          triggerJoyfulReaction(nextStreak)
          typedQaInputRef.current?.blur()
        } else {
          playPaperFlip()
          triggerHaptic('light')
          typedQaInputRef.current?.focus({ preventScroll: true })
        }
      } else {
        setInputErrorFlash(false)
        requestAnimationFrame(() => {
          setInputShakeKey((k) => k + 1)
          setInputErrorFlash(true)
        })
        if (inputErrorTimerRef.current !== null) {
          window.clearTimeout(inputErrorTimerRef.current)
        }
        inputErrorTimerRef.current = window.setTimeout(() => {
          setInputErrorFlash(false)
          inputErrorTimerRef.current = null
        }, 360)
        playPuddingBreakTap()
        triggerHaptic('warning')
        typedQaInputRef.current?.focus({ preventScroll: true })
      }
      return
    }

    // Non-slot fallback for long unhighlighted paragraph answers (> 6 blankable words):
    // immediately evaluate via evaluateTypedQa() and transition to graded verdict (never shake-loop)
    setInputErrorFlash(false)
    const isCorrect = evaluateTypedQa(typedQaInput, currentConcept)
    const earnedRating: ReviewRating = isCorrect
      ? usedHint || usedExplain
        ? 2
        : 3
      : 1
    setQuizResolution({
      entryId: activeEntryId,
      isCorrect,
      skipped: false,
      earnedRating,
    })
    typedQaInputRef.current?.blur()
    if (isCorrect) {
      const nextStreak = session.streak + 1
      playStreakChime(nextStreak)
      triggerHaptic('success')
      setWobbleKey((k) => k + 1)
      triggerJoyfulReaction(nextStreak)
    } else {
      void commitReviewRating(currentConcept, 1, { autoAdvanceDelayMs: 0 })
    }
  }, [
    activeEntryId,
    activeResolution,
    commitReviewRating,
    currentConcept,
    hintedRevealSlotIds,
    progressivePlan,
    session.puddingBreakActive,
    session.streak,
    solvedSlotIds,
    triggerJoyfulReaction,
    typedQaInput,
    usedExplain,
    usedHint,
  ])

  const handleHintTypedQa = useCallback(() => {
    if (
      !currentConcept ||
      !activeEntryId ||
      activeResolution ||
      session.puddingBreakActive
    ) {
      return
    }
    setUsedHint(true)

    if (progressivePlan.enabled) {
      const lockedSet = new Set([...solvedSlotIds, ...hintedRevealSlotIds])
      const nextSlot = progressivePlan.tokens.find(
        (tok) => tok.isBlankable && !lockedSet.has(tok.id),
      )
      if (!nextSlot) return

      if (!hintedMaskSlotIds.includes(nextSlot.id)) {
        // Step 1: reveal letter mask (e.g. P___________)
        setHintedMaskSlotIds((prev) => [...prev, nextSlot.id])
        triggerHaptic('light')
        typedQaInputRef.current?.focus({ preventScroll: true })
        return
      }

      // Step 2: lock/reveal the full word and advance to next unsolved slot
      const nextHintedReveals = [...hintedRevealSlotIds, nextSlot.id]
      setHintedRevealSlotIds(nextHintedReveals)
      setHintedMaskSlotIds((prev) => prev.filter((id) => id !== nextSlot.id))

      const nextLocked = new Set([...solvedSlotIds, ...nextHintedReveals])
      const remaining = progressivePlan.tokens.filter(
        (tok) => tok.isBlankable && !nextLocked.has(tok.id),
      ).length

      if (remaining === 0) {
        typedQaInputRef.current?.blur()
        if (solvedSlotIds.length === 0) {
          // Every single slot was revealed via Hint -> FSRS rating 1
          setQuizResolution({
            entryId: activeEntryId,
            isCorrect: false,
            skipped: true,
            earnedRating: 1,
          })
          void commitReviewRating(currentConcept, 1, { autoAdvanceDelayMs: 0 })
        } else {
          // User recalled at least one slot themselves -> FSRS rating 2 (Hard)
          setQuizResolution({
            entryId: activeEntryId,
            isCorrect: true,
            skipped: false,
            earnedRating: 2,
          })
          const nextStreak = session.streak + 1
          playStreakChime(nextStreak)
          triggerHaptic('success')
          setWobbleKey((k) => k + 1)
          triggerJoyfulReaction(nextStreak)
        }
      } else {
        playPaperFlip()
        triggerHaptic('light')
        typedQaInputRef.current?.focus({ preventScroll: true })
      }
      return
    }

    // Non-slot mode hint: remediationNote or first 2 words of idealAnswer
    const note = currentConcept.remediationNote.trim()
    if (note) {
      setNonSlotHintText(note)
    } else {
      const words = currentConcept.idealAnswer.trim().split(/\s+/).filter(Boolean)
      const preview = words.slice(0, 2).join(' ')
      setNonSlotHintText(
        words.length > 2
          ? `Starts with: “${preview}…”`
          : `Starts with: “${preview}”`,
      )
    }
    triggerHaptic('light')
    typedQaInputRef.current?.focus({ preventScroll: true })
  }, [
    activeEntryId,
    activeResolution,
    commitReviewRating,
    currentConcept,
    hintedMaskSlotIds,
    hintedRevealSlotIds,
    progressivePlan,
    session.puddingBreakActive,
    session.streak,
    solvedSlotIds,
    triggerJoyfulReaction,
  ])

  const handleRevealTypedQa = useCallback(() => {
    if (
      !currentConcept ||
      !activeEntryId ||
      activeResolution ||
      session.puddingBreakActive
    ) {
      return
    }
    if (progressivePlan.enabled) {
      const lockedSet = new Set([...solvedSlotIds, ...hintedRevealSlotIds])
      const remainingIds = progressivePlan.tokens
        .filter((tok) => tok.isBlankable && !lockedSet.has(tok.id))
        .map((tok) => tok.id)
      setRevealedMissSlotIds(remainingIds)
      setHintedMaskSlotIds([])
    }
    typedQaInputRef.current?.blur()
    setQuizResolution({
      entryId: activeEntryId,
      isCorrect: false,
      skipped: true,
      earnedRating: 1,
    })
    void commitReviewRating(currentConcept, 1, { autoAdvanceDelayMs: 0 })
  }, [
    activeEntryId,
    activeResolution,
    commitReviewRating,
    currentConcept,
    hintedRevealSlotIds,
    progressivePlan,
    session.puddingBreakActive,
    solvedSlotIds,
  ])

  const handleStopExplain = useCallback(() => {
    abortInFlightExplain()
    explainOpenRef.current = false
    setExplainStatus('idle')
    setExplainElapsedSec(0)
    setExplainOpen(false)
  }, [abortInFlightExplain])

  const handleRunExplain = useCallback(async () => {
    if (!currentConcept) return

    const cached = currentConcept.remediationNote.trim()
    if (cached.length >= 20) {
      setExplainText(cached)
      setExplainStatus('ready')
      setExplainError(null)
      return
    }

    if (!hasApiKey()) {
      setExplainStatus('no-key')
      setExplainError(null)
      return
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setExplainStatus('error')
      setExplainError('You appear to be offline. Connect to ask Purin Tutor.')
      return
    }

    abortInFlightExplain()
    const controller = new AbortController()
    explainAbortRef.current = controller
    const conceptId = currentConcept.id

    setExplainStatus('loading')
    setExplainError(null)
    setExplainElapsedSec(0)

    const startedAt = Date.now()
    explainTimerRef.current = window.setInterval(() => {
      setExplainElapsedSec(Math.max(1, Math.floor((Date.now() - startedAt) / 1000)))
    }, 1000)

    try {
      const explanation = await explainConceptInline({
        questionPrompt: currentConcept.questionPrompt,
        idealAnswer: currentConcept.idealAnswer,
        coreTerm: currentConcept.coreTerm,
        deckTitle: deck.title,
        subjectTag: deck.subjectTag,
        signal: controller.signal,
      })

      if (controller.signal.aborted) return

      if (explainTimerRef.current !== null) {
        window.clearInterval(explainTimerRef.current)
        explainTimerRef.current = null
      }
      explainAbortRef.current = null

      setExplainText(explanation)
      setExplainStatus('ready')
      setExplainError(null)

      // Persist into Dexie so future clicks on this card are instant & $0 offline
      void updateConceptContent(conceptId, { remediationNote: explanation })
    } catch (err) {
      if (explainTimerRef.current !== null) {
        window.clearInterval(explainTimerRef.current)
        explainTimerRef.current = null
      }
      explainAbortRef.current = null

      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) {
        return
      }

      setExplainStatus('error')
      setExplainError(formatGeminiError(err))
    }
  }, [abortInFlightExplain, currentConcept, deck.subjectTag, deck.title])

  const handleToggleExplain = useCallback(() => {
    if (!currentConcept) return
    if (explainOpen) {
      explainOpenRef.current = false
      if (explainStatus === 'loading') {
        abortInFlightExplain()
        setExplainStatus('idle')
        setExplainElapsedSec(0)
      }
      setExplainOpen(false)
      return
    }

    explainOpenRef.current = true

    // If an auto-advance timer is pending (e.g. correct MCQ / T-F / Order),
    // immediately cancel it so the card never transitions away while reading or generating
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current)
      advanceTimerRef.current = null
    }
    if (pendingAutoAdvanceRatingRef.current !== null) {
      autoAdvanceCancelledRef.current = true
      setPausedAdvanceRating(pendingAutoAdvanceRatingRef.current)
      pendingAutoAdvanceRatingRef.current = null
    }

    setExplainOpen(true)
    if (!activeResolution && !session.puddingBreakActive) {
      setUsedExplain(true)
    }
    triggerHaptic('light')

    const cached = currentConcept.remediationNote.trim()
    if (cached.length >= 20) {
      setExplainText(cached)
      setExplainStatus('ready')
      setExplainError(null)
      return
    }

    if (explainText.trim().length >= 20) {
      setExplainStatus('ready')
      setExplainError(null)
      return
    }

    void handleRunExplain()
  }, [
    abortInFlightExplain,
    activeResolution,
    currentConcept,
    explainOpen,
    explainStatus,
    explainText,
    handleRunExplain,
    session.puddingBreakActive,
  ])

  const handleExplainInsideBreak = useCallback(() => {
    if (!currentConcept) return
    triggerHaptic('light')
    void handleRunExplain()
  }, [currentConcept, handleRunExplain])

  const handleResumePausedAdvance = useCallback(() => {
    if (pausedAdvanceRating === null) return
    const ratingToApply = pausedAdvanceRating
    playPaperFlip()
    triggerHaptic('light')
    setPausedAdvanceRating(null)
    setSession((prev) => applyReviewToSession(prev, ratingToApply).nextState)
    setFlippedEntryId(null)
    clearCardDraftState()
  }, [clearCardDraftState, pausedAdvanceRating])

  const handleAdvanceAfterTypedCorrect = useCallback(() => {
    if (
      !currentConcept ||
      !activeResolution?.isCorrect ||
      session.puddingBreakActive
    ) {
      return
    }
    playPaperFlip()
    triggerHaptic('light')
    const ratingToCommit: ReviewRating = activeResolution.earnedRating ?? 3
    void commitReviewRating(currentConcept, ratingToCommit, {
      autoAdvanceDelayMs: 0,
      skipFeedback: true,
    })
  }, [
    activeResolution,
    commitReviewRating,
    currentConcept,
    session.puddingBreakActive,
  ])

  // --- Interactive Mode Handlers (Auto-Graded) ---
  const handleSelectMcq = useCallback(
    (choice: McqChoice, choiceIdx?: number) => {
      if (
        !currentConcept ||
        !activeEntryId ||
        activeResolution ||
        session.puddingBreakActive
      ) {
        return
      }

      const idx =
        choiceIdx ??
        mcqChoices.findIndex((candidate) => candidate.id === choice.id)
      if (idx !== -1 && eliminatedMcqIndices.includes(idx)) {
        return
      }

      const earnedRating: ReviewRating = choice.isCorrect
        ? usedHint || usedExplain
          ? 2
          : 3
        : 1

      setQuizResolution({
        entryId: activeEntryId,
        isCorrect: choice.isCorrect,
        selectedChoiceId: choice.id,
        earnedRating,
      })

      void commitReviewRating(currentConcept, earnedRating, {
        autoAdvanceDelayMs: choice.isCorrect ? 650 : 0,
      })
    },
    [
      activeEntryId,
      activeResolution,
      commitReviewRating,
      currentConcept,
      eliminatedMcqIndices,
      mcqChoices,
      session.puddingBreakActive,
      usedExplain,
      usedHint,
    ],
  )

  const handleCheckFillBlanks = useCallback(() => {
    if (
      !currentConcept ||
      !activeEntryId ||
      !fillChallenge ||
      activeResolution ||
      session.puddingBreakActive
    ) {
      return
    }

    const evaluation = evaluateFillBlanks(blankInputs, fillChallenge.targets)
    setQuizResolution({
      entryId: activeEntryId,
      isCorrect: evaluation.isCorrect,
      blankResults: evaluation.blankResults,
    })

    void commitReviewRating(currentConcept, evaluation.isCorrect ? 3 : 1, {
      autoAdvanceDelayMs: evaluation.isCorrect ? 750 : 0,
    })
  }, [
    activeEntryId,
    activeResolution,
    blankInputs,
    commitReviewRating,
    currentConcept,
    fillChallenge,
    session.puddingBreakActive,
  ])

  const handleSelectTrueFalse = useCallback(
    (pickedTrue: boolean) => {
      if (
        !currentConcept ||
        !activeEntryId ||
        !trueFalseChallenge ||
        activeResolution ||
        session.puddingBreakActive
      ) {
        return
      }

      const isCorrect = pickedTrue === trueFalseChallenge.expectedIsTrue
      const earnedRating: ReviewRating = isCorrect
        ? usedHint || usedExplain
          ? 2
          : 3
        : 1

      setQuizResolution({
        entryId: activeEntryId,
        isCorrect,
        pickedTrueFalse: pickedTrue,
        earnedRating,
      })

      void commitReviewRating(currentConcept, earnedRating, {
        autoAdvanceDelayMs: isCorrect ? 650 : 0,
      })
    },
    [
      activeEntryId,
      activeResolution,
      commitReviewRating,
      currentConcept,
      session.puddingBreakActive,
      trueFalseChallenge,
      usedExplain,
      usedHint,
    ],
  )

  const handleCheckOrder = useCallback(
    (orderedIds: string[]) => {
      if (
        !currentConcept ||
        !activeEntryId ||
        !orderChallenge ||
        activeResolution ||
        session.puddingBreakActive
      ) {
        return
      }

      const chipById = new Map<string, OrderChip>()
      for (const chip of orderChallenge.correctOrder) {
        chipById.set(chip.id, chip)
      }

      const isCorrect =
        orderedIds.length === orderChallenge.correctOrder.length &&
        orderedIds.every((id, idx) => chipById.get(id)?.correctIndex === idx)

      const earnedRating: ReviewRating = isCorrect
        ? usedHint || usedExplain
          ? 2
          : 3
        : 1

      setQuizResolution({
        entryId: activeEntryId,
        isCorrect,
        earnedRating,
      })

      void commitReviewRating(currentConcept, earnedRating, {
        autoAdvanceDelayMs: isCorrect ? 750 : 0,
      })
    },
    [
      activeEntryId,
      activeResolution,
      commitReviewRating,
      currentConcept,
      orderChallenge,
      session.puddingBreakActive,
      usedExplain,
      usedHint,
    ],
  )

  const handleHintHelperChoice = useCallback(() => {
    if (
      !currentConcept ||
      !activeEntryId ||
      activeResolution ||
      session.puddingBreakActive
    ) {
      return
    }

    if (renderedMode === 'mcq') {
      if (eliminatedMcqIndices.length >= Math.max(0, mcqChoices.length - 2)) {
        return
      }
      const nextIdx = pickNextEliminatedMcqIndex(
        mcqChoices,
        eliminatedMcqIndices,
        activeEntryId,
      )
      if (nextIdx === null) return
      setEliminatedMcqIndices((prev) => [...prev, nextIdx])
      setUsedHint(true)
      triggerHaptic('light')
      return
    }

    if (renderedMode === 'true_false') {
      if (trueFalseHintRevealed || trueFalseHintClue === null) return
      setTrueFalseHintRevealed(true)
      setUsedHint(true)
      triggerHaptic('light')
      return
    }

    if (renderedMode === 'order_items' && orderChallenge) {
      const unplacedCount =
        orderChallenge.correctOrder.length - placedChipIds.length
      if (unplacedCount < 2) return
      const targetIdx = orderChallenge.correctOrder.findIndex(
        (chip, idx) => placedChipIds[idx] !== chip.id,
      )
      if (targetIdx === -1) return
      const expectedId = orderChallenge.correctOrder[targetIdx].id
      const prefix = placedChipIds.slice(0, targetIdx)
      const rest = placedChipIds
        .slice(targetIdx)
        .filter((id) => id !== expectedId)
      const nextPlaced = [...prefix, expectedId, ...rest]
      setPlacedChipIds(nextPlaced)
      setOrderLockedCount((prev) => Math.max(prev, targetIdx + 1))
      setUsedHint(true)
      playPaperFlip()
      triggerHaptic('light')
    }
  }, [
    activeEntryId,
    activeResolution,
    currentConcept,
    eliminatedMcqIndices,
    mcqChoices,
    orderChallenge,
    placedChipIds,
    renderedMode,
    session.puddingBreakActive,
    trueFalseHintClue,
    trueFalseHintRevealed,
  ])

  const handleRevealHelperChoice = useCallback(() => {
    if (
      !currentConcept ||
      !activeEntryId ||
      activeResolution ||
      session.puddingBreakActive
    ) {
      return
    }

    if (renderedMode === 'order_items' && orderChallenge) {
      setPlacedChipIds(orderChallenge.correctOrder.map((chip) => chip.id))
    }

    setQuizResolution({
      entryId: activeEntryId,
      isCorrect: false,
      skipped: true,
      earnedRating: 1,
    })

    void commitReviewRating(currentConcept, 1, { autoAdvanceDelayMs: 0 })
  }, [
    activeEntryId,
    activeResolution,
    commitReviewRating,
    currentConcept,
    orderChallenge,
    renderedMode,
    session.puddingBreakActive,
  ])

  const handleTapPoolChip = (chipId: string) => {
    if (activeResolution || session.puddingBreakActive || !orderChallenge) return
    if (placedChipIds.includes(chipId)) return
    const next = [...placedChipIds, chipId]
    setPlacedChipIds(next)
    triggerHaptic('light')
    if (next.length === orderChallenge.correctOrder.length) {
      handleCheckOrder(next)
    }
  }

  const handleRemovePlacedChip = (chipId: string) => {
    if (activeResolution || session.puddingBreakActive) return
    const idx = placedChipIds.indexOf(chipId)
    if (idx === -1 || idx < orderLockedCount) return
    setPlacedChipIds((prev) => prev.filter((id) => id !== chipId))
  }

  // --- Match Pairs Board Handler ---
  const completeMatchBatch = useCallback(
    async (batch: Concept[], missedIds: string[]) => {
      const now = new Date()
      const startedAt = cardShownAtRef.current || now.getTime()
      const perCardMs = Math.max(
        0,
        Math.round((now.getTime() - startedAt) / Math.max(1, batch.length)),
      )
      const missedSet = new Set(missedIds)

      for (const concept of batch) {
        const rating: ReviewRating = missedSet.has(concept.id) ? 1 : 3
        const schedulingPatch = scheduleConceptReview(concept, rating, now)
        await persistReviewOutcome({
          conceptId: concept.id,
          deckId: concept.deckId,
          rating,
          renderMode: 'match_pairs',
          responseTimeMs: perCardMs,
          schedulingPatch,
          wasMissedInSession:
            session.missedConceptIds.includes(concept.id) ||
            missedSet.has(concept.id),
        })
      }

      advanceTimerRef.current = window.setTimeout(() => {
        setSession((prev) => {
          const clearedSet = new Set(prev.clearedConceptIds)
          for (const c of batch) clearedSet.add(c.id)
          const nextMissedSet = new Set(prev.missedConceptIds)
          for (const id of missedIds) nextMissedSet.add(id)
          return {
            ...prev,
            currentIndex: Math.min(
              prev.items.length,
              prev.currentIndex + batch.length,
            ),
            clearedConceptIds: Array.from(clearedSet),
            missedConceptIds: Array.from(nextMissedSet),
            streak: missedIds.length === 0 ? prev.streak + batch.length : 0,
            totalReviews: prev.totalReviews + batch.length,
            puddingBreakActive: false,
          }
        })
        setSelectedLeftId(null)
        setSelectedRightId(null)
        setMatchedConceptIds([])
        setMissedMatchIds([])
        setWrongMatchPair(null)
      }, 650)
    },
    [session.missedConceptIds],
  )

  const evaluateMatchSelection = useCallback(
    (leftId: string, rightId: string) => {
      if (!matchBoard) return
      const leftItem = matchBoard.leftItems.find((i) => i.id === leftId)
      const rightItem = matchBoard.rightItems.find((i) => i.id === rightId)
      if (!leftItem || !rightItem) return

      if (leftItem.conceptId === rightItem.conceptId) {
        const nextMatched = [...matchedConceptIds, leftItem.conceptId]
        setMatchedConceptIds(nextMatched)
        setSelectedLeftId(null)
        setSelectedRightId(null)
        setWobbleKey((k) => k + 1)
        const nextStreak = session.streak + nextMatched.length
        playStreakChime(nextStreak)
        triggerHaptic('success')
        triggerJoyfulReaction(nextStreak)

        if (nextMatched.length >= matchBoard.conceptIds.length) {
          if (isSingleCardMatch && currentConcept) {
            const isClean = missedMatchIds.length === 0
            void commitReviewRating(currentConcept, isClean ? 3 : 1, {
              autoAdvanceDelayMs: isClean ? 650 : 0,
            })
          } else {
            void completeMatchBatch(matchBatchConcepts, missedMatchIds)
          }
        }
      } else {
        clearJoyfulReaction()
        setMascotReactionKey((k) => k + 1)
        setWrongMatchPair({ leftId, rightId })
        setMissedMatchIds((prev) =>
          prev.includes(leftItem.conceptId)
            ? prev
            : [...prev, leftItem.conceptId],
        )
        setShakeKey((k) => k + 1)
        playPuddingBreakTap()
        triggerHaptic('warning')

        wrongMatchTimerRef.current = window.setTimeout(() => {
          setWrongMatchPair(null)
          setSelectedLeftId(null)
          setSelectedRightId(null)
        }, 480)
      }
    },
    [
      clearJoyfulReaction,
      commitReviewRating,
      completeMatchBatch,
      currentConcept,
      isSingleCardMatch,
      matchBatchConcepts,
      matchBoard,
      matchedConceptIds,
      missedMatchIds,
      session.streak,
      triggerJoyfulReaction,
    ],
  )

  const handleSelectMatchTile = (side: 'left' | 'right', tileId: string) => {
    if (wrongMatchPair) return
    if (side === 'left') {
      if (selectedRightId) {
        evaluateMatchSelection(tileId, selectedRightId)
      } else {
        setSelectedLeftId((prev) => (prev === tileId ? null : tileId))
      }
    } else {
      if (selectedLeftId) {
        evaluateMatchSelection(selectedLeftId, tileId)
      } else {
        setSelectedRightId((prev) => (prev === tileId ? null : tileId))
      }
    }
  }

  // Auto-focus the inline typed input whenever a new unsubmitted card appears
  useEffect(() => {
    if (
      !isInlineTypedMode ||
      activeResolution ||
      session.puddingBreakActive ||
      isEditing ||
      settingsOpen ||
      complete ||
      !activeEntryId
    ) {
      return
    }
    const frame = requestAnimationFrame(() => {
      typedQaInputRef.current?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [
    activeEntryId,
    activeResolution,
    complete,
    isEditing,
    isInlineTypedMode,
    session.puddingBreakActive,
    settingsOpen,
  ])

  // Desktop keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditing || settingsOpen) return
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
        } else if (pausedAdvanceRating !== null) {
          handleResumePausedAdvance()
        } else if (isInlineTypedMode && activeResolution?.isCorrect) {
          handleAdvanceAfterTypedCorrect()
        } else if (isFlipCardMode && !isFlipped && currentConcept) {
          handleReveal()
        }
        return
      }

      if (event.key === 'Enter') {
        if (session.puddingBreakActive) {
          event.preventDefault()
          handleContinueAfterBreak()
          return
        }
        if (pausedAdvanceRating !== null) {
          event.preventDefault()
          handleResumePausedAdvance()
          return
        }
        if (isInlineTypedMode && activeResolution?.isCorrect) {
          event.preventDefault()
          handleAdvanceAfterTypedCorrect()
          return
        }
      }

      if (event.key === 'e' || event.key === 'E') {
        if (currentConcept && !isBatchMatch) {
          event.preventDefault()
          setIsEditing(true)
        }
        return
      }

      // Flashcards-only flipped binary rating: 1 = Still Learning, 2 = Got It!
      if (
        isFlipCardMode &&
        isFlipped &&
        !session.puddingBreakActive &&
        currentConcept
      ) {
        if (event.key === '1') {
          event.preventDefault()
          void handleBinaryRate(1)
        } else if (event.key === '2' || event.key === 'Enter') {
          event.preventDefault()
          void handleBinaryRate(3)
        }
        return
      }

      // MCQ shortcuts 1-4
      if (
        renderedMode === 'mcq' &&
        !activeResolution &&
        !session.puddingBreakActive &&
        currentConcept &&
        mcqChoices.length > 0
      ) {
        const idx = Number(event.key) - 1
        if (idx >= 0 && idx < mcqChoices.length) {
          event.preventDefault()
          handleSelectMcq(mcqChoices[idx], idx)
        }
        return
      }

      // True or False shortcuts: 1/T = True, 2/F = False
      if (
        renderedMode === 'true_false' &&
        !activeResolution &&
        !session.puddingBreakActive &&
        currentConcept &&
        trueFalseChallenge
      ) {
        if (event.key === '1' || event.key === 't' || event.key === 'T') {
          event.preventDefault()
          handleSelectTrueFalse(true)
        } else if (
          event.key === '2' ||
          event.key === 'f' ||
          event.key === 'F'
        ) {
          event.preventDefault()
          handleSelectTrueFalse(false)
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    activeResolution,
    currentConcept,
    handleAdvanceAfterTypedCorrect,
    handleBinaryRate,
    handleContinueAfterBreak,
    handleResumePausedAdvance,
    handleReveal,
    handleSelectMcq,
    handleSelectTrueFalse,
    isBatchMatch,
    isEditing,
    isFlipCardMode,
    isFlipped,
    isInlineTypedMode,
    mcqChoices,
    pausedAdvanceRating,
    renderedMode,
    session.puddingBreakActive,
    settingsOpen,
    trueFalseChallenge,
  ])

  const activeModeMeta = getTestModeMeta(testMode)
  const effectiveModeMeta = getTestModeMeta(renderedMode)
  const imageConceptCount = useMemo(
    () => filterImageConcepts(concepts).length,
    [concepts],
  )
  const orderConceptCount = useMemo(
    () => filterOrderConcepts(concepts).length,
    [concepts],
  )
  const dueConceptCount = useMemo(
    () => concepts.filter((c) => c.due <= nowMs).length,
    [concepts, nowMs],
  )

  // Compact Gizmo-style Mode Dropdown rendered inside the unified study top bar
  const renderModeSwitcher = () => {
    const modeMenuContent = (
      <>
        <button
          type="button"
          className="mode-switcher-backdrop"
          aria-label="Close test mode menu"
          onClick={() => setModeMenuOpen(false)}
        />
        <div
          ref={modeMenuSheetRef}
          className="mode-switcher-menu mode-switcher-menu--right anim-pop-in"
          role="menu"
          aria-label="Switch test mode"
        >
          <div className="mode-switcher-sheet-title" aria-hidden="true">
            Test Mode
          </div>
          <div className="mode-switcher-list">
            {TEST_MODES.map((mode) => {
              const isDisabled =
                (mode.id === 'image_question' && imageConceptCount === 0) ||
                (mode.id === 'order_items' && orderConceptCount === 0)
              const isSelected = testMode === mode.id
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  disabled={isDisabled}
                  className="mode-switcher-item"
                  data-active={isSelected ? 'true' : 'false'}
                  onClick={() => handleSwitchMode(mode.id)}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      minWidth: 0,
                    }}
                  >
                    <span className="mode-switcher-icon">
                      {renderTestModeIcon(mode.id, 16)}
                    </span>
                    <span
                      style={{
                        display: 'inline-flex',
                        flexDirection: 'column',
                        alignItems: 'flex-start',
                        gap: '1px',
                        minWidth: 0,
                      }}
                    >
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <span>{mode.label}</span>
                        {mode.id === 'image_question' && (
                          <span
                            className="pill-caramel"
                            style={{ padding: '1px 7px', fontSize: '0.68rem' }}
                          >
                            {imageConceptCount} img
                          </span>
                        )}
                        {mode.id === 'order_items' && orderConceptCount > 0 && (
                          <span
                            className="pill-caramel"
                            style={{ padding: '1px 7px', fontSize: '0.68rem' }}
                          >
                            {orderConceptCount} seq
                          </span>
                        )}
                      </span>
                      {mode.id === 'order_items' && orderConceptCount === 0 && (
                        <span
                          style={{
                            fontFamily: 'var(--font-body)',
                            fontWeight: 500,
                            fontSize: '0.68rem',
                            opacity: 0.72,
                          }}
                        >
                          No sequence cards
                        </span>
                      )}
                    </span>
                  </span>
                  {isSelected && <CheckIcon size={14} />}
                </button>
              )
            })}
          </div>
        </div>
      </>
    )

    return (
      <div
        className="mode-switcher-wrap"
        data-open={modeMenuOpen ? 'true' : 'false'}
        ref={modeMenuRef}
      >
        <button
          type="button"
          className="mode-switcher-pill study-mode-pill-compact"
          aria-haspopup="menu"
          aria-expanded={modeMenuOpen}
          title={`Test mode: ${activeModeMeta.label}`}
          onClick={() => setModeMenuOpen((v) => !v)}
        >
          <span>{getCompactModeLabel(testMode)}</span>
          <ChevronDownIcon size={13} />
        </button>

        {modeMenuOpen && (
          <MobileSheetPortal>{modeMenuContent}</MobileSheetPortal>
        )}
      </div>
    )
  }

  const renderUnifiedTopBar = (showProgress: boolean) => (
    <header
      className={`study-unified-topbar${modeMenuOpen ? ' dropdown-elevated' : ''}`}
    >
      <button
        type="button"
        className="btn-icon--ghost"
        onClick={onClose}
        aria-label="Exit study session"
        title="Exit study session"
      >
        <CloseIcon size={18} />
      </button>

      {showProgress ? (
        <div className="study-topbar-center">
          <PuddingMeterTrack
            progressPct={progressPct}
            wobbleKey={wobbleKey}
            size={24}
            slim
            showRunner
            className="study-topbar-meter"
            ariaLabel={`Session progress ${progressPct}%`}
          />
          <span
            className="study-progress-counter"
            title={`${deck.title} — ${session.clearedConceptIds.length} of ${session.initialConceptCount} cleared`}
          >
            {session.clearedConceptIds.length}/{session.initialConceptCount}
          </span>
        </div>
      ) : (
        <span
          style={{
            flex: '1 1 auto',
            textAlign: 'center',
            fontFamily: 'var(--font-display)',
            fontWeight: 900,
            fontSize: 'var(--text-base)',
            color: 'var(--ink-primary)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            minWidth: 0,
          }}
        >
          {deck.title}
        </span>
      )}

      <div className="study-topbar-right">
        {showProgress && (
          <>
            {renderModeSwitcher()}
            <button
              type="button"
              className="btn-icon--ghost"
              aria-label="Quiz settings"
              title="Quiz settings"
              onClick={() => {
                setModeMenuOpen(false)
                setNowMs(Date.now())
                setSettingsOpen(true)
              }}
            >
              <SettingsIcon size={17} />
            </button>
          </>
        )}

        <button
          type="button"
          className="btn-icon--ghost study-topbar-util-btn"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute study chimes' : 'Mute study chimes'}
          aria-pressed={!muted}
          title={muted ? 'Sound Muted' : 'Sound On'}
        >
          {muted ? <VolumeOffIcon size={17} /> : <VolumeOnIcon size={17} />}
        </button>

        <button
          type="button"
          className="btn-icon--ghost study-topbar-util-btn"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'Night Roasted Caramel' : 'Day Custard'} theme`}
          title={
            theme === 'light' ? 'Night Roasted Caramel' : 'Day Custard'
          }
        >
          {theme === 'light' ? <MoonIcon size={17} /> : <SunIcon size={17} />}
        </button>
      </div>
    </header>
  )

  // Empty Deck, No Image Cards, No Sequence Cards, or No Due Cards (when scope === 'due') State
  if (effectiveConcepts.length === 0 || session.initialConceptCount === 0) {
    const isImageEmpty = testMode === 'image_question' && concepts.length > 0
    const isOrderEmpty = testMode === 'order_items' && concepts.length > 0
    const isDueEmpty =
      !isImageEmpty &&
      !isOrderEmpty &&
      effectiveConcepts.length > 0 &&
      quizSettings.cardScope === 'due'
    return (
      <>
        {renderUnifiedTopBar(false)}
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
            {isDueEmpty ? (
              <PurinSticker
                name="relaxing"
                size={96}
                animation="relax"
                alt="Pompompurin relaxing with headphones"
              />
            ) : (
              <SleepingPurinMuffin width={200} />
            )}
            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-xl)',
              }}
            >
              {isImageEmpty
                ? 'No Image Cards Yet'
                : isOrderEmpty
                  ? 'No Sequence Cards Yet'
                  : isDueEmpty
                    ? 'All Due Cards Caught Up!'
                    : deck.title}
            </h2>
            <p
              style={{
                margin: 0,
                maxWidth: '38ch',
                color: 'var(--ink-secondary)',
                lineHeight: 'var(--leading-relaxed)',
              }}
            >
              {isImageEmpty
                ? 'Attach an image when adding or editing a card to practice in Image question mode.'
                : isOrderEmpty
                  ? 'Add an Order Items card to practice sequencing steps in this deck.'
                  : isDueEmpty
                    ? 'Nap time! None of these cards are due right now. Switch to All cards or Shuffle to keep practicing.'
                    : 'Purin & Muffin are waiting! Drop your notes to cook up a study deck.'}
            </p>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: 'var(--space-3)',
              }}
            >
              {(isImageEmpty || isOrderEmpty) && (
                <button
                  type="button"
                  className="btn-pudding"
                  onClick={() => handleSwitchMode('qa')}
                >
                  <span>Switch to Q&amp;A</span>
                </button>
              )}
              {isDueEmpty && (
                <>
                  <button
                    type="button"
                    className="btn-pudding"
                    onClick={() =>
                      handleApplyQuizSettings({
                        ...quizSettings,
                        cardScope: 'all',
                      })
                    }
                  >
                    <span>Study All Cards ({effectiveConcepts.length})</span>
                  </button>
                  <button
                    type="button"
                    className="btn-stationery"
                    onClick={() => {
                      setNowMs(Date.now())
                      setSettingsOpen(true)
                    }}
                  >
                    <SettingsIcon size={16} />
                    <span>Quiz Settings</span>
                  </button>
                </>
              )}
              <button
                type="button"
                className={
                  isImageEmpty || isOrderEmpty || isDueEmpty
                    ? 'btn-stationery'
                    : 'btn-pudding'
                }
                onClick={onClose}
              >
                <span>Back to Deck</span>
              </button>
            </div>
          </section>
        </main>
        <div
          className="purin-bottom-dock purin-bottom-dock--overlay"
          aria-hidden="true"
        />
        {settingsOpen && (
          <QuizSettingsModal
            settings={quizSettings}
            totalCardCount={concepts.length}
            dueCardCount={dueConceptCount}
            onChange={handleApplyQuizSettings}
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </>
    )
  }

  // Session Complete State
  if (complete || (!currentConcept && testMode !== 'match_pairs')) {
    return (
      <>
        {renderUnifiedTopBar(false)}
        <main className="purin-stage" style={{ justifyContent: 'center' }}>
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
            <PurinSticker
              name="graduate"
              size={112}
              animation="graduate"
              alt="Pompompurin celebrating session completion"
            />
            <span className="pill-matcha">Session Complete</span>
              <h2
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 900,
                  fontSize: 'var(--text-xl)',
                }}
              >
                {session.totalReviews > 0
                  ? 'Nice work! Stack cleared. Streak +1'
                  : 'Stack cleared! Keep the streak rolling.'}
              </h2>
              <p
                style={{
                  margin: 0,
                  color: 'var(--ink-secondary)',
                  fontSize: 'var(--text-sm)',
                }}
              >
                Completed {session.totalReviews}{' '}
                {session.totalReviews === 1 ? 'review' : 'reviews'} in{' '}
                {activeModeMeta.shortLabel} mode.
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
                  onClick={() => setTeachBackOpen(true)}
                >
                  <TeachBackIcon size={17} />
                  <span>Teach-Back Mode</span>
                </button>
                <button
                  type="button"
                  className="btn-stationery"
                  onClick={handleRestartAll}
                >
                  Practice Again ({effectiveConcepts.length})
                </button>
                <button
                  type="button"
                  className="btn-stationery"
                  onClick={onClose}
                >
                  <span>Done</span>
                </button>
              </div>
            </section>
        </main>
        <div
          className="purin-bottom-dock purin-bottom-dock--overlay"
          aria-hidden="true"
        />
        {teachBackOpen && (
          <FeynmanTeachBackModal
            deck={deck}
            concepts={concepts}
            onClose={() => setTeachBackOpen(false)}
            onPracticeConcept={handlePracticeFocusedConcept}
            onOpenAiSettings={onOpenAiSettings}
          />
        )}
      </>
    )
  }

  const reinsertOffset = session.lastReinsertOffset ?? 3

  const renderCardStatusPill = () => {
    if (!currentConcept) return null
    if ((currentQueueItem?.attemptCount ?? 1) > 1) {
      return <span className="mastery-pill mastery-pill--retry">Retry</span>
    }
    const status = getConceptMasteryStatus(currentConcept)
    if (status === 'mastered') {
      return (
        <span className="mastery-pill mastery-pill--mastered">
          <CheckIcon size={12} />
          <span>Mastered</span>
        </span>
      )
    }
    if (status === 'learning') {
      return (
        <span className="mastery-pill mastery-pill--learning">Learning</span>
      )
    }
    return <span className="mastery-pill mastery-pill--new">New</span>
  }

  const showBreakExplainTrigger =
    !hasSavedBreakExplanation &&
    explainStatus === 'idle' &&
    explainText.trim().length === 0

  const renderBreakExplainTrigger = () => {
    if (!showBreakExplainTrigger) return null
    return (
      <button
        type="button"
        className="study-helper-pill study-helper-pill--compact"
        onClick={handleExplainInsideBreak}
      >
        <ExplainFlameIcon size={14} />
        <span>Explain</span>
      </button>
    )
  }

  const renderBreakExplanationContent = (fallbackCopy?: string) => {
    if (!currentConcept) return null
    const resolvedExplanation =
      currentConcept.remediationNote.trim() ||
      (explainStatus === 'ready' ? explainText.trim() : '')

    if (resolvedExplanation) {
      return (
        <p className="pudding-break-explanation-text">{resolvedExplanation}</p>
      )
    }

    if (explainStatus === 'loading') {
      return (
        <div
          className="study-explain-row pudding-break-explain-state"
          role="status"
        >
          <div className="study-explain-loading-lead">
            <PurinSticker
              name="quiz-loading"
              size={44}
              animation="megaphone"
              decorative
            />
            <span className="study-explain-status-text">
              {explainElapsedSec > 0
                ? `Explaining... ${explainElapsedSec}s`
                : 'Explaining...'}
            </span>
          </div>
          <button
            type="button"
            className="btn-ghost"
            style={{
              minHeight: '30px',
              padding: '0 10px',
              fontSize: 'var(--text-xs)',
            }}
            onClick={handleStopExplain}
          >
            Stop
          </button>
        </div>
      )
    }

    if (explainStatus === 'no-key') {
      return (
        <div className="study-explain-row pudding-break-explain-state">
          <span className="study-explain-status-text">
            Add a free Gemini AI key to explain cards inline.
          </span>
          {onOpenAiSettings && (
            <button
              type="button"
              className="btn-stationery"
              style={{
                minHeight: '30px',
                padding: '0 11px',
                fontSize: 'var(--text-xs)',
              }}
              onClick={() => onOpenAiSettings()}
            >
              Add AI Key
            </button>
          )}
        </div>
      )
    }

    if (explainStatus === 'error') {
      return (
        <div className="study-explain-row pudding-break-explain-state">
          <span className="study-explain-error-text">
            {explainError ?? 'Could not load explanation.'}
          </span>
          <button
            type="button"
            className="btn-stationery"
            style={{
              minHeight: '30px',
              padding: '0 11px',
              fontSize: 'var(--text-xs)',
            }}
            onClick={() => void handleRunExplain()}
          >
            Try Again
          </button>
        </div>
      )
    }

    if (fallbackCopy) {
      return <p className="pudding-break-explanation-text">{fallbackCopy}</p>
    }

    return null
  }

  const showStandaloneExplainDrawer = explainOpen && !isPuddingBreakOpen
  const showStudyTypedControls =
    Boolean(currentConcept) &&
    (((isInlineTypedMode || isHelperChoiceMode) && !isPuddingBreakOpen) ||
      showStandaloneExplainDrawer)

  return (
    <>
      {renderUnifiedTopBar(true)}

      <div className="study-focus-column">
        {/* Soul Anchor: Active Study Card with Paws Over the Border */}
        <main className="study-card-center">
        <div className="card-stage-wrapper">
          <div className="peeking-purin-head-layer">
            <PeekingPurinHead
              expression={expression}
              reactionKey={mascotReactionKey}
            />
          </div>
          <div className="peeking-purin-paws-layer">
            <PeekingPurinPaws />
          </div>

          {isFlipCardMode && currentConcept ? (
            /* Q&A (Default) & Image Question: 3D Flip Card */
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
                      <span className="pill-caramel">
                        {effectiveModeMeta.shortLabel}
                      </span>
                      {renderCardStatusPill()}
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 'var(--space-2)',
                      }}
                    >
                      <button
                        type="button"
                        className="btn-icon--ghost"
                        aria-label="Edit card (E)"
                        title="Edit card (E)"
                        onClick={() => setIsEditing(true)}
                      >
                        <StudioIcon size={17} />
                      </button>
                    </div>
                  </header>

                  <div
                    style={{
                      flex: '1 1 auto',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center',
                      alignItems: 'center',
                      paddingBlock: 'var(--space-2)',
                    }}
                  >
                    {currentConcept.imageDataUrl && (
                      <img
                        src={currentConcept.imageDataUrl}
                        alt={currentConcept.questionPrompt}
                        className="card-attached-image study-image-frame"
                      />
                    )}
                    <p className="study-prompt-centered">
                      {currentConcept.questionPrompt}
                    </p>
                  </div>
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
                      <span className="pill-matcha">Answer</span>
                      {renderCardStatusPill()}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 'var(--space-2)',
                      }}
                    >
                      <button
                        type="button"
                        className="btn-icon--ghost"
                        aria-label="Edit card (E)"
                        title="Edit card (E)"
                        onClick={() => setIsEditing(true)}
                      >
                        <StudioIcon size={17} />
                      </button>
                    </div>
                  </header>

                  <div
                    style={{
                      flex: '1 1 auto',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center',
                      paddingBlock: 'var(--space-2)',
                    }}
                  >
                    <p className="qa-back-question">
                      {currentConcept.questionPrompt}
                    </p>

                    <hr className="qa-back-divider" />

                    <p className="qa-back-answer">
                      {currentConcept.idealAnswer}
                    </p>
                  </div>

                  {session.puddingBreakActive && (
                    <div
                      className="pudding-break-drawer anim-drawer-unfold"
                      role="status"
                    >
                      <div className="pudding-break-drawer-header">
                        <div
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontWeight: 900,
                            fontSize: 'var(--text-sm)',
                            color: 'var(--state-apricot)',
                          }}
                        >
                          Pudding break! We&apos;ll bring this card back in{' '}
                          {reinsertOffset}{' '}
                          {reinsertOffset === 1 ? 'card' : 'cards'}.
                        </div>
                        {renderBreakExplainTrigger()}
                      </div>
                      {renderBreakExplanationContent(
                        'Take a calm breath, picture the answer above, and we will revisit it shortly.',
                      )}
                    </div>
                  )}
                </article>
              </div>
            </div>
          ) : (
            /* Auto-Graded Interactive Quiz Card */
            <article
              key={shakeKey > 0 ? `quiz_shake_${shakeKey}` : 'quiz_steady'}
              className={`card-stationery study-quiz-card ${shakeKey > 0 && (session.puddingBreakActive || Boolean(wrongMatchPair)) ? 'anim-shake' : ''}`}
            >
              <header
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 'var(--space-2)',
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
                  <span className="pill-sky">
                    {effectiveModeMeta.shortLabel}
                  </span>
                  {!isBatchMatch && renderCardStatusPill()}
                </div>

                {currentConcept && !isBatchMatch && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-2)',
                    }}
                  >
                    <button
                      type="button"
                      className="btn-icon--ghost"
                      aria-label="Edit card (E)"
                      title="Edit card (E)"
                      onClick={() => setIsEditing(true)}
                    >
                      <StudioIcon size={17} />
                    </button>
                  </div>
                )}
              </header>

              {/* MODE 1B / UNIFIED FILL BLANKS: TYPED ACTIVE RECALL WITH PROGRESSIVE SLOTS */}
              {isInlineTypedMode && currentConcept && (
                <div
                  style={{
                    flex: '1 1 auto',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: '16px',
                  }}
                >
                  {currentConcept.imageDataUrl && (
                    <img
                      src={currentConcept.imageDataUrl}
                      alt={currentConcept.questionPrompt}
                      className="card-attached-image study-image-frame"
                    />
                  )}
                  {!(
                    isUnifiedFillBlanks &&
                    currentConcept.cardFormat === 'cloze'
                  ) && (
                    <p className="study-prompt-centered">
                      {currentConcept.questionPrompt ||
                        currentConcept.coreTerm ||
                        'Study Card'}
                    </p>
                  )}

                  {progressivePlan.enabled ? (
                    <>
                      {!(
                        isUnifiedFillBlanks &&
                        currentConcept.cardFormat === 'cloze'
                      ) && <hr className="study-slot-divider" />}
                      <div
                        className="study-slot-row"
                        aria-label="Answer slots"
                      >
                        {progressivePlan.tokens.map((tok) => {
                          if (!tok.isBlankable) {
                            const tightLeft = CLOSING_PUNCT_RE.test(tok.text)
                            const tightRight = OPENING_PUNCT_RE.test(tok.text)
                            return (
                              <span
                                key={tok.id}
                                className={`study-slot-context${
                                  tightLeft
                                    ? ' study-slot-context--tight-left'
                                    : tightRight
                                      ? ' study-slot-context--tight-right'
                                      : ''
                                }`}
                              >
                                {tok.text}
                              </span>
                            )
                          }

                          if (solvedSlotIds.includes(tok.id)) {
                            return (
                              <span
                                key={tok.id}
                                className="study-slot-pill study-slot-pill--solved anim-slot-pop"
                              >
                                {tok.text}
                              </span>
                            )
                          }

                          if (hintedRevealSlotIds.includes(tok.id)) {
                            return (
                              <span
                                key={tok.id}
                                className="study-slot-pill study-slot-pill--hinted anim-slot-pop"
                              >
                                {tok.text}
                              </span>
                            )
                          }

                          if (revealedMissSlotIds.includes(tok.id)) {
                            return (
                              <span
                                key={tok.id}
                                className="study-slot-pill study-slot-pill--revealed anim-slot-pop"
                              >
                                {tok.text}
                              </span>
                            )
                          }

                          if (hintedMaskSlotIds.includes(tok.id)) {
                            return (
                              <span
                                key={tok.id}
                                className="study-slot-pill study-slot-pill--blank study-slot-pill--masked"
                                aria-label="Hinted blank word"
                              >
                                {formatSlotHintMask(tok.text)}
                              </span>
                            )
                          }

                          return (
                            <span
                              key={tok.id}
                              className="study-slot-pill study-slot-pill--blank"
                              aria-label="Blank word"
                            >
                              _
                            </span>
                          )
                        })}
                      </div>
                    </>
                  ) : (
                    <>
                      {!activeResolution && nonSlotHintText && (
                        <div
                          className="study-nonslot-hint anim-drawer-unfold"
                          role="status"
                        >
                          {nonSlotHintText}
                        </div>
                      )}
                      {activeResolution && (
                        <>
                          <hr className="study-slot-divider" />
                          <p className="qa-back-answer">
                            {renderAnswerWithTargetHighlights(currentConcept)}
                          </p>
                        </>
                      )}
                    </>
                  )}

                  {activeResolution && (
                    activeResolution.isCorrect ? (
                      <div
                        className="fill-feedback-card anim-pop-in"
                        data-verdict="correct"
                        role="status"
                      >
                        <div>
                          {activeResolution.earnedRating === 2
                            ? 'Solved with help — scheduled as Hard.'
                            : 'Matched! Nice recall.'}
                        </div>
                        {!progressivePlan.enabled &&
                          typedQaInput.trim() &&
                          typedQaInput.trim().toLowerCase() !==
                            currentConcept.idealAnswer.trim().toLowerCase() && (
                            <div
                              style={{
                                marginTop: '2px',
                                fontFamily: 'var(--font-body)',
                                fontWeight: 500,
                                fontSize: 'var(--text-xs)',
                                color: 'var(--ink-secondary)',
                              }}
                            >
                              Your answer: {typedQaInput.trim()}
                            </div>
                          )}
                      </div>
                    ) : (
                      <div
                        className="fill-feedback-card anim-drawer-unfold"
                        data-verdict="wrong"
                        role="status"
                      >
                        {!activeResolution.skipped &&
                          !progressivePlan.enabled && (
                            <>
                              <div>
                                <span style={{ color: 'var(--ink-secondary)' }}>
                                  Your answer:{' '}
                                </span>
                                <strong>{typedQaInput.trim() || '—'}</strong>
                              </div>
                              <div>
                                <span style={{ color: 'var(--ink-secondary)' }}>
                                  Expected answer:{' '}
                                </span>
                                <strong>{currentConcept.idealAnswer}</strong>
                              </div>
                            </>
                          )}
                        <div className="pudding-break-drawer-header">
                          <div
                            style={{
                              fontFamily: 'var(--font-display)',
                              fontWeight: 800,
                              fontSize: 'var(--text-xs)',
                              color: 'var(--apricot-ink)',
                            }}
                          >
                            Pudding break! We&apos;ll try this again in{' '}
                            {reinsertOffset}{' '}
                            {reinsertOffset === 1 ? 'card' : 'cards'}.
                          </div>
                          {renderBreakExplainTrigger()}
                        </div>
                        {renderBreakExplanationContent()}
                      </div>
                    )
                  )}
                </div>
              )}

              {/* MODE 2: MULTIPLE CHOICE */}
              {renderedMode === 'mcq' && currentConcept && (
                <div>
                  {currentConcept.imageDataUrl && (
                    <img
                      src={currentConcept.imageDataUrl}
                      alt={currentConcept.questionPrompt}
                      className="card-attached-image study-image-frame"
                    />
                  )}
                  <p className="study-prompt-centered study-prompt-centered--mcq">
                    {currentConcept.questionPrompt}
                  </p>
                  <div
                    className="mcq-list"
                    role="group"
                    aria-label="Multiple choice answers"
                  >
                    {mcqChoices.map((choice, idx) => {
                      const isEliminated = eliminatedMcqIndices.includes(idx)
                      let state: 'correct' | 'wrong' | undefined
                      if (activeResolution) {
                        if (choice.isCorrect) state = 'correct'
                        else if (activeResolution.selectedChoiceId === choice.id)
                          state = 'wrong'
                      }
                      return (
                        <button
                          key={choice.id}
                          type="button"
                          className={`mcq-option${
                            isEliminated ? ' mcq-option--eliminated' : ''
                          }`}
                          data-state={state}
                          disabled={Boolean(activeResolution) || isEliminated}
                          onClick={() => handleSelectMcq(choice, idx)}
                        >
                          <span className="mcq-index-badge">
                            {MCQ_LETTERS[idx] ?? choice.shortcut}
                          </span>
                          <span className="mcq-option-text">{choice.text}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* MODE 3: FILL THE BLANKS (Fallback when progressive slots are disabled) */}
              {renderedMode === 'fill_blanks' &&
                !isUnifiedFillBlanks &&
                currentConcept &&
                fillChallenge && (
                  <div
                    style={{
                      flex: '1 1 auto',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center',
                      gap: '20px',
                    }}
                  >
                    {currentConcept.cardFormat !== 'cloze' &&
                      currentConcept.questionPrompt.trim() && (
                        <p className="qa-back-question">
                          {currentConcept.questionPrompt}
                        </p>
                      )}

                    <p className="study-prompt-centered">
                      {fillChallenge.segments.map((seg, idx) => {
                        if (seg.kind === 'text') {
                          return <span key={idx}>{seg.value}</span>
                        }
                        const revealed = Boolean(activeResolution)
                        const blankOk =
                          activeResolution?.blankResults?.[seg.index]
                        return (
                          <span
                            key={idx}
                            className="pill-cloze"
                            style={
                              revealed
                                ? {
                                    borderBottomColor: blankOk
                                      ? 'var(--state-matcha)'
                                      : 'var(--state-apricot)',
                                    backgroundColor: blankOk
                                      ? 'var(--state-matcha-bg)'
                                      : 'var(--state-apricot-bg)',
                                    color: blankOk
                                      ? 'var(--matcha-ink)'
                                      : 'var(--apricot-ink)',
                                  }
                                : undefined
                            }
                          >
                            {revealed
                              ? seg.target
                              : fillChallenge.targets.length > 1
                                ? `blank ${seg.index + 1}`
                                : '______'}
                          </span>
                        )
                      })}
                    </p>

                    {!activeResolution ? (
                      <form
                        className="fill-blanks-form"
                        onSubmit={(e) => {
                          e.preventDefault()
                          handleCheckFillBlanks()
                        }}
                      >
                        {fillChallenge.targets.map((_, idx) => (
                          <input
                            key={idx}
                            type="text"
                            className="input-stationery"
                            value={blankInputs[idx] ?? ''}
                            onChange={(e) => {
                              const next = [...blankInputs]
                              next[idx] = e.target.value
                              setBlankInputs(next)
                            }}
                            placeholder={
                              fillChallenge.targets.length > 1
                                ? `Type blank ${idx + 1}...`
                                : 'Type the missing word...'
                            }
                            aria-label={`Missing blank ${idx + 1}`}
                          />
                        ))}

                        <button
                          type="submit"
                          className="btn-pudding"
                          style={{ width: '100%' }}
                          disabled={fillChallenge.targets.every(
                            (_, i) => !(blankInputs[i] ?? '').trim(),
                          )}
                        >
                          <CheckIcon size={16} />
                          <span>Check</span>
                        </button>
                      </form>
                    ) : activeResolution.isCorrect ? (
                      <div
                        className="fill-feedback-card anim-pop-in"
                        data-verdict="correct"
                        role="status"
                      >
                        Got It — Next
                      </div>
                    ) : (
                      <div
                        className="fill-feedback-card anim-drawer-unfold"
                        data-verdict="wrong"
                        role="status"
                      >
                        <div>
                          <span style={{ color: 'var(--ink-secondary)' }}>
                            Your answer:{' '}
                          </span>
                          <strong>
                            {fillChallenge.targets
                              .map((_, i) => (blankInputs[i] ?? '').trim() || '—')
                              .join(', ')}
                          </strong>
                        </div>
                        <div className="pudding-break-drawer-header">
                          <div
                            style={{
                              fontSize: 'var(--text-xs)',
                              color: 'var(--ink-secondary)',
                            }}
                          >
                            Pudding break! We&apos;ll try this again in{' '}
                            {reinsertOffset}{' '}
                            {reinsertOffset === 1 ? 'card' : 'cards'}.
                          </div>
                          {renderBreakExplainTrigger()}
                        </div>
                        {renderBreakExplanationContent()}
                      </div>
                    )}
                  </div>
                )}

              {/* MODE 4: MATCH PAIRS */}
              {renderedMode === 'match_pairs' && matchBoard && (
                <>
                  {isSingleCardMatch && currentConcept && (
                    <p className="study-prompt-centered">
                      {currentConcept.questionPrompt}
                    </p>
                  )}
                  <p
                    style={{
                      margin: 0,
                      fontSize: 'var(--text-sm)',
                      color: 'var(--ink-secondary)',
                      textAlign: 'center',
                    }}
                  >
                    Tap a {isSingleCardMatch ? 'term' : 'question'} on the left
                    and its matching {isSingleCardMatch ? 'definition' : 'answer'}{' '}
                    on the right ({matchedConceptIds.length}/
                    {matchBoard.conceptIds.length} matched).
                  </p>

                  <div className="match-board-grid">
                    <div
                      className="match-column"
                      role="group"
                      aria-label="Questions"
                    >
                      {matchBoard.leftItems.map((item) => {
                        const isMatched = matchedConceptIds.includes(
                          item.conceptId,
                        )
                        const isWrong = wrongMatchPair?.leftId === item.id
                        const isSelected = selectedLeftId === item.id
                        const state = isMatched
                          ? 'matched'
                          : isWrong
                            ? 'wrong'
                            : isSelected
                              ? 'selected'
                              : undefined
                        return (
                          <button
                            key={item.id}
                            type="button"
                            className="match-tile"
                            data-state={state}
                            disabled={isMatched}
                            onClick={() =>
                              handleSelectMatchTile('left', item.id)
                            }
                          >
                            {item.text}
                          </button>
                        )
                      })}
                    </div>

                    <div
                      className="match-column"
                      role="group"
                      aria-label="Answers"
                    >
                      {matchBoard.rightItems.map((item) => {
                        const isMatched = matchedConceptIds.includes(
                          item.conceptId,
                        )
                        const isWrong = wrongMatchPair?.rightId === item.id
                        const isSelected = selectedRightId === item.id
                        const state = isMatched
                          ? 'matched'
                          : isWrong
                            ? 'wrong'
                            : isSelected
                              ? 'selected'
                              : undefined
                        return (
                          <button
                            key={item.id}
                            type="button"
                            className="match-tile"
                            data-state={state}
                            disabled={isMatched}
                            onClick={() =>
                              handleSelectMatchTile('right', item.id)
                            }
                          >
                            {item.text}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </>
              )}

              {/* MODE 5: TRUE OR FALSE */}
              {renderedMode === 'true_false' &&
                currentConcept &&
                trueFalseChallenge && (
                  <div
                    style={{
                      flex: '1 1 auto',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center',
                      gap: '20px',
                    }}
                  >
                    <p className="study-prompt-centered">
                      {currentConcept.questionPrompt}
                    </p>

                    {!trueFalseChallenge.isNativeStatement &&
                      trueFalseChallenge.proposedAnswer && (
                        <div
                          style={{
                            padding: 'var(--space-4)',
                            backgroundColor: 'var(--surface-elevated)',
                            border: 'var(--border-hairline)',
                            borderRadius: 'var(--radius-md)',
                            fontSize: 'var(--text-base)',
                            fontWeight: 600,
                            lineHeight: 'var(--leading-relaxed)',
                            textAlign: 'center',
                          }}
                        >
                          <span
                            style={{
                              display: 'block',
                              fontFamily: 'var(--font-display)',
                              fontWeight: 800,
                              fontSize: 'var(--text-xs)',
                              color: 'var(--ink-secondary)',
                              marginBottom: '4px',
                            }}
                          >
                            Proposed Answer
                          </span>
                          {trueFalseChallenge.proposedAnswer}
                        </div>
                      )}

                    {trueFalseHintRevealed &&
                      !activeResolution &&
                      trueFalseHintClue && (
                        <div
                          className="study-hint-banner anim-drawer-unfold"
                          role="status"
                        >
                          {trueFalseHintClue}
                        </div>
                      )}

                    <div className="tf-grid" role="group" aria-label="True or False">
                      {[
                        { label: 'True', value: true, shortcut: 'T' },
                        { label: 'False', value: false, shortcut: 'F' },
                      ].map((opt) => {
                        let state: 'correct' | 'wrong' | undefined
                        if (activeResolution) {
                          if (opt.value === trueFalseChallenge.expectedIsTrue) {
                            state = 'correct'
                          } else if (
                            activeResolution.pickedTrueFalse === opt.value
                          ) {
                            state = 'wrong'
                          }
                        }
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            className="mcq-option tf-choice-btn"
                            data-state={state}
                            disabled={Boolean(activeResolution)}
                            onClick={() => handleSelectTrueFalse(opt.value)}
                          >
                            <span
                              style={{
                                fontFamily: 'var(--font-display)',
                                fontWeight: 900,
                                fontSize: 'var(--text-base)',
                              }}
                            >
                              {opt.label}
                            </span>
                            <span className="keycap">{opt.shortcut}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

              {/* MODE 6: ORDER ITEMS */}
              {renderedMode === 'order_items' &&
                currentConcept &&
                orderChallenge && (
                  <div>
                    <p
                      className="study-prompt-centered"
                      style={{ marginBottom: '20px' }}
                    >
                      {currentConcept.questionPrompt}
                    </p>

                    <div className="order-section-label">Your Sequence</div>
                    <div
                      className="order-sequence-tray"
                      aria-label="Your Sequence"
                    >
                      {placedChipIds.length === 0 ? (
                        <span
                          style={{
                            fontSize: 'var(--text-xs)',
                            color: 'var(--ink-muted)',
                            margin: 'auto 0',
                          }}
                        >
                          Tap items below to build your sequence...
                        </span>
                      ) : (
                        placedChipIds.map((chipId, idx) => {
                          const chip = orderChallenge.correctOrder.find(
                            (c) => c.id === chipId,
                          )
                          if (!chip) return null
                          const isLockedByHint =
                            !activeResolution && idx < orderLockedCount
                          const state = activeResolution
                            ? activeResolution.skipped
                              ? 'revealed'
                              : chip.correctIndex === idx
                                ? 'correct'
                                : 'wrong'
                            : isLockedByHint
                              ? 'hinted'
                              : undefined
                          return (
                            <button
                              key={chip.id}
                              type="button"
                              className="order-chip"
                              data-state={state}
                              disabled={
                                Boolean(activeResolution) || isLockedByHint
                              }
                              onClick={() => handleRemovePlacedChip(chip.id)}
                            >
                              <span className="mcq-index-badge">{idx + 1}</span>
                              <span>{chip.text}</span>
                            </button>
                          )
                        })
                      )}
                    </div>

                    {placedChipIds.length <
                      orderChallenge.correctOrder.length && (
                      <div className="order-pool-section">
                        <div className="order-section-label">Tap to Order</div>
                        <div
                          className="order-chip-pool"
                          role="group"
                          aria-label="Tap to Order"
                        >
                          {orderChallenge.shuffledChips
                            .filter((chip) => !placedChipIds.includes(chip.id))
                            .map((chip) => (
                              <button
                                key={chip.id}
                                type="button"
                                className="order-chip"
                                disabled={Boolean(activeResolution)}
                                onClick={() => handleTapPoolChip(chip.id)}
                              >
                                {chip.text}
                              </button>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

              {/* Auto-Graded Correct Banner (consolidated inside Fill the blanks & Typed Q&A) */}
              {activeResolution?.isCorrect &&
                renderedMode !== 'fill_blanks' &&
                !isTypedQaMode && (
                  <div
                    className="recall-feedback-banner anim-pop-in"
                    data-verdict="exact"
                    role="status"
                    style={{ marginBottom: 0, textAlign: 'center' }}
                  >
                    <strong style={{ fontFamily: 'var(--font-display)' }}>
                      {activeResolution.earnedRating === 2
                        ? 'Solved with help — scheduled as Hard'
                        : 'Got It — Next'}
                    </strong>
                  </div>
                )}

              {/* Auto-Graded Pudding Break Drawer on Miss (consolidated inside Fill the blanks & Typed Q&A) */}
              {isPuddingBreakOpen &&
                currentConcept &&
                renderedMode !== 'fill_blanks' &&
                !isTypedQaMode && (
                  <div
                    className="pudding-break-drawer anim-drawer-unfold"
                    role="status"
                  >
                    <div className="pudding-break-drawer-header">
                      <div
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontWeight: 900,
                          fontSize: 'var(--text-sm)',
                          color: 'var(--apricot-ink)',
                        }}
                      >
                        Pudding break! We&apos;ll try this again in{' '}
                        {reinsertOffset}{' '}
                        {reinsertOffset === 1 ? 'card' : 'cards'}.
                      </div>
                      {renderBreakExplainTrigger()}
                    </div>
                    {(renderedMode === 'order_items' ||
                      renderedMode === 'match_pairs' ||
                      (renderedMode === 'true_false' &&
                        Boolean(trueFalseChallenge))) && (
                      <div
                        style={{
                          fontSize: 'var(--text-sm)',
                          fontWeight: 700,
                          color: 'var(--ink-primary)',
                          marginTop: 'var(--space-1)',
                        }}
                      >
                        Answer:{' '}
                        {renderedMode === 'true_false' && trueFalseChallenge
                          ? trueFalseChallenge.actualAnswer
                          : currentConcept.idealAnswer}
                      </div>
                    )}
                    {renderBreakExplanationContent()}
                  </div>
                )}
            </article>
          )}
        </div>

        {/* Inline Typing Bar, Unified 3-Pill Helper Strip & Shared Collapsible Explain Drawer */}
        {showStudyTypedControls && currentConcept && (
          <div className="study-typed-controls">
            {isInlineTypedMode &&
              !activeResolution &&
              !session.puddingBreakActive && (
                <>
                  <form
                    className={`study-inline-input-wrap${
                      inputErrorFlash ? ' anim-input-shake' : ''
                    }`}
                    data-error={inputErrorFlash ? 'true' : 'false'}
                    data-shake-seq={inputShakeKey}
                    onSubmit={(e) => {
                      e.preventDefault()
                      handleCheckTypedQa()
                    }}
                  >
                    <input
                      ref={typedQaInputRef}
                      type="text"
                      className="study-inline-input"
                      value={typedQaInput}
                      onChange={(e) => {
                        setTypedQaInput(e.target.value)
                        if (inputErrorFlash) setInputErrorFlash(false)
                      }}
                      placeholder="Type your answer..."
                      aria-label="Type your answer"
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                    />
                    <button
                      type="submit"
                      className="study-inline-send-btn"
                      data-ready={
                        typedQaInput.trim().length > 0 ? 'true' : 'false'
                      }
                      disabled={!typedQaInput.trim()}
                      aria-label="Submit answer"
                      title="Submit answer (Enter)"
                      onMouseDown={(e) => e.preventDefault()}
                    >
                      <SendArrowIcon size={17} />
                    </button>
                  </form>

                  <div
                    className="study-helper-strip"
                    role="group"
                    aria-label="Study helpers"
                  >
                    <button
                      type="button"
                      className="study-helper-pill"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleHintTypedQa}
                    >
                      <HintKeyIcon size={15} />
                      <span>Hint</span>
                    </button>
                    <button
                      type="button"
                      className="study-helper-pill"
                      onClick={handleRevealTypedQa}
                    >
                      <RevealEyeIcon size={15} />
                      <span>Reveal</span>
                    </button>
                    <button
                      type="button"
                      className="study-helper-pill"
                      data-active={explainOpen ? 'true' : 'false'}
                      aria-expanded={explainOpen}
                      onClick={handleToggleExplain}
                    >
                      <ExplainFlameIcon size={15} />
                      <span>Explain</span>
                    </button>
                  </div>
                </>
              )}

            {isInlineTypedMode &&
              Boolean(activeResolution?.isCorrect) &&
              !isPuddingBreakOpen && (
                <div className="study-post-answer-explain-row">
                  <button
                    type="button"
                    className="study-helper-pill study-helper-pill--compact"
                    data-active={explainOpen ? 'true' : 'false'}
                    aria-expanded={explainOpen}
                    onClick={handleToggleExplain}
                  >
                    <ExplainFlameIcon size={15} />
                    <span>Explain</span>
                  </button>
                </div>
              )}

            {isHelperChoiceMode && !isPuddingBreakOpen && (
              <div
                className="study-helper-strip"
                role="group"
                aria-label="Study helpers"
              >
                <button
                  type="button"
                  className="study-helper-pill"
                  disabled={isHelperChoiceHintDisabled}
                  onClick={handleHintHelperChoice}
                >
                  <HintKeyIcon size={15} />
                  <span>Hint</span>
                </button>
                <button
                  type="button"
                  className="study-helper-pill"
                  disabled={isCardResolved}
                  onClick={handleRevealHelperChoice}
                >
                  <RevealEyeIcon size={15} />
                  <span>Reveal</span>
                </button>
                <button
                  type="button"
                  className="study-helper-pill"
                  data-active={explainOpen ? 'true' : 'false'}
                  aria-expanded={explainOpen}
                  onClick={handleToggleExplain}
                >
                  <ExplainFlameIcon size={15} />
                  <span>Explain</span>
                </button>
              </div>
            )}

            {showStandaloneExplainDrawer && (
              <section
                className="study-explain-drawer anim-drawer-unfold"
                aria-label="Concept explanation"
              >
                <div className="study-explain-header">
                  <span className="study-explain-title">
                    <ExplainFlameIcon size={14} />
                    <span>Explanation</span>
                  </span>
                  <button
                    type="button"
                    className="btn-icon--ghost"
                    style={{ width: '26px', height: '26px', minWidth: '26px' }}
                    aria-label="Close explanation"
                    onClick={handleStopExplain}
                  >
                    <CloseIcon size={14} />
                  </button>
                </div>

                {explainStatus === 'loading' && (
                  <div className="study-explain-row" role="status">
                    <div className="study-explain-loading-lead">
                      <PurinSticker
                        name="quiz-loading"
                        size={52}
                        animation="megaphone"
                        decorative
                      />
                      <span className="study-explain-status-text">
                        {explainElapsedSec > 0
                          ? `Explaining... ${explainElapsedSec}s`
                          : 'Explaining...'}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{
                        minHeight: '30px',
                        padding: '0 10px',
                        fontSize: 'var(--text-xs)',
                      }}
                      onClick={handleStopExplain}
                    >
                      Stop
                    </button>
                  </div>
                )}

                {explainStatus === 'ready' && (
                  <p className="study-explain-body">
                    {explainText || currentConcept.remediationNote}
                  </p>
                )}

                {explainStatus === 'no-key' && (
                  <div className="study-explain-row">
                    <span className="study-explain-status-text">
                      Add a free Gemini AI key to explain cards inline.
                    </span>
                    {onOpenAiSettings && (
                      <button
                        type="button"
                        className="btn-stationery"
                        style={{
                          minHeight: '32px',
                          padding: '0 12px',
                          fontSize: 'var(--text-xs)',
                        }}
                        onClick={() => onOpenAiSettings()}
                      >
                        Add AI Key
                      </button>
                    )}
                  </div>
                )}

                {explainStatus === 'error' && (
                  <div className="study-explain-row">
                    <span className="study-explain-error-text">
                      {explainError ?? 'Could not load explanation.'}
                    </span>
                    <button
                      type="button"
                      className="btn-stationery"
                      style={{
                        minHeight: '32px',
                        padding: '0 12px',
                        fontSize: 'var(--text-xs)',
                      }}
                      onClick={() => void handleRunExplain()}
                    >
                      Try Again
                    </button>
                  </div>
                )}
              </section>
            )}
          </div>
        )}
        </main>

        {/* Bottom Action Dock (Hidden while actively typing Q&A/Image/Fill-Blanks for clean mobile keyboard clearance) */}
        {(!isInlineTypedMode ||
          Boolean(activeResolution) ||
          session.puddingBreakActive) && (
          <footer className="study-dock-inline">
            {session.puddingBreakActive ? (
              <button
                type="button"
                className="btn-pudding"
                style={{ width: '100%' }}
                onClick={handleContinueAfterBreak}
              >
                <span>Try Again Later</span>
                <span className="keycap">Space</span>
              </button>
            ) : pausedAdvanceRating !== null ? (
              <button
                type="button"
                className="btn-pudding"
                style={{ width: '100%' }}
                onClick={handleResumePausedAdvance}
              >
                <CheckIcon size={18} />
                <span>Got It — Next</span>
                <span className="keycap">↵</span>
              </button>
            ) : isInlineTypedMode ? (
              activeResolution?.isCorrect ? (
                <button
                  type="button"
                  className="btn-pudding"
                  style={{ width: '100%' }}
                  onClick={handleAdvanceAfterTypedCorrect}
                >
                  <CheckIcon size={18} />
                  <span>Got It — Next</span>
                  <span className="keycap">↵</span>
                </button>
              ) : null
            ) : isFlipCardMode ? (
              !isFlipped ? (
                <button
                  type="button"
                  className="btn-pudding"
                  style={{ width: '100%' }}
                  onClick={handleReveal}
                >
                  <span>Reveal Answer</span>
                  <span className="keycap">Space</span>
                </button>
              ) : (
                <div
                  className="rating-grid--binary"
                  role="group"
                  aria-label="Did you know it?"
                >
                  <button
                    type="button"
                    className="btn-rating"
                    data-rating="again"
                    onClick={() => void handleBinaryRate(1)}
                  >
                    <span>Still Learning</span>
                    <span className="keycap">1</span>
                  </button>
                  <button
                    type="button"
                    className="btn-rating"
                    data-rating="good"
                    onClick={() => void handleBinaryRate(3)}
                  >
                    <span>Got It!</span>
                    <span className="keycap">2</span>
                  </button>
                </div>
              )
            ) : (
              <div
                style={{
                  fontSize: 'var(--text-xs)',
                  color: 'var(--ink-muted)',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 800,
                }}
              >
                {renderedMode === 'match_pairs'
                  ? 'Match every pair on the board to advance'
                  : 'Auto-graded · answer above to continue'}
              </div>
            )}
          </footer>
        )}
      </div>

      {isEditing && currentConcept && (
        <InlineCardEditorModal
          concept={currentConcept}
          onOpenAiSettings={onOpenAiSettings}
          onClose={() => setIsEditing(false)}
        />
      )}

      {settingsOpen && (
        <QuizSettingsModal
          settings={quizSettings}
          totalCardCount={concepts.length}
          dueCardCount={dueConceptCount}
          onChange={handleApplyQuizSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </>
  )
}
