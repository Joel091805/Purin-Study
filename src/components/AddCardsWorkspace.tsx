import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CardFormat, Concept, Deck, TestMode } from '../db/schema'
import {
  addConcept,
  addConceptsBulk,
  deleteConcept,
  type NewConceptDraft,
} from '../db/dexie'
import { parseBulkPasteText, toConceptDrafts } from '../engine/bulkParser'
import {
  applyTextareaRangeToCloze,
  buildHighlightedPhrases,
  parseInitialCloze,
  tokenizeHighlightText,
  type SingleCardClozeOutput,
} from '../engine/clozeHighlighter'
import {
  buildProgressiveAnswerPlan,
  cardFormatToTestMode,
  DEFAULT_TEST_MODE,
  filterCleanStudyTags,
  getConceptMasteryStatus,
  testModeToCardFormat,
} from '../engine/testModes'
import {
  CheckIcon,
  CloseIcon,
  PlusIcon,
  PurinHighlighterIcon,
  SearchIcon,
  StudioIcon,
  TrashIcon,
} from '../assets/purin'
import { FileImportTab } from './FileImportTab'
import { HighlightNoteEditor } from './HighlightNoteEditor'
import { InlineCardEditorModal } from './InlineCardEditorModal'
import {
  PolymorphicCardForm,
  type PolymorphicCardDraft,
  type PolymorphicCardValues,
} from './PolymorphicCardForm'
import { StationeryBackdrop } from './StationeryBackdrop'

export type AddCardTab = 'quick' | 'highlight' | 'bulk' | 'import'

const ADD_CARD_TABS: ReadonlyArray<{ id: AddCardTab; label: string }> = [
  { id: 'quick', label: 'Quick Card' },
  { id: 'highlight', label: 'Highlight Notes' },
  { id: 'bulk', label: 'Bulk Paste' },
  { id: 'import', label: 'Import File' },
]

const NOTES_EXAMPLE = `Photosynthesis takes place in the chloroplasts of plant cells.
Chlorophyll absorbs sunlight to convert carbon dioxide and water into glucose and oxygen.
The light-dependent reactions occur in the thylakoid membranes, while the Calvin cycle takes place in the stroma.`

const BULK_SAMPLE = `Mitochondria :: Organelle that generates most of the cell's supply of ATP
Q: What is the chemical symbol for gold? A: Au
Photosynthesis\tProcess by which plants convert light energy into chemical energy`

interface AddCardsWorkspaceProps {
  deck: Deck
  concepts: Concept[]
  initialTab?: AddCardTab
  initialDraft?: PolymorphicCardDraft
  initialTestMode?: TestMode
  aiKeyConfigured?: boolean
  onOpenAiSettings?: () => void
  onSelectMode?: (mode: TestMode) => void
  onClose: () => void
}

export function AddCardsWorkspace({
  deck,
  concepts,
  initialTab = 'quick',
  initialDraft,
  initialTestMode = DEFAULT_TEST_MODE,
  aiKeyConfigured,
  onOpenAiSettings,
  onSelectMode,
  onClose,
}: AddCardsWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<AddCardTab>(initialTab)
  const [quickDraft, setQuickDraft] = useState<PolymorphicCardDraft | undefined>(
    initialDraft,
  )
  const [bulkText, setBulkText] = useState('')
  const [savingBulk, setSavingBulk] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [sessionAddedIds, setSessionAddedIds] = useState<string[]>([])
  const [cardSearch, setCardSearch] = useState('')
  const [editingConcept, setEditingConcept] = useState<Concept | null>(null)

  // Highlight Notes unified Mode A / Mode B state
  const [notesRawText, setNotesRawText] = useState('')
  const [notesClozeSentence, setNotesClozeSentence] = useState('')
  const [notesWordCount, setNotesWordCount] = useState(0)
  const [isHighlightingNotes, setIsHighlightingNotes] = useState(false)
  const [notesEditorKey, setNotesEditorKey] = useState(0)
  const [notesClearSignal, setNotesClearSignal] = useState(0)
  const [creatingNotesCards, setCreatingNotesCards] = useState(false)
  const notesTextareaRef = useRef<HTMLTextAreaElement | null>(null)
  const deckCardsPanelRef = useRef<HTMLElement | null>(null)

  const notesHighlightedPhrases = useMemo(() => {
    if (!notesClozeSentence.trim()) return []
    const parsed = parseInitialCloze(notesClozeSentence)
    if (parsed.highlightedWordIndices.size === 0) return []
    const tokens = tokenizeHighlightText(parsed.rawText)
    return buildHighlightedPhrases(
      parsed.rawText,
      tokens,
      parsed.highlightedWordIndices,
    )
  }, [notesClozeSentence])

  const notesStudyPreviewPlan = useMemo(() => {
    if (notesWordCount === 0 || !notesClozeSentence.trim()) {
      return { enabled: false, tokens: [] }
    }
    const previewStub = {
      id: 'preview_notes',
      deckId: deck.id,
      coreTerm: '',
      questionPrompt: '',
      idealAnswer: notesRawText,
      clozeSentence: notesClozeSentence,
      plausibleDistractors: [],
      remediationNote: '',
      cognitiveLevel: 'recall',
      tags: [],
      due: 0,
      stability: 0,
      difficulty: 0,
      elapsed_days: 0,
      scheduled_days: 0,
      reps: 0,
      lapses: 0,
      state: 0,
      createdAt: 0,
      updatedAt: 0,
    } as Concept
    return buildProgressiveAnswerPlan(previewStub)
  }, [deck.id, notesClozeSentence, notesRawText, notesWordCount])

  const handleNotesClozeChange = useCallback((output: SingleCardClozeOutput) => {
    setNotesClozeSentence(output.phrases.length > 0 ? output.clozeSentence : '')
    setNotesWordCount(
      typeof output.wordCount === 'number'
        ? output.wordCount
        : output.phrases.reduce(
            (sum, phrase) =>
              sum + phrase.trim().split(/\s+/).filter(Boolean).length,
            0,
          ),
    )
    setNotesRawText((prev) =>
      prev.trim() === output.rawText ? prev : output.rawText,
    )
  }, [])

  const handleNotesTextareaChange = (nextValue: string) => {
    setNotesRawText(nextValue)
    setNotesClozeSentence('')
    setNotesWordCount(0)
  }

  const handleNotesTextareaDragSelect = () => {
    const el = notesTextareaRef.current
    if (!el) return
    const start = el.selectionStart ?? 0
    const end = el.selectionEnd ?? 0
    if (end <= start) return
    if (!notesRawText.slice(start, end).trim()) return

    const result = applyTextareaRangeToCloze(
      notesRawText,
      notesClozeSentence,
      start,
      end,
    )
    if (!result) return

    try {
      const collapsePos = Math.min(end, el.value.length)
      el.setSelectionRange(collapsePos, collapsePos)
    } catch {
      // Ignore selection collapse restrictions
    }
    window.getSelection?.()?.removeAllRanges()

    setNotesClozeSentence(result.clozeSentence)
    setNotesWordCount(result.wordCount ?? 0)
    setIsHighlightingNotes(true)
  }

  const handleSwitchNotesToEditText = () => {
    setIsHighlightingNotes(false)
    requestAnimationFrame(() => {
      notesTextareaRef.current?.focus()
    })
  }

  const handleClearNotesHighlights = () => {
    if (isHighlightingNotes) {
      setNotesClearSignal((s) => s + 1)
    }
    setNotesClozeSentence('')
    setNotesWordCount(0)
  }

  const handleResetNotesDraft = () => {
    setNotesRawText('')
    setNotesClozeSentence('')
    setNotesWordCount(0)
    setIsHighlightingNotes(false)
    setNotesEditorKey((k) => k + 1)
  }

  const parsedBulkCards = useMemo(() => parseBulkPasteText(bulkText), [bulkText])
  const initialFormat: CardFormat =
    quickDraft?.cardFormat ?? testModeToCardFormat(initialTestMode)

  const handleQuickDraftChange = useCallback((draft: PolymorphicCardDraft) => {
    setQuickDraft(draft)
  }, [])

  const flashToast = (message: string) => {
    setToastMessage(message)
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev))
    }, 2600)
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !editingConcept) {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [editingConcept, onClose])

  const sessionIdSet = useMemo(
    () => new Set(sessionAddedIds),
    [sessionAddedIds],
  )

  const orderedDeckCards = useMemo(() => {
    const byId = new Map<string, Concept>()
    for (const c of concepts) byId.set(c.id, c)

    const newlyAdded: Concept[] = []
    for (const id of sessionAddedIds) {
      const found = byId.get(id)
      if (found) newlyAdded.push(found)
    }

    const existing = concepts
      .filter((c) => !sessionIdSet.has(c.id))
      .sort((a, b) => b.createdAt - a.createdAt)

    return [...newlyAdded, ...existing]
  }, [concepts, sessionAddedIds, sessionIdSet])

  const filteredDeckCards = useMemo(() => {
    const q = cardSearch.trim().toLowerCase()
    if (!q) return orderedDeckCards
    return orderedDeckCards.filter((c) => {
      if (c.questionPrompt.toLowerCase().includes(q)) return true
      if (c.idealAnswer.toLowerCase().includes(q)) return true
      if (c.coreTerm && c.coreTerm.toLowerCase().includes(q)) return true
      if (filterCleanStudyTags(c.tags).some((t) => t.toLowerCase().includes(q)))
        return true
      return false
    })
  }, [cardSearch, orderedDeckCards])

  const showCardSearch = concepts.length >= 6

  const handleSaveQuickCard = async (values: PolymorphicCardValues) => {
    const created = await addConcept({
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
    setQuickDraft(undefined)
    setSessionAddedIds((prev) => [created.id, ...prev])
    flashToast('Saved card to deck!')
  }

  const handleHighlightCardsCreated = (created: Concept[]) => {
    if (created.length === 0) return
    const ids = created.map((c) => c.id).reverse()
    setSessionAddedIds((prev) => [...ids, ...prev])
    flashToast(
      `Created ${created.length} ${created.length === 1 ? 'card' : 'cards'} from highlights!`,
    )
  }

  const handleCreateNotesCards = async () => {
    if (notesHighlightedPhrases.length === 0 || creatingNotesCards) return
    setCreatingNotesCards(true)
    try {
      const drafts: NewConceptDraft[] = notesHighlightedPhrases.map((item) => ({
        deckId: deck.id,
        coreTerm: item.phrase.slice(0, 60),
        questionPrompt: item.clozeSentence.replace(
          /\{\{c\d+::([^}]+)\}\}/g,
          '___',
        ),
        idealAnswer: item.phrase,
        clozeSentence: item.clozeSentence,
        cardFormat: 'cloze',
      }))
      const created = await addConceptsBulk(drafts)
      handleClearNotesHighlights()
      handleHighlightCardsCreated(created)
    } finally {
      setCreatingNotesCards(false)
    }
  }

  const handleImportedCardsSaved = (created: Concept[]) => {
    if (created.length === 0) return
    const ids = created.map((c) => c.id).reverse()
    setSessionAddedIds((prev) => [...ids, ...prev])
    flashToast(
      `Imported ${created.length} ${created.length === 1 ? 'card' : 'cards'} to deck!`,
    )
  }

  const handleSaveBulkCards = async () => {
    if (parsedBulkCards.length === 0 || savingBulk) return
    setSavingBulk(true)
    try {
      const drafts = toConceptDrafts(deck.id, parsedBulkCards)
      const created = await addConceptsBulk(drafts)
      setBulkText('')
      const ids = created.map((c) => c.id).reverse()
      setSessionAddedIds((prev) => [...ids, ...prev])
      flashToast(
        `Added ${created.length} ${created.length === 1 ? 'card' : 'cards'}!`,
      )
    } finally {
      setSavingBulk(false)
    }
  }

  const handleDeleteDeckCard = async (conceptId: string) => {
    await deleteConcept(conceptId)
    setSessionAddedIds((prev) => prev.filter((id) => id !== conceptId))
    flashToast('Removed card')
  }

  return (
    <main
      className="purin-stage purin-stage--wide workspace-shell"
      aria-labelledby="add-cards-workspace-title"
    >
      <div className="workspace-mobile-backdrop" aria-hidden="true">
        <StationeryBackdrop />
      </div>

      <div className="workspace-inner">
        {/* Top Workspace Header: Single Clean Left Alignment Axis */}
        <header className="workspace-header">
          <div className="workspace-header-leading">
            <button
              type="button"
              className="btn-ghost workspace-back-btn"
              onClick={onClose}
              aria-label={`Back to ${deck.title}`}
            >
              <span aria-hidden="true">←</span>
              <span className="workspace-back-label-desktop">Back to Deck</span>
              <span className="workspace-back-label-mobile">{deck.title}</span>
            </button>

            <h1 id="add-cards-workspace-title" className="workspace-title-inline">
              <span>Add Cards</span>
              <span className="workspace-title-sep" aria-hidden="true">
                ·
              </span>
              <span className="workspace-title-deck">{deck.title}</span>
            </h1>
          </div>

          <div className="workspace-header-actions">
            {toastMessage && (
              <span className="pill-matcha workspace-toast anim-pop-in" role="status">
                <CheckIcon size={14} />
                <span>{toastMessage}</span>
              </span>
            )}
            <button
              type="button"
              className="btn-ghost workspace-cards-jump-btn"
              onClick={() => {
                deckCardsPanelRef.current?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'start',
                })
              }}
            >
              <span>Cards ({concepts.length})</span>
              <span aria-hidden="true">↓</span>
            </button>
          </div>
        </header>

        {/* 4 Mode Tabs aligned cleanly to the same left axis */}
        <div className="workspace-tabs-row">
          <div
            className="folder-tabs studio-tabs workspace-tabs"
            role="tablist"
            aria-label="Card creation mode"
          >
            {ADD_CARD_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                className="tab-folder"
                aria-selected={activeTab === tab.id}
                data-active={activeTab === tab.id ? 'true' : 'false'}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Full-Width 2-Column Studio Grid (1.35fr editor + 0.95fr live existing deck cards) */}
        <div className="workspace-grid">
          {/* Left / Primary Authoring Column */}
          <section className="workspace-editor-col" aria-label="Card editor">
            {activeTab === 'quick' && (
              <PolymorphicCardForm
                initialDraft={quickDraft}
                initialFormat={initialFormat}
                spacious
                submitLabel="Save Card"
                submitIcon="plus"
                resetAfterSubmit
                onDraftChange={handleQuickDraftChange}
                onFormatChange={(fmt) =>
                  onSelectMode?.(cardFormatToTestMode(fmt))
                }
                onOpenAiSettings={onOpenAiSettings}
                onSubmit={handleSaveQuickCard}
              />
            )}

            {activeTab === 'highlight' && (
              <div className="unified-card-box unified-card-box--spacious">
                <div className="unified-card-section">
                  <div className="highlighter-header-row">
                    <div className="highlighter-header-left">
                      {notesRawText.trim().length > 0 && notesWordCount > 0 ? (
                        <>
                          <label
                            htmlFor="notes-highlight-textarea"
                            className="sr-only"
                          >
                            Study Notes
                          </label>
                          <span
                            className="highlighter-header-label"
                            data-active="true"
                          >
                            {notesWordCount}{' '}
                            {notesWordCount === 1 ? 'word' : 'words'} blanked
                          </span>
                        </>
                      ) : (
                        <>
                          <label
                            htmlFor="notes-highlight-textarea"
                            className="unified-card-label"
                          >
                            Study Notes
                          </label>
                          {notesRawText.trim().length > 0 && (
                            <span
                              className="highlighter-desktop-hint-group"
                              aria-hidden="true"
                            >
                              <span className="highlighter-icon-pill">
                                <PurinHighlighterIcon size={15} />
                              </span>
                              <span className="highlighter-header-label">
                                Drag across words to blank
                              </span>
                            </span>
                          )}
                        </>
                      )}
                    </div>

                    <div className="highlighter-header-actions">
                      {!notesRawText.trim() && (
                        <button
                          type="button"
                          className="btn-ghost highlighter-mode-btn"
                          onClick={() => handleNotesTextareaChange(NOTES_EXAMPLE)}
                        >
                          Load Example
                        </button>
                      )}
                      {notesRawText.trim().length > 0 && (
                        <button
                          type="button"
                          className={`btn-ghost highlighter-mode-btn${
                            !isHighlightingNotes
                              ? ' highlighter-mode-btn--promote'
                              : ''
                          }`}
                          onClick={() => {
                            if (isHighlightingNotes) {
                              handleSwitchNotesToEditText()
                            } else {
                              setIsHighlightingNotes(true)
                            }
                          }}
                        >
                          {isHighlightingNotes ? 'Edit Text' : 'Highlight Words'}
                        </button>
                      )}
                      {notesWordCount > 0 && (
                        <button
                          type="button"
                          className="btn-ghost highlighter-clear-btn"
                          onClick={handleClearNotesHighlights}
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  {isHighlightingNotes && notesRawText.trim().length > 0 ? (
                    <HighlightNoteEditor
                      key={notesEditorKey}
                      mode="notes"
                      deckId={deck.id}
                      externalAnswerHeader
                      canvasOnly
                      clearHighlightsSignal={notesClearSignal}
                      initialText={notesClozeSentence || notesRawText}
                      onRequestEditText={handleSwitchNotesToEditText}
                      onClozeChange={handleNotesClozeChange}
                    />
                  ) : (
                    <textarea
                      ref={notesTextareaRef}
                      id="notes-highlight-textarea"
                      className={`unified-card-textarea${
                        notesRawText.trim().length > 0
                          ? ' unified-card-textarea--highlighter'
                          : ''
                      }`}
                      style={{ minHeight: '150px' }}
                      value={notesRawText}
                      onChange={(e) => handleNotesTextareaChange(e.target.value)}
                      onMouseUp={handleNotesTextareaDragSelect}
                      onTouchEnd={handleNotesTextareaDragSelect}
                      placeholder="Paste or type study notes, then drag across words to turn them into flashcards..."
                    />
                  )}

                  {notesWordCount > 0 && notesStudyPreviewPlan.enabled && (
                    <div
                      className="study-preview-strip"
                      aria-label="Study preview"
                    >
                      <span className="study-preview-label">Study preview</span>
                      <div className="study-slot-row study-slot-row--compact">
                        {notesStudyPreviewPlan.tokens.map((tok) =>
                          tok.isBlankable ? (
                            <span
                              key={tok.id}
                              className="study-slot-pill study-slot-pill--blank"
                              aria-label="Blank slot"
                            >
                              _
                            </span>
                          ) : (
                            <span key={tok.id} className="study-slot-context">
                              {tok.text}
                            </span>
                          ),
                        )}
                      </div>
                    </div>
                  )}

                  <p className="notes-helper-caption">
                    Each highlighted phrase creates one Fill-the-Blanks card.
                  </p>
                </div>

                <div className="unified-card-footer">
                  <div className="unified-card-footer-left">
                    <button
                      type="button"
                      className="btn-icon--ghost"
                      disabled={!notesRawText.trim()}
                      onClick={handleResetNotesDraft}
                      aria-label="Clear notes draft"
                      title="Clear notes"
                    >
                      <TrashIcon size={16} />
                    </button>
                  </div>

                  <div className="unified-card-footer-right">
                    <button
                      type="button"
                      className="btn-pudding unified-card-save-btn"
                      disabled={
                        notesHighlightedPhrases.length === 0 ||
                        creatingNotesCards
                      }
                      onClick={() => void handleCreateNotesCards()}
                    >
                      <PlusIcon size={17} />
                      <span>
                        Create {notesHighlightedPhrases.length}{' '}
                        {notesHighlightedPhrases.length === 1
                          ? 'Card'
                          : 'Cards'}
                        <span className="notes-create-suffix">
                          {' '}
                          from Highlights
                        </span>
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'bulk' && (
              <div
                className="card-stationery"
                style={{
                  padding: 'var(--space-6)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--space-4)',
                }}
              >
                <div className="field-label">
                  <label htmlFor="bulk-paste-input">
                    Paste pairs (<code>Term :: Definition</code>,{' '}
                    <code>Q: ... A: ...</code>, or TSV)
                  </label>
                  <button
                    type="button"
                    className="btn-stationery"
                    style={{
                      minHeight: '30px',
                      padding: '0 10px',
                      fontSize: 'var(--text-xs)',
                    }}
                    onClick={() => setBulkText(BULK_SAMPLE)}
                  >
                    Load Example
                  </button>
                </div>

                <textarea
                  id="bulk-paste-input"
                  className="textarea-stationery"
                  style={{
                    minHeight: '180px',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 'var(--text-sm)',
                  }}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={'Term :: Definition\nQ: Question? A: Answer'}
                />

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 'var(--space-3)',
                  }}
                >
                  <span className="pill-caramel">
                    {parsedBulkCards.length}{' '}
                    {parsedBulkCards.length === 1 ? 'card' : 'cards'} detected
                  </span>
                  <button
                    type="button"
                    className="btn-pudding"
                    disabled={parsedBulkCards.length === 0 || savingBulk}
                    onClick={() => void handleSaveBulkCards()}
                  >
                    <CheckIcon size={18} />
                    <span>
                      Import {parsedBulkCards.length}{' '}
                      {parsedBulkCards.length === 1 ? 'Card' : 'Cards'}
                    </span>
                  </button>
                </div>

                {parsedBulkCards.length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 'var(--space-2)',
                    }}
                  >
                    {parsedBulkCards.slice(0, 5).map((card, idx) => (
                      <div
                        key={idx}
                        className="card-list-row"
                        style={{ flexDirection: 'column', gap: '2px' }}
                      >
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: 'var(--text-sm)',
                          }}
                        >
                          {card.questionPrompt}
                        </div>
                        <div
                          style={{
                            color: 'var(--ink-secondary)',
                            fontSize: 'var(--text-xs)',
                          }}
                        >
                          {card.idealAnswer}
                        </div>
                      </div>
                    ))}
                    {parsedBulkCards.length > 5 && (
                      <span
                        style={{
                          fontSize: 'var(--text-xs)',
                          color: 'var(--ink-muted)',
                        }}
                      >
                        + {parsedBulkCards.length - 5} more ready to import
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'import' && (
              <FileImportTab
                deck={deck}
                aiKeyConfigured={aiKeyConfigured}
                onOpenAiSettings={onOpenAiSettings}
                onCardsSaved={handleImportedCardsSaved}
              />
            )}
          </section>

          {/* Right / Bottom Live Existing Deck Cards Panel */}
          <aside
            ref={deckCardsPanelRef}
            className="surface-panel workspace-deck-cards-panel"
            aria-label={`Cards in ${deck.title}`}
          >
            <div className="workspace-deck-cards-header">
              <h2
                className="workspace-deck-cards-title"
                title={`Cards in ${deck.title} (${concepts.length})`}
              >
                <span className="workspace-deck-cards-heading-text">
                  Cards in {deck.title}
                </span>
                <span className="pill-caramel">{concepts.length}</span>
              </h2>

              {showCardSearch && (
                <div className="card-search-wrap workspace-card-search">
                  <span className="card-search-icon" aria-hidden="true">
                    <SearchIcon size={15} />
                  </span>
                  <input
                    type="search"
                    className="input-stationery card-search-input workspace-card-search-input"
                    value={cardSearch}
                    onChange={(e) => setCardSearch(e.target.value)}
                    placeholder="Search deck cards..."
                    aria-label={`Search cards in ${deck.title}`}
                  />
                  {cardSearch && (
                    <button
                      type="button"
                      className="card-search-clear"
                      onClick={() => setCardSearch('')}
                      aria-label="Clear card search"
                      title="Clear search"
                    >
                      <CloseIcon size={14} />
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="workspace-deck-cards-list">
              {concepts.length === 0 ? (
                <p className="workspace-cards-empty">
                  No cards in this deck yet. New cards appear here.
                </p>
              ) : filteredDeckCards.length === 0 ? (
                <div className="workspace-cards-empty-search">
                  <p style={{ margin: 0 }}>
                    No cards match &ldquo;{cardSearch.trim()}&rdquo;.
                  </p>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ minHeight: '34px', fontSize: 'var(--text-xs)' }}
                    onClick={() => setCardSearch('')}
                  >
                    Clear Search
                  </button>
                </div>
              ) : (
                filteredDeckCards.map((card) => {
                  const masteryStatus = getConceptMasteryStatus(card)
                  const primaryTopicTag = filterCleanStudyTags(card.tags)[0] ?? null
                  const isSessionAdded = sessionIdSet.has(card.id)
                  return (
                    <article
                      key={card.id}
                      className={`card-list-row workspace-deck-card-row${isSessionAdded ? ' workspace-deck-card-row--new anim-pop-in' : ''}`}
                    >
                      <div style={{ minWidth: 0, flex: '1 1 auto' }}>
                        <div className="workspace-card-badges">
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
                          {isSessionAdded && (
                            <span className="card-new-badge">Just added</span>
                          )}
                        </div>
                        <div className="workspace-card-question">
                          {card.questionPrompt}
                        </div>
                        <div className="card-list-answer-clamp">
                          {card.idealAnswer}
                        </div>
                      </div>

                      <div className="workspace-card-actions">
                        <button
                          type="button"
                          className="btn-icon--ghost"
                          style={{
                            width: '32px',
                            height: '32px',
                            minWidth: '32px',
                          }}
                          aria-label={`Edit ${card.questionPrompt.slice(0, 28)}`}
                          title="Edit card"
                          onClick={() => setEditingConcept(card)}
                        >
                          <StudioIcon size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn-icon--ghost"
                          style={{
                            width: '32px',
                            height: '32px',
                            minWidth: '32px',
                          }}
                          aria-label={`Delete ${card.questionPrompt.slice(0, 28)}`}
                          title="Delete card"
                          onClick={() => void handleDeleteDeckCard(card.id)}
                        >
                          <TrashIcon size={14} />
                        </button>
                      </div>
                    </article>
                  )
                })
              )}
            </div>
          </aside>
        </div>
      </div>

      {editingConcept && (
        <InlineCardEditorModal
          concept={editingConcept}
          onOpenAiSettings={onOpenAiSettings}
          onClose={() => setEditingConcept(null)}
        />
      )}
    </main>
  )
}
