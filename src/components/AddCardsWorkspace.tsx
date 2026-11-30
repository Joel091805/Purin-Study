import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CardFormat, Concept, Deck, TestMode } from '../db/schema'
import { addConcept, addConceptsBulk, deleteConcept } from '../db/dexie'
import { parseBulkPasteText, toConceptDrafts } from '../engine/bulkParser'
import {
  cardFormatToTestMode,
  DEFAULT_TEST_MODE,
  filterCleanStudyTags,
  getCardFormatMeta,
  testModeToCardFormat,
} from '../engine/testModes'
import {
  CheckIcon,
  CloseIcon,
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

const BULK_SAMPLE = `Mitochondria :: Organelle that generates most of the cell's supply of ATP
Q: What is the chemical symbol for gold? A: Au
Photosynthesis\tProcess by which plants convert light energy into chemical energy`

interface AddCardsWorkspaceProps {
  deck: Deck
  concepts: Concept[]
  initialTab?: AddCardTab
  initialDraft?: PolymorphicCardDraft
  initialTestMode?: TestMode
  onSelectMode?: (mode: TestMode) => void
  onClose: () => void
}

export function AddCardsWorkspace({
  deck,
  concepts,
  initialTab = 'quick',
  initialDraft,
  initialTestMode = DEFAULT_TEST_MODE,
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
            >
              <span aria-hidden="true">←</span>
              <span>Back to Deck</span>
            </button>

            <h1 id="add-cards-workspace-title" className="workspace-title-inline">
              <span>Add Cards</span>
              <span className="workspace-title-sep" aria-hidden="true">
                ·
              </span>
              <span className="workspace-title-deck">{deck.title}</span>
            </h1>
          </div>

          {toastMessage && (
            <span className="pill-matcha anim-pop-in" role="status">
              <CheckIcon size={14} />
              <span>{toastMessage}</span>
            </span>
          )}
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
                onSubmit={handleSaveQuickCard}
              />
            )}

            {activeTab === 'highlight' && (
              <div
                className="card-stationery"
                style={{ padding: 'var(--space-6)' }}
              >
                <HighlightNoteEditor
                  mode="notes"
                  deckId={deck.id}
                  onCardsCreated={handleHighlightCardsCreated}
                />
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
                onCardsSaved={handleImportedCardsSaved}
              />
            )}
          </section>

          {/* Right / Bottom Live Existing Deck Cards Panel */}
          <aside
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
                  const showFormatBadge = Boolean(
                    card.cardFormat && card.cardFormat !== 'qa',
                  )
                  const fmtMeta = showFormatBadge
                    ? getCardFormatMeta(card.cardFormat)
                    : null
                  const primaryTopicTag = filterCleanStudyTags(card.tags)[0] ?? null
                  const isNew = sessionIdSet.has(card.id)
                  const hasBadgeRow = Boolean(
                    fmtMeta || primaryTopicTag || isNew,
                  )
                  return (
                    <article
                      key={card.id}
                      className={`card-list-row workspace-deck-card-row${isNew ? ' workspace-deck-card-row--new anim-pop-in' : ''}`}
                    >
                      <div style={{ minWidth: 0, flex: '1 1 auto' }}>
                        {hasBadgeRow && (
                          <div className="workspace-card-badges">
                            {fmtMeta && (
                              <span className="card-format-badge">
                                {fmtMeta.shortLabel}
                              </span>
                            )}
                            {primaryTopicTag && (
                              <span className="card-tag-micro">
                                {primaryTopicTag}
                              </span>
                            )}
                            {isNew && (
                              <span className="card-new-badge">New</span>
                            )}
                          </div>
                        )}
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
          onClose={() => setEditingConcept(null)}
        />
      )}
    </main>
  )
}
