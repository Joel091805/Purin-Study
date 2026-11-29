import { useEffect, useMemo, useRef, useState } from 'react'
import type { Concept, Deck, TestMode } from '../db/schema'
import {
  deleteAllConceptsInDeck,
  deleteConcept,
  deleteDeckCascade,
  renameDeck,
  resetDeckProgress,
} from '../db/dexie'
import {
  DEFAULT_TEST_MODE,
  filterImageConcepts,
  getCardFormatMeta,
  getTestModeMeta,
  MASTERY_STABILITY_DAYS,
  TEST_MODES,
} from '../engine/testModes'
import {
  BeretStamp,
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
  QaModeIcon,
  ResetIcon,
  SettingsIcon,
  ShareIcon,
  SleepingPurinMuffin,
  StudioIcon,
  StudyIcon,
  TeachBackIcon,
  TrashIcon,
  TrueFalseIcon,
} from '../assets/purin'
import { downloadDeckBackup, type QuizSettings } from '../platform'
import { AddCardsWorkspace } from './AddCardsWorkspace'
import { FeynmanTeachBackModal } from './FeynmanTeachBackModal'
import { InlineCardEditorModal } from './InlineCardEditorModal'
import { QuizSettingsModal } from './QuizSettingsModal'
import { ShareDeckModal } from './ShareDeckModal'

type ConfirmDialogAction = 'delete_deck' | 'clear_cards' | 'reset_progress'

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
  quizSettings: QuizSettings
  onUpdateQuizSettings: (next: QuizSettings) => void
  onBack: () => void
  onStudyNow: (mode: TestMode, focusConceptId?: string) => void
  onOpenAiSettings?: () => void
  onOpenBackupSync?: () => void
}

export function DeckDetailView({
  deck,
  concepts,
  quizSettings,
  onUpdateQuizSettings,
  onBack,
  onStudyNow,
  onOpenAiSettings,
  onOpenBackupSync,
}: DeckDetailViewProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const [selectedMode, setSelectedMode] = useState<TestMode>(DEFAULT_TEST_MODE)
  const [modeMenuOpen, setModeMenuOpen] = useState(false)
  const [deckMenuOpen, setDeckMenuOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [showAddCards, setShowAddCards] = useState(false)
  const [showTeachBack, setShowTeachBack] = useState(false)
  const [showShareModal, setShowShareModal] = useState(false)
  const [exportFeedback, setExportFeedback] = useState<string | null>(null)
  const [editingConcept, setEditingConcept] = useState<Concept | null>(null)

  // Deck Management state
  const [isRenaming, setIsRenaming] = useState(false)
  const [renameTitle, setRenameTitle] = useState(deck.title)
  const [confirmAction, setConfirmAction] =
    useState<ConfirmDialogAction | null>(null)
  const [busyAction, setBusyAction] = useState(false)

  const modeMenuRef = useRef<HTMLDivElement | null>(null)
  const deckMenuRef = useRef<HTMLDivElement | null>(null)
  const renameInputRef = useRef<HTMLInputElement | null>(null)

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
      if (modeMenuRef.current && !modeMenuRef.current.contains(target)) {
        setModeMenuOpen(false)
      }
      if (deckMenuRef.current && !deckMenuRef.current.contains(target)) {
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
    const totalCount = concepts.length
    let dueCount = 0
    let masteredCount = 0
    let stabilitySum = 0

    for (const c of concepts) {
      if (c.due <= nowMs) dueCount++
      if (c.stability >= MASTERY_STABILITY_DAYS) masteredCount++
      stabilitySum += c.stability
    }

    const avgStability = totalCount > 0 ? stabilitySum / totalCount : 0
    const masteryPct = Math.min(
      100,
      Math.round((avgStability / MASTERY_STABILITY_DAYS) * 100),
    )

    return {
      totalCount,
      dueCount,
      masteredCount,
      masteryPct,
      imageCount: filterImageConcepts(concepts).length,
    }
  }, [concepts, nowMs])

  const effectiveSelectedMode: TestMode =
    selectedMode === 'image_question' && stats.imageCount === 0
      ? DEFAULT_TEST_MODE
      : selectedMode
  const activeModeMeta = getTestModeMeta(effectiveSelectedMode)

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
          className="btn-stationery"
          style={{ minHeight: '40px' }}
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
            className="btn-stationery"
            style={{ minHeight: '40px', padding: '0 var(--space-3)' }}
            aria-haspopup="menu"
            aria-expanded={deckMenuOpen}
            aria-label="Manage deck"
            onClick={() => setDeckMenuOpen((v) => !v)}
          >
            <MoreIcon size={17} />
            <span>Manage</span>
            <ChevronDownIcon size={14} />
          </button>

          {deckMenuOpen && (
            <>
              <button
                type="button"
                className="mode-switcher-backdrop"
                aria-label="Close deck management menu"
                onClick={() => setDeckMenuOpen(false)}
              />
              <div
                className="mode-switcher-menu mode-switcher-menu--right anim-pop-in"
                role="menu"
                aria-label="Deck management options"
              >
                <div className="mode-switcher-sheet-title" aria-hidden="true">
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
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
                    >
                      <StudioIcon size={15} />
                      <span>Rename Deck</span>
                    </span>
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
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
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
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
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
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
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
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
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
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
                    >
                      <TrashIcon size={15} />
                      <span>Delete Deck</span>
                    </span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Deck Summary & Compact Action Toolbar (Study Now + Gizmo Mode Dropdown + Add Cards) */}
      <section
        className={`surface-panel${modeMenuOpen ? ' dropdown-elevated' : ''}`}
        style={{
          padding: 'var(--space-5)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-4)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 'var(--space-3)',
          }}
        >
          <div style={{ minWidth: 0, flex: '1 1 auto' }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 'var(--space-2)',
                marginBottom: 'var(--space-2)',
              }}
            >
              <span className="pill-caramel">
                <span
                  className="deck-folder-dot"
                  style={{ backgroundColor: deck.colorAccent || '#F6C445' }}
                  aria-hidden="true"
                />
                <span>{deck.subjectTag}</span>
              </span>

              {stats.totalCount === 0 ? (
                <span className="pill-caramel">Empty deck</span>
              ) : stats.dueCount > 0 ? (
                <span className="pill-apricot">{stats.dueCount} due</span>
              ) : (
                <span className="pill-matcha">All caught up</span>
              )}

              <span className="pill-caramel">
                {stats.totalCount} {stats.totalCount === 1 ? 'card' : 'cards'}
              </span>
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
                  className="btn-stationery"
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

          {stats.masteredCount > 0 && (
            <div
              style={{ flexShrink: 0 }}
              title={`${stats.masteredCount} mastered concepts`}
            >
              <BeretStamp size={46} />
            </div>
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
              data-mastered={stats.masteryPct >= 100 ? 'true' : 'false'}
              style={{
                width: `${stats.totalCount > 0 && stats.masteryPct > 0 ? Math.max(4, stats.masteryPct) : 0}%`,
              }}
            />
          </div>
        </div>

        {/* Primary Action Row: Study Now + Gizmo Mode Dropdown + Add Cards */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 'var(--space-3)',
          }}
        >
          <button
            type="button"
            className="btn-pudding"
            style={{ flex: '1 1 180px' }}
            disabled={stats.totalCount === 0}
            onClick={() => onStudyNow(effectiveSelectedMode)}
          >
            <StudyIcon size={18} />
            <span>
              {stats.totalCount === 0
                ? 'Study Now'
                : quizSettings.cardScope === 'due'
                  ? `Study Now (${stats.dueCount} due)`
                  : quizSettings.cardScope === 'shuffle_all'
                    ? `Study Now (Shuffle ${stats.totalCount})`
                    : `Study Now (${stats.totalCount})`}
            </span>
          </button>

          {/* Tactile Quiz Settings (Gear) Button */}
          <button
            type="button"
            className="btn-icon"
            style={{
              width: 'var(--tap-target-min)',
              height: 'var(--tap-target-min)',
              minWidth: 'var(--tap-target-min)',
              borderRadius: 'var(--radius-md)',
            }}
            aria-label="Quiz settings"
            title="Quiz settings"
            onClick={() => {
              setModeMenuOpen(false)
              setDeckMenuOpen(false)
              setSettingsOpen(true)
            }}
          >
            <SettingsIcon size={20} />
          </button>

          {/* Compact Gizmo-Style Test Mode Dropdown */}
          <div
            className="mode-switcher-wrap mode-switcher-wrap--toolbar"
            data-open={modeMenuOpen ? 'true' : 'false'}
            ref={modeMenuRef}
          >
            <button
              type="button"
              className="mode-switcher-pill mode-switcher-pill--toolbar"
              style={{ width: '100%' }}
              aria-haspopup="menu"
              aria-expanded={modeMenuOpen}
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
                <span style={{ color: 'var(--ink-secondary)', fontWeight: 700 }}>
                  Mode:
                </span>
                <span>{activeModeMeta.label}</span>
              </span>
              <ChevronDownIcon size={16} />
            </button>

            {modeMenuOpen && (
              <>
                <button
                  type="button"
                  className="mode-switcher-backdrop"
                  aria-label="Close test mode menu"
                  onClick={() => setModeMenuOpen(false)}
                />
                <div
                  className="mode-switcher-menu mode-switcher-menu--match-trigger anim-pop-in"
                  role="menu"
                  aria-label="Choose study test mode"
                >
                  <div className="mode-switcher-sheet-title" aria-hidden="true">
                    Test Mode
                  </div>
                  <div className="mode-switcher-list">
                    {TEST_MODES.map((mode) => {
                      const isDisabled =
                        mode.id === 'image_question' && stats.imageCount === 0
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
                            setSelectedMode(mode.id)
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
                              </span>
                              <span
                                style={{
                                  fontFamily: 'var(--font-body)',
                                  fontWeight: 500,
                                  fontSize: '0.7rem',
                                  opacity: isSelected ? 0.9 : 0.72,
                                }}
                              >
                                {mode.description}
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
            )}
          </div>

          <button
            type="button"
            className="btn-stationery"
            style={{ flex: '0 1 auto' }}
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
            className="btn-stationery"
            style={{ flex: '0 1 auto' }}
            onClick={() => setShowAddCards(true)}
          >
            <PlusIcon size={18} />
            <span>Add Cards</span>
          </button>
        </div>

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

      {/* Full Card List */}
      <section
        aria-label="Deck cards"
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
            padding: '0 var(--space-1)',
          }}
        >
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

        {concepts.length === 0 ? (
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
            <SleepingPurinMuffin width={168} />
            <p
              style={{
                margin: 0,
                maxWidth: '38ch',
                fontSize: 'var(--text-sm)',
                color: 'var(--ink-secondary)',
                lineHeight: 'var(--leading-relaxed)',
              }}
            >
              No cards in this deck yet. Use <strong>+ Add Cards</strong> above
              to create your first question, highlight notes, or paste a batch!
            </p>
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-2)',
            }}
          >
            {concepts.map((concept) => {
              const isMastered = concept.stability >= MASTERY_STABILITY_DAYS
              const formatMeta =
                concept.cardFormat && concept.cardFormat !== 'qa'
                  ? getCardFormatMeta(concept.cardFormat)
                  : null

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
                    {formatMeta && (
                      <div style={{ marginBottom: '4px' }}>
                        <span
                          className="pill-caramel"
                          style={{ padding: '1px 8px', fontSize: '0.68rem' }}
                        >
                          {formatMeta.shortLabel}
                        </span>
                      </div>
                    )}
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
                    <div
                      style={{
                        fontSize: 'var(--text-xs)',
                        color: 'var(--ink-secondary)',
                        marginTop: '4px',
                        lineHeight: 'var(--leading-snug)',
                      }}
                    >
                      {concept.idealAnswer}
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-1)',
                      flexShrink: 0,
                    }}
                  >
                    {isMastered && <BeretStamp size={32} />}
                    <button
                      type="button"
                      className="btn-icon"
                      aria-label={`Edit ${concept.questionPrompt.slice(0, 30)}`}
                      title="Edit card"
                      onClick={() => setEditingConcept(concept)}
                    >
                      <StudioIcon size={16} />
                    </button>
                    <button
                      type="button"
                      className="btn-icon"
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

      {showAddCards && (
        <AddCardsWorkspace
          deck={deck}
          initialTestMode={effectiveSelectedMode}
          onSelectMode={setSelectedMode}
          onClose={() => setShowAddCards(false)}
        />
      )}

      {editingConcept && (
        <InlineCardEditorModal
          concept={editingConcept}
          onClose={() => setEditingConcept(null)}
        />
      )}

      {/* Confirmation Dialog for Delete Deck / Clear All Cards / Reset Progress */}
      {confirmAction && (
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
                className="btn-stationery"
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
      )}
      {showTeachBack && (
        <FeynmanTeachBackModal
          deck={deck}
          concepts={concepts}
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
