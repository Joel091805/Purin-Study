import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Concept, Deck, TestMode } from '../db/schema'
import {
  addConcept,
  deleteAllConceptsInDeck,
  deleteConcept,
  deleteDeckCascade,
  renameDeck,
  resetDeckProgress,
} from '../db/dexie'
import {
  countSavedSmartDistractors,
  enrichDeckDistractorsBatch,
  hasApiKey,
  type BatchDistractorProgress,
} from '../ai'
import {
  computeDeckMasteryStats,
  DEFAULT_TEST_MODE,
  filterCleanStudyTags,
  filterImageConcepts,
  filterOrderConcepts,
  getConceptMasteryStatus,
  getTestModeMeta,
  isBooleanConcept,
  isExamFormatNoiseTag,
  TEST_MODES,
} from '../engine/testModes'
import {
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  DownloadIcon,
  FillBlanksIcon,
  ImageIcon,
  MatchPairsIcon,
  McqModeIcon,
  MoreIcon,
  OrderItemsIcon,
  PlusIcon,
  PurinSticker,
  QaModeIcon,
  ResetIcon,
  SearchIcon,
  SettingsIcon,
  ShareIcon,
  SparklesIcon,
  StudioIcon,
  StudyIcon,
  TeachBackIcon,
  TrashIcon,
  TrueFalseIcon,
  UploadIcon,
} from '../assets/purin'
import {
  downloadDeckBackup,
  triggerHaptic,
  type QuizSettings,
} from '../platform'
import { type AddCardTab } from './AddCardsWorkspace'
import { FeynmanTeachBackModal } from './FeynmanTeachBackModal'
import { InlineCardEditorModal } from './InlineCardEditorModal'
import {
  PolymorphicCardForm,
  type PolymorphicCardDraft,
  type PolymorphicCardValues,
} from './PolymorphicCardForm'
import { MobileSheetPortal, Portal } from './Portal'
import { QuizSettingsModal } from './QuizSettingsModal'
import { ShareDeckModal } from './ShareDeckModal'

type ConfirmDialogAction = 'delete_deck' | 'clear_cards' | 'reset_progress'

function isQuickCardDraftNonEmpty(
  draft: PolymorphicCardDraft | null | undefined,
): boolean {
  if (!draft) return false
  return Boolean(
    draft.questionPrompt.trim() ||
      draft.idealAnswer.trim() ||
      draft.clozeSentence.trim() ||
      draft.imageDataUrl ||
      draft.plausibleDistractors?.some((d) => d.trim()) ||
      draft.orderedItems?.some((s) => s.trim()) ||
      draft.matchPairs?.some((p) => p.left.trim() || p.right.trim()),
  )
}

function getShortModeLabel(mode: TestMode): string {
  switch (mode) {
    case 'qa':
      return 'Q&A'
    case 'mcq':
      return 'MCQ'
    case 'fill_blanks':
      return 'Fill Blanks'
    case 'match_pairs':
      return 'Match'
    case 'true_false':
      return 'True/False'
    case 'order_items':
      return 'Order'
    case 'image_question':
      return 'Image'
  }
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

interface DeckDetailViewProps {
  deck: Deck
  concepts: Concept[]
  selectedMode: TestMode
  onSelectMode: (mode: TestMode) => void
  quizSettings: QuizSettings
  onUpdateQuizSettings: (next: QuizSettings) => void
  onBack: () => void
  onStudyNow: (
    mode: TestMode,
    focusConceptId?: string,
    filterTag?: string,
  ) => void
  onOpenAddCards: (
    tab?: AddCardTab,
    initialDraft?: PolymorphicCardDraft,
  ) => void
  onOpenAiSettings?: () => void
  onOpenBackupSync?: () => void
}

export function DeckDetailView({
  deck,
  concepts,
  selectedMode,
  onSelectMode,
  quizSettings,
  onUpdateQuizSettings,
  onBack,
  onStudyNow,
  onOpenAddCards,
  onOpenAiSettings,
  onOpenBackupSync,
}: DeckDetailViewProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const [modeMenuOpen, setModeMenuOpen] = useState(false)
  const [deckMenuOpen, setDeckMenuOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [showTeachBack, setShowTeachBack] = useState(false)
  const [showShareModal, setShowShareModal] = useState(false)
  const [exportFeedback, setExportFeedback] = useState<string | null>(null)
  const [enrichingChoices, setEnrichingChoices] = useState(false)
  const [enrichProgress, setEnrichProgress] =
    useState<BatchDistractorProgress | null>(null)
  const [enrichFeedback, setEnrichFeedback] = useState<{
    tone: 'matcha' | 'apricot'
    message: string
  } | null>(null)
  const [editingConcept, setEditingConcept] = useState<Concept | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedTag, setSelectedTag] = useState<string | null>(null)

  // Track in-progress Quick Card draft for lossless handoff to AddCardsWorkspace
  const quickCardDraftRef = useRef<PolymorphicCardDraft | null>(null)

  // Deck Management state
  const [isRenaming, setIsRenaming] = useState(false)
  const [renameTitle, setRenameTitle] = useState(deck.title)
  const [confirmAction, setConfirmAction] =
    useState<ConfirmDialogAction | null>(null)
  const [busyAction, setBusyAction] = useState(false)

  const modeMenuRef = useRef<HTMLDivElement | null>(null)
  const modeMenuSheetRef = useRef<HTMLDivElement | null>(null)
  const deckMenuRef = useRef<HTMLDivElement | null>(null)
  const deckMenuSheetRef = useRef<HTMLDivElement | null>(null)
  const renameInputRef = useRef<HTMLInputElement | null>(null)
  const enrichAbortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    return () => {
      enrichAbortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now())
    }, 60_000)
    return () => window.clearInterval(id)
  }, [])

  // Close dropdown menus on outside click
  useEffect(() => {
    if (!modeMenuOpen && !deckMenuOpen) return
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (
        !modeMenuRef.current?.contains(target) &&
        !modeMenuSheetRef.current?.contains(target)
      ) {
        setModeMenuOpen(false)
      }
      if (
        !deckMenuRef.current?.contains(target) &&
        !deckMenuSheetRef.current?.contains(target)
      ) {
        setDeckMenuOpen(false)
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    return () => window.removeEventListener('mousedown', onPointerDown)
  }, [deckMenuOpen, modeMenuOpen])

  // Close dialogs / menus on Escape
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (confirmAction) {
        setConfirmAction(null)
      } else if (modeMenuOpen) {
        setModeMenuOpen(false)
      } else if (deckMenuOpen) {
        setDeckMenuOpen(false)
      } else if (isRenaming) {
        setIsRenaming(false)
        setRenameTitle(deck.title)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmAction, deck.title, deckMenuOpen, isRenaming, modeMenuOpen])

  const stats = useMemo(() => {
    const mastery = computeDeckMasteryStats(concepts)
    let dueCount = 0

    for (const c of concepts) {
      if (c.due <= nowMs) dueCount++
    }

    return {
      totalCount: mastery.total,
      dueCount,
      newCount: mastery.newCount,
      learningCount: mastery.learningCount,
      masteredCount: mastery.masteredCount,
      masteryPct: mastery.masteryPct,
      isDeckMastered: mastery.isDeckMastered,
      imageCount: filterImageConcepts(concepts).length,
      orderCount: filterOrderConcepts(concepts).length,
    }
  }, [concepts, nowMs])

  const effectiveSelectedMode: TestMode =
    (selectedMode === 'image_question' && stats.imageCount === 0) ||
    (selectedMode === 'order_items' && stats.orderCount === 0)
      ? DEFAULT_TEST_MODE
      : selectedMode
  const activeModeMeta = getTestModeMeta(effectiveSelectedMode)
  const showSearch = concepts.length >= 6

  const unenrichedChoiceCount = useMemo(
    () =>
      concepts.filter(
        (c) =>
          !isBooleanConcept(c) &&
          c.questionPrompt.trim().length > 0 &&
          c.idealAnswer.trim().length > 0 &&
          countSavedSmartDistractors(c) < 3,
      ).length,
    [concepts],
  )

  const { deckTags, tagCounts } = useMemo(() => {
    const counts = new Map<string, number>()
    for (const c of concepts) {
      const seenInCard = new Set<string>()
      for (const raw of c.tags ?? []) {
        const tag = raw.trim()
        if (!tag || isExamFormatNoiseTag(tag) || seenInCard.has(tag)) continue
        seenInCard.add(tag)
        counts.set(tag, (counts.get(tag) ?? 0) + 1)
      }
    }
    const sorted = Array.from(counts.keys()).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }),
    )
    return { deckTags: sorted, tagCounts: counts }
  }, [concepts])

  const showTagFilters = deckTags.length >= 2
  const activeTag =
    showTagFilters && selectedTag !== null && tagCounts.has(selectedTag)
      ? selectedTag
      : null

  const tagScopedConcepts = useMemo(() => {
    if (!activeTag) return concepts
    return concepts.filter((c) =>
      (c.tags ?? []).some((t) => t.trim() === activeTag),
    )
  }, [activeTag, concepts])

  const scopedStudyCount = useMemo(() => {
    if (quizSettings.cardScope === 'due') {
      return tagScopedConcepts.filter((c) => c.due <= nowMs).length
    }
    return tagScopedConcepts.length
  }, [nowMs, quizSettings.cardScope, tagScopedConcepts])

  const filteredConcepts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return tagScopedConcepts
    return tagScopedConcepts.filter((c) => {
      if (c.questionPrompt.toLowerCase().includes(q)) return true
      if (c.idealAnswer.toLowerCase().includes(q)) return true
      if (c.coreTerm && c.coreTerm.toLowerCase().includes(q)) return true
      if (filterCleanStudyTags(c.tags).some((t) => t.toLowerCase().includes(q)))
        return true
      return false
    })
  }, [searchQuery, tagScopedConcepts])

  const handleStartRename = () => {
    setDeckMenuOpen(false)
    setRenameTitle(deck.title)
    setIsRenaming(true)
    requestAnimationFrame(() => {
      renameInputRef.current?.focus()
      renameInputRef.current?.select()
    })
  }

  const handleSaveRename = async () => {
    const trimmed = renameTitle.trim()
    if (!trimmed) return
    setBusyAction(true)
    try {
      await renameDeck(deck.id, trimmed)
      setIsRenaming(false)
    } finally {
      setBusyAction(false)
    }
  }

  const handleExportDeck = async () => {
    setDeckMenuOpen(false)
    try {
      const res = await downloadDeckBackup(deck.id)
      setExportFeedback(
        `Exported ${res.filename} (${res.conceptCount} ${res.conceptCount === 1 ? 'card' : 'cards'}).`,
      )
      window.setTimeout(() => setExportFeedback(null), 4000)
    } catch (err) {
      setExportFeedback(
        err instanceof Error ? err.message : 'Could not export deck.',
      )
    }
  }

  const handleStopSmartChoices = () => {
    enrichAbortRef.current?.abort()
    triggerHaptic('light')
  }

  const handleGenerateSmartChoices = async () => {
    setDeckMenuOpen(false)
    if (enrichingChoices) return

    if (!hasApiKey()) {
      onOpenAiSettings?.()
      return
    }

    if (unenrichedChoiceCount === 0) {
      setEnrichFeedback({
        tone: 'matcha',
        message: 'All cards in this deck already have smart choices.',
      })
      return
    }

    enrichAbortRef.current?.abort()
    const controller = new AbortController()
    enrichAbortRef.current = controller

    setEnrichFeedback(null)
    setEnrichingChoices(true)
    setEnrichProgress({
      completed: 0,
      succeeded: 0,
      failed: 0,
      total: unenrichedChoiceCount,
    })

    try {
      const res = await enrichDeckDistractorsBatch(concepts, {
        deckTitle: deck.title,
        subjectTag: deck.subjectTag,
        signal: controller.signal,
        onProgress: (progress) => {
          setEnrichProgress(progress)
        },
      })

      if (res.cancelled) {
        setEnrichFeedback({
          tone: 'matcha',
          message:
            res.updatedCount > 0
              ? `Stopped — updated ${res.updatedCount} ${res.updatedCount === 1 ? 'card' : 'cards'} with smart choices.`
              : 'Stopped generating smart choices.',
        })
      } else if (res.updatedCount > 0) {
        triggerHaptic('success')
        setEnrichFeedback({
          tone: 'matcha',
          message:
            res.failedCount > 0
              ? `Updated ${res.updatedCount} ${res.updatedCount === 1 ? 'card' : 'cards'} with smart choices (${res.failedCount} skipped)`
              : `Updated ${res.updatedCount} ${res.updatedCount === 1 ? 'card' : 'cards'} with smart choices`,
        })
      } else if (res.lastError) {
        setEnrichFeedback({
          tone: 'apricot',
          message: res.lastError,
        })
      } else {
        setEnrichFeedback({
          tone: 'matcha',
          message: 'All cards in this deck already have smart choices.',
        })
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setEnrichFeedback({
          tone: 'apricot',
          message:
            err instanceof Error
              ? err.message
              : 'Could not generate smart choices.',
        })
      }
    } finally {
      if (enrichAbortRef.current === controller) {
        enrichAbortRef.current = null
      }
      setEnrichingChoices(false)
      setEnrichProgress(null)
    }
  }

  const handleQuickCardDraftChange = useCallback(
    (draft: PolymorphicCardDraft) => {
      quickCardDraftRef.current = draft
    },
    [],
  )

  const handleSaveInlineQuickCard = async (values: PolymorphicCardValues) => {
    await addConcept({
      deckId: deck.id,
      coreTerm: values.coreTerm,
      questionPrompt: values.questionPrompt,
      idealAnswer: values.idealAnswer,
      imageDataUrl: values.imageDataUrl,
      cardFormat: values.cardFormat,
      clozeSentence: values.clozeSentence,
      plausibleDistractors: values.plausibleDistractors,
      orderedItems: values.orderedItems,
      matchPairs: values.matchPairs,
      isTrueAnswer: values.isTrueAnswer,
      remediationNote: values.remediationNote,
    })
    quickCardDraftRef.current = null
    triggerHaptic('medium')
  }

  const handleOpenAddCards = (tab: AddCardTab = 'quick') => {
    const pendingDraft = isQuickCardDraftNonEmpty(quickCardDraftRef.current)
      ? (quickCardDraftRef.current ?? undefined)
      : undefined
    onOpenAddCards(tab, pendingDraft)
  }

  const handleConfirmAction = async () => {
    if (!confirmAction || busyAction) return
    setBusyAction(true)
    try {
      if (confirmAction === 'delete_deck') {
        await deleteDeckCascade(deck.id)
        setConfirmAction(null)
        onBack()
        return
      }
      if (confirmAction === 'clear_cards') {
        await deleteAllConceptsInDeck(deck.id)
      } else if (confirmAction === 'reset_progress') {
        await resetDeckProgress(deck.id)
      }
      setConfirmAction(null)
    } finally {
      setBusyAction(false)
    }
  }

  return (
    <main
      className="purin-stage purin-stage--wide"
      style={{ gap: 'var(--space-4)' }}
    >
      {/* Top Navigation & Deck Management Menu */}
      <div
        className={deckMenuOpen ? 'dropdown-elevated' : undefined}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-3)',
        }}
      >
        <button
          type="button"
          className="btn-ghost"
          onClick={onBack}
        >
          <span aria-hidden="true">←</span>
          <span>All Decks</span>
        </button>

        {/* Deck Options Dropdown */}
        <div
          className="mode-switcher-wrap"
          data-open={deckMenuOpen ? 'true' : 'false'}
          ref={deckMenuRef}
        >
          <button
            type="button"
            className="btn-ghost"
            aria-haspopup="menu"
            aria-expanded={deckMenuOpen}
            aria-label="Manage deck"
            onClick={() => setDeckMenuOpen((v) => !v)}
          >
            <MoreIcon size={17} />
            <span>Manage</span>
            <ChevronDownIcon size={14} />
          </button>

          {deckMenuOpen &&
            (() => {
              const deckMenuContent = (
                <>
                  <button
                    type="button"
                    className="mode-switcher-backdrop"
                    aria-label="Close deck management menu"
                    onClick={() => setDeckMenuOpen(false)}
                  />
                  <div
                    ref={deckMenuSheetRef}
                    className="mode-switcher-menu mode-switcher-menu--right anim-pop-in"
                    role="menu"
                    aria-label="Deck management options"
                  >
                    <div
                      className="mode-switcher-sheet-title"
                      aria-hidden="true"
                    >
                      Deck Options
                    </div>
                    <div className="mode-switcher-list">
                      <button
                        type="button"
                        role="menuitem"
                        className="mode-switcher-item"
                        onClick={handleStartRename}
                      >
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <StudioIcon size={15} />
                          <span>Rename Deck</span>
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        className="mode-switcher-item"
                        disabled={stats.totalCount === 0 || enrichingChoices}
                        onClick={() => void handleGenerateSmartChoices()}
                      >
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <SparklesIcon size={15} />
                          <span>Generate Smart Choices (AI)</span>
                        </span>
                        {unenrichedChoiceCount > 0 && (
                          <span
                            className="pill-caramel"
                            style={{ padding: '1px 7px', fontSize: '0.68rem' }}
                          >
                            {unenrichedChoiceCount}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        className="mode-switcher-item"
                        disabled={stats.totalCount === 0}
                        onClick={() => {
                          setDeckMenuOpen(false)
                          setShowShareModal(true)
                        }}
                      >
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <ShareIcon size={15} />
                          <span>Share Deck Code</span>
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        className="mode-switcher-item"
                        onClick={() => void handleExportDeck()}
                      >
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <DownloadIcon size={15} />
                          <span>Export Deck (.json)</span>
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        className="mode-switcher-item"
                        disabled={stats.totalCount === 0}
                        onClick={() => {
                          setDeckMenuOpen(false)
                          setConfirmAction('reset_progress')
                        }}
                      >
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <ResetIcon size={15} />
                          <span>Reset Progress</span>
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        className="mode-switcher-item"
                        disabled={stats.totalCount === 0}
                        onClick={() => {
                          setDeckMenuOpen(false)
                          setConfirmAction('clear_cards')
                        }}
                      >
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <CloseIcon size={15} />
                          <span>Clear All Cards</span>
                        </span>
                      </button>

                      <div className="mode-switcher-divider" role="separator" />

                      <button
                        type="button"
                        role="menuitem"
                        className="mode-switcher-item mode-switcher-item--danger"
                        onClick={() => {
                          setDeckMenuOpen(false)
                          setConfirmAction('delete_deck')
                        }}
                      >
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <TrashIcon size={15} />
                          <span>Delete Deck</span>
                        </span>
                      </button>
                    </div>
                  </div>
                </>
              )
              return <MobileSheetPortal>{deckMenuContent}</MobileSheetPortal>
            })()}
        </div>
      </div>

      {/* Deck Summary & Compact Action Toolbar (Study Now + Gizmo Mode Dropdown + Add Cards) */}
      <section
        className={`surface-panel deck-summary-panel${modeMenuOpen ? ' dropdown-elevated' : ''}`}
        style={{
          padding: 'var(--space-5)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-4)',
        }}
      >
        <div style={{ minWidth: 0, width: '100%' }}>
          <div className="deck-meta-row">
            <div className="deck-meta-left">
              {deck.subjectTag.trim() && (
                <span className="pill-caramel deck-meta-subject">
                  <span
                    className="deck-folder-dot"
                    style={{ backgroundColor: deck.colorAccent || '#F6C445' }}
                    aria-hidden="true"
                  />
                  <span className="deck-meta-subject-text">
                    {deck.subjectTag}
                  </span>
                </span>
              )}

              <span className="pill-caramel">
                {stats.totalCount} {stats.totalCount === 1 ? 'card' : 'cards'}
              </span>
            </div>

            {stats.totalCount > 0 && (
              <div className="deck-meta-right">
                {stats.isDeckMastered ? (
                  <span
                    className="deck-mastered-pill"
                    title="All cards in this deck are mastered"
                  >
                    <CheckIcon size={14} />
                    <span>Mastered</span>
                  </span>
                ) : stats.dueCount > 0 ? (
                  <span className="pill-apricot">{stats.dueCount} due</span>
                ) : (
                  <span className="pill-matcha">All caught up</span>
                )}
              </div>
            )}
          </div>

          {isRenaming ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void handleSaveRename()
              }}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 'var(--space-2)',
              }}
            >
              <input
                ref={renameInputRef}
                type="text"
                className="input-stationery"
                style={{ flex: '1 1 220px', fontWeight: 700 }}
                value={renameTitle}
                onChange={(e) => setRenameTitle(e.target.value)}
                aria-label="Deck title"
              />
              <button
                type="submit"
                className="btn-pudding"
                style={{ minHeight: '42px', padding: '0 var(--space-4)' }}
                disabled={!renameTitle.trim() || busyAction}
              >
                <CheckIcon size={16} />
                <span>Save</span>
              </button>
              <button
                type="button"
                className="btn-ghost"
                style={{ minHeight: '42px', padding: '0 var(--space-3)' }}
                onClick={() => {
                  setIsRenaming(false)
                  setRenameTitle(deck.title)
                }}
              >
                Cancel
              </button>
            </form>
          ) : (
            <h1
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-xl)',
                lineHeight: 'var(--leading-tight)',
              }}
            >
              {deck.title}
            </h1>
          )}
        </div>

        {/* Mastery % Progress Bar */}
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '6px',
              fontSize: 'var(--text-xs)',
              color: 'var(--ink-secondary)',
            }}
          >
            <span
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 800,
              }}
            >
              Mastery
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
              {stats.masteryPct}%
            </span>
          </div>
          <div
            className="stability-track"
            role="progressbar"
            aria-valuenow={stats.masteryPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Mastery for ${deck.title}`}
          >
            <div
              className="stability-fill"
              data-mastered={stats.isDeckMastered ? 'true' : 'false'}
              style={{
                width: `${stats.totalCount > 0 && stats.masteryPct > 0 ? Math.max(4, stats.masteryPct) : 0}%`,
              }}
            />
          </div>
        </div>

        {/* Proportional 44px Action Row: Study Now + Mode + Settings + Teach-Back + Add Cards (hidden on empty decks) */}
        {concepts.length > 0 && (
          <div className="deck-action-toolbar">
          <button
            type="button"
            className="btn-pudding deck-study-cta"
            disabled={stats.totalCount === 0}
            title={
              stats.totalCount === 0
                ? 'Study Now'
                : activeTag
                  ? `Study ${activeTag} (${scopedStudyCount})`
                  : `Study Now (${scopedStudyCount})`
            }
            onClick={() =>
              onStudyNow(
                effectiveSelectedMode,
                undefined,
                activeTag ?? undefined,
              )
            }
          >
            <StudyIcon size={18} />
            <span className="deck-study-cta-label">
              {stats.totalCount === 0
                ? 'Study Now'
                : activeTag
                  ? `Study ${activeTag} (${scopedStudyCount})`
                  : `Study Now (${scopedStudyCount})`}
            </span>
          </button>

          <div className="deck-toolbar-secondary">
            {/* Compact Mode Dropdown */}
            <div
              className="mode-switcher-wrap deck-mode-wrap"
              data-open={modeMenuOpen ? 'true' : 'false'}
              ref={modeMenuRef}
            >
              <button
                type="button"
                className="mode-switcher-pill deck-toolbar-btn deck-mode-trigger"
                aria-haspopup="menu"
                aria-expanded={modeMenuOpen}
                title={`Test mode: ${activeModeMeta.label}`}
                onClick={() => setModeMenuOpen((v) => !v)}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    minWidth: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <span
                    className="deck-mode-prefix"
                    style={{ color: 'var(--ink-secondary)', fontWeight: 700 }}
                  >
                    Mode:
                  </span>
                  <span>{getShortModeLabel(effectiveSelectedMode)}</span>
                </span>
                <ChevronDownIcon size={15} />
              </button>

              {modeMenuOpen &&
                (() => {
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
                        className="mode-switcher-menu anim-pop-in"
                        role="menu"
                        aria-label="Choose study test mode"
                      >
                        <div
                          className="mode-switcher-sheet-title"
                          aria-hidden="true"
                        >
                          Test Mode
                        </div>
                        <div className="mode-switcher-list">
                          {TEST_MODES.map((mode) => {
                            const isDisabled =
                              (mode.id === 'image_question' &&
                                stats.imageCount === 0) ||
                              (mode.id === 'order_items' &&
                                stats.orderCount === 0)
                            const isSelected = effectiveSelectedMode === mode.id
                            return (
                              <button
                                key={mode.id}
                                type="button"
                                role="menuitemradio"
                                aria-checked={isSelected}
                                disabled={isDisabled}
                                className="mode-switcher-item"
                                data-active={isSelected ? 'true' : 'false'}
                                onClick={() => {
                                  onSelectMode(mode.id)
                                  setModeMenuOpen(false)
                                }}
                              >
                                <span
                                  style={{
                                    display: 'flex',
                                    alignItems: 'flex-start',
                                    gap: '10px',
                                    minWidth: 0,
                                    flex: '1 1 auto',
                                  }}
                                >
                                  <span
                                    className="mode-switcher-icon"
                                    style={{ marginTop: '1px' }}
                                  >
                                    {renderTestModeIcon(mode.id, 17)}
                                  </span>
                                  <span
                                    style={{
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: '2px',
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
                                          style={{
                                            padding: '1px 7px',
                                            fontSize: '0.68rem',
                                          }}
                                        >
                                          {stats.imageCount} img
                                        </span>
                                      )}
                                      {mode.id === 'order_items' &&
                                        stats.orderCount > 0 && (
                                          <span
                                            className="pill-caramel"
                                            style={{
                                              padding: '1px 7px',
                                              fontSize: '0.68rem',
                                            }}
                                          >
                                            {stats.orderCount} seq
                                          </span>
                                        )}
                                    </span>
                                    <span
                                      style={{
                                        fontFamily: 'var(--font-body)',
                                        fontWeight: 500,
                                        fontSize: '0.7rem',
                                        opacity: isSelected ? 0.9 : 0.72,
                                      }}
                                    >
                                      {mode.id === 'order_items' &&
                                      stats.orderCount === 0
                                        ? 'No sequence cards'
                                        : mode.description}
                                    </span>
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
                  return <MobileSheetPortal>{modeMenuContent}</MobileSheetPortal>
                })()}
            </div>

            {/* Tier 2 Bordered Quiz Settings (Gear) Icon Button */}
            <button
              type="button"
              className="btn-icon deck-toolbar-gear"
              aria-label="Quiz settings"
              title="Quiz settings"
              onClick={() => {
                setModeMenuOpen(false)
                setDeckMenuOpen(false)
                setSettingsOpen(true)
              }}
            >
              <SettingsIcon size={19} />
            </button>

            <button
              type="button"
              className="btn-stationery deck-toolbar-btn deck-toolbar-btn--grow"
              disabled={stats.totalCount === 0}
              onClick={() => {
                setModeMenuOpen(false)
                setDeckMenuOpen(false)
                setShowTeachBack(true)
              }}
            >
              <TeachBackIcon size={17} />
              <span>Teach-Back</span>
            </button>

            <button
              type="button"
              className="btn-stationery deck-toolbar-btn deck-toolbar-btn--grow deck-add-cards-btn"
              onClick={() => handleOpenAddCards('quick')}
            >
              <PlusIcon size={17} />
              <span>
                Add<span className="deck-add-cards-suffix"> Cards</span>
              </span>
            </button>
          </div>
          </div>
        )}

        {enrichingChoices && enrichProgress && (
          <div className="deck-enrich-status anim-pop-in" role="status" aria-live="polite">
            <div className="deck-enrich-status-main">
              <div className="deck-enrich-status-row">
                <span className="deck-enrich-status-label">
                  <SparklesIcon size={15} />
                  <span>
                    Generating smart choices ({enrichProgress.completed}/
                    {enrichProgress.total})...
                  </span>
                </span>
                <button
                  type="button"
                  className="btn-ghost deck-enrich-stop-btn"
                  onClick={handleStopSmartChoices}
                >
                  Stop
                </button>
              </div>
              <div
                className="stability-track deck-enrich-track"
                role="progressbar"
                aria-valuenow={enrichProgress.completed}
                aria-valuemin={0}
                aria-valuemax={enrichProgress.total}
                aria-label="Smart choice generation progress"
              >
                <div
                  className="stability-fill"
                  style={{
                    width: `${
                      enrichProgress.total > 0
                        ? Math.round(
                            (enrichProgress.completed / enrichProgress.total) *
                              100,
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {enrichFeedback && !enrichingChoices && (
          <div
            className={
              enrichFeedback.tone === 'matcha'
                ? 'pill-matcha deck-enrich-feedback anim-pop-in'
                : 'pill-apricot deck-enrich-feedback anim-pop-in'
            }
            role="status"
          >
            <span className="deck-enrich-feedback-text">
              {enrichFeedback.tone === 'matcha' ? (
                <CheckIcon size={15} />
              ) : (
                <SparklesIcon size={15} />
              )}
              <span>{enrichFeedback.message}</span>
            </span>
            <button
              type="button"
              className="btn-icon--ghost deck-enrich-dismiss-btn"
              onClick={() => setEnrichFeedback(null)}
              aria-label="Dismiss smart choices status"
            >
              <CloseIcon size={14} />
            </button>
          </div>
        )}

        {exportFeedback && (
          <div
            className="pill-matcha anim-pop-in"
            role="status"
            style={{
              whiteSpace: 'normal',
              borderRadius: 'var(--radius-md)',
              padding: 'var(--space-2) var(--space-3)',
              fontFamily: 'var(--font-body)',
              fontWeight: 600,
            }}
          >
            {exportFeedback}
          </div>
        )}
      </section>

      {/* Full Card List + Live Search */}
      <section
        aria-label="Deck cards"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-3)',
        }}
      >
        <div className="deck-cards-header">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-lg)',
              }}
            >
              Cards ({concepts.length})
            </h2>
            {stats.masteredCount > 0 && (
              <span className="pill-matcha">{stats.masteredCount} mastered</span>
            )}
          </div>

          {showSearch && (
            <div className="card-search-wrap">
              <span className="card-search-icon" aria-hidden="true">
                <SearchIcon size={16} />
              </span>
              <input
                type="search"
                className="input-stationery card-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search cards..."
                aria-label="Search cards in this deck"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="card-search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  title="Clear search"
                >
                  <CloseIcon size={14} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Tag Filter Pills (strictly when >= 2 distinct tags exist in the deck) */}
        {showTagFilters && (
          <div
            className="filter-pill-row filter-pill-row--scroll"
            role="tablist"
            aria-label="Filter cards by tag"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTag === null}
              className="filter-pill"
              data-active={activeTag === null ? 'true' : 'false'}
              onClick={() => {
                triggerHaptic('light')
                setSelectedTag(null)
              }}
            >
              <span>All</span>
              <span className="filter-pill-count">({concepts.length})</span>
            </button>
            {deckTags.map((tag) => {
              const isSelected = activeTag === tag
              const count = tagCounts.get(tag) ?? 0
              return (
                <button
                  key={tag}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className="filter-pill"
                  data-active={isSelected ? 'true' : 'false'}
                  onClick={() => {
                    triggerHaptic('light')
                    setSelectedTag(isSelected ? null : tag)
                  }}
                >
                  <span>{tag}</span>
                  <span className="filter-pill-count">({count})</span>
                </button>
              )
            })}
          </div>
        )}

        {(searchQuery.trim() || activeTag) && (
          <div
            style={{
              fontSize: 'var(--text-xs)',
              fontFamily: 'var(--font-mono)',
              color: 'var(--ink-secondary)',
              padding: '0 var(--space-1)',
            }}
          >
            Showing {filteredConcepts.length} of {concepts.length}{' '}
            {concepts.length === 1 ? 'card' : 'cards'}
            {activeTag ? ` · ${activeTag}` : ''}
          </div>
        )}

        {concepts.length === 0 ? (
          <div className="surface-panel deck-empty-quickstart anim-pop-in">
            <div className="deck-empty-header">
              <div className="deck-empty-mascot-halo">
                <PurinSticker
                  name="study-icon"
                  size={116}
                  animation="float"
                  alt="Pompompurin studying with books and snacks"
                />
              </div>
              <div className="deck-empty-copy">
                <h3
                  style={{
                    margin: 0,
                    fontFamily: 'var(--font-display)',
                    fontWeight: 900,
                    fontSize: 'var(--text-lg)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  Add your first card
                </h3>
                <p className="deck-empty-subtitle">
                  Type a quick card below or drop a reviewer file to import.
                </p>
              </div>
            </div>

            <div className="deck-quickstart-grid">
              {/* Instant Action 1: Unified Quick Card with Answer Highlighter & Live Study Preview */}
              <div className="deck-quickcard-panel">
                <div className="deck-quickcard-header">
                  <span className="unified-card-label">Quick Card</span>
                  <button
                    type="button"
                    className="btn-ghost deck-full-studio-btn"
                    onClick={() => {
                      triggerHaptic('light')
                      handleOpenAddCards('quick')
                    }}
                  >
                    <span>Full Studio</span>
                    <span aria-hidden="true">→</span>
                  </button>
                </div>

                <PolymorphicCardForm
                  initialFormat="qa"
                  autoFocusQuestion={false}
                  submitLabel="Save Card"
                  submitIcon="plus"
                  resetAfterSubmit
                  onDraftChange={handleQuickCardDraftChange}
                  onOpenAiSettings={onOpenAiSettings}
                  onSubmit={handleSaveInlineQuickCard}
                />
              </div>

              {/* Instant Action 2: Tier 2 Drop a Reviewer / Notes File */}
              <button
                type="button"
                className="btn-stationery deck-drop-trigger"
                onClick={() => {
                  triggerHaptic('light')
                  handleOpenAddCards('import')
                }}
              >
                <span className="dropzone-icon-badge" aria-hidden="true">
                  <UploadIcon size={22} />
                </span>
                <div>
                  <div
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontWeight: 900,
                      fontSize: 'var(--text-base)',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    Drop a Reviewer / Notes File
                  </div>
                  <div className="deck-drop-formats">
                    PDF · DOCX · PPTX · TXT · Image
                  </div>
                </div>
              </button>
            </div>
          </div>
        ) : filteredConcepts.length === 0 ? (
          <div
            className="surface-panel anim-pop-in"
            style={{
              padding: 'var(--space-6)',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 'var(--space-3)',
            }}
          >
            <p
              style={{
                margin: 0,
                fontSize: 'var(--text-sm)',
                color: 'var(--ink-secondary)',
              }}
            >
              No cards match{' '}
              {searchQuery.trim() ? (
                <strong>&ldquo;{searchQuery.trim()}&rdquo;</strong>
              ) : (
                <strong>{activeTag}</strong>
              )}
              {searchQuery.trim() && activeTag ? ` in ${activeTag}` : ''}.
            </p>
            <button
              type="button"
              className="btn-stationery"
              style={{ minHeight: '40px' }}
              onClick={() => {
                setSearchQuery('')
                if (!searchQuery.trim()) setSelectedTag(null)
              }}
            >
              {searchQuery.trim() ? 'Clear Search' : 'Show All Cards'}
            </button>
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-2)',
            }}
          >
            {filteredConcepts.map((concept) => {
              const masteryStatus = getConceptMasteryStatus(concept)
              const primaryTopicTag = filterCleanStudyTags(concept.tags)[0] ?? null

              return (
                <article key={concept.id} className="card-list-row">
                  {concept.imageDataUrl && (
                    <img
                      src={concept.imageDataUrl}
                      alt=""
                      className="image-upload-thumb"
                    />
                  )}

                  <div style={{ minWidth: 0, flex: '1 1 auto' }}>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: '6px',
                        marginBottom: '4px',
                      }}
                    >
                      <span
                        className={`mastery-pill mastery-pill--compact mastery-pill--${masteryStatus}`}
                      >
                        {masteryStatus === 'mastered' && (
                          <CheckIcon size={11} />
                        )}
                        <span>
                          {masteryStatus === 'mastered'
                            ? 'Mastered'
                            : masteryStatus === 'learning'
                              ? 'Learning'
                              : 'New'}
                        </span>
                      </span>
                      {primaryTopicTag && (
                        <span className="card-tag-micro">
                          {primaryTopicTag}
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 'var(--text-sm)',
                        color: 'var(--ink-primary)',
                        lineHeight: 'var(--leading-snug)',
                      }}
                    >
                      {concept.questionPrompt}
                    </div>
                    <div className="card-list-answer-clamp">
                      {concept.idealAnswer}
                    </div>
                  </div>

                  <div className="card-list-row-actions">
                    <button
                      type="button"
                      className="btn-icon--ghost"
                      aria-label={`Edit ${concept.questionPrompt.slice(0, 30)}`}
                      title="Edit card"
                      onClick={() => setEditingConcept(concept)}
                    >
                      <StudioIcon size={16} />
                    </button>
                    <button
                      type="button"
                      className="btn-icon--ghost"
                      aria-label={`Delete ${concept.questionPrompt.slice(0, 30)}`}
                      title="Delete card"
                      onClick={() => void deleteConcept(concept.id)}
                    >
                      <CloseIcon size={16} />
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {editingConcept && (
        <InlineCardEditorModal
          concept={editingConcept}
          onOpenAiSettings={onOpenAiSettings}
          onClose={() => setEditingConcept(null)}
        />
      )}

      {/* Confirmation Dialog for Delete Deck / Clear All Cards / Reset Progress */}
      {confirmAction && (
        <Portal>
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="deck-confirm-title"
            onClick={(event) => {
              if (event.target === event.currentTarget && !busyAction) {
                setConfirmAction(null)
              }
            }}
          >
            <div
              className="card-stationery modal-sheet anim-pop-in"
              style={{ maxWidth: '440px' }}
            >
              <h2
                id="deck-confirm-title"
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 900,
                  fontSize: 'var(--text-xl)',
                }}
              >
                {confirmAction === 'delete_deck'
                  ? 'Delete this deck?'
                  : confirmAction === 'clear_cards'
                    ? 'Clear all cards?'
                    : 'Reset study progress?'}
              </h2>

              <p
                style={{
                  margin: 'var(--space-3) 0 var(--space-5)',
                  fontSize: 'var(--text-sm)',
                  color: 'var(--ink-secondary)',
                  lineHeight: 'var(--leading-relaxed)',
                }}
              >
                {confirmAction === 'delete_deck' ? (
                  <>
                    This will permanently remove <strong>{deck.title}</strong>,
                    all {stats.totalCount}{' '}
                    {stats.totalCount === 1 ? 'card' : 'cards'}, and its review
                    history.
                  </>
                ) : confirmAction === 'clear_cards' ? (
                  <>
                    This will delete all {stats.totalCount}{' '}
                    {stats.totalCount === 1 ? 'card' : 'cards'} inside{' '}
                    <strong>{deck.title}</strong> while keeping the empty deck.
                  </>
                ) : (
                  <>
                    All {stats.totalCount}{' '}
                    {stats.totalCount === 1 ? 'card' : 'cards'} in{' '}
                    <strong>{deck.title}</strong> will return to New state and
                    become due immediately. No cards will be deleted.
                  </>
                )}
              </p>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: 'var(--space-2)',
                }}
              >
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={busyAction}
                  onClick={() => setConfirmAction(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={
                    confirmAction === 'reset_progress'
                      ? 'btn-pudding'
                      : 'btn-apricot'
                  }
                  disabled={busyAction}
                  onClick={() => void handleConfirmAction()}
                >
                  {confirmAction === 'delete_deck'
                    ? 'Delete Deck'
                    : confirmAction === 'clear_cards'
                      ? 'Clear All Cards'
                      : 'Reset Progress'}
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}
      {showTeachBack && (
        <FeynmanTeachBackModal
          deck={deck}
          concepts={concepts}
          initialTopicTag={activeTag ?? undefined}
          onClose={() => setShowTeachBack(false)}
          onPracticeConcept={(concept) => {
            setShowTeachBack(false)
            onStudyNow(effectiveSelectedMode, concept.id)
          }}
          onOpenAiSettings={onOpenAiSettings}
        />
      )}

      {settingsOpen && (
        <QuizSettingsModal
          settings={quizSettings}
          totalCardCount={stats.totalCount}
          dueCardCount={stats.dueCount}
          onChange={onUpdateQuizSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {showShareModal && (
        <ShareDeckModal
          deck={deck}
          cardCount={stats.totalCount}
          onClose={() => setShowShareModal(false)}
          onOpenBackupSync={onOpenBackupSync}
        />
      )}
    </main>
  )
}
