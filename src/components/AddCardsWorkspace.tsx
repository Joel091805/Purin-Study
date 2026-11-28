import { useEffect, useMemo, useState } from 'react'
import type { CardFormat, Concept, Deck, TestMode } from '../db/schema'
import { addConcept, addConceptsBulk, deleteConcept } from '../db/dexie'
import { parseBulkPasteText, toConceptDrafts } from '../engine/bulkParser'
import {
  cardFormatToTestMode,
  DEFAULT_TEST_MODE,
  getCardFormatMeta,
  testModeToCardFormat,
} from '../engine/testModes'
import { CheckIcon, CloseIcon } from '../assets/purin'
import { FileImportTab } from './FileImportTab'
import { HighlightNoteEditor } from './HighlightNoteEditor'
import {
  PolymorphicCardForm,
  type PolymorphicCardValues,
} from './PolymorphicCardForm'

type AddCardTab = 'quick' | 'highlight' | 'bulk' | 'import'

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
  initialTestMode?: TestMode
  onSelectMode?: (mode: TestMode) => void
  onClose: () => void
}

export function AddCardsWorkspace({
  deck,
  initialTestMode = DEFAULT_TEST_MODE,
  onSelectMode,
  onClose,
}: AddCardsWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<AddCardTab>('quick')
  const [bulkText, setBulkText] = useState('')
  const [savingBulk, setSavingBulk] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [sessionAdded, setSessionAdded] = useState<Concept[]>([])

  const parsedBulkCards = useMemo(() => parseBulkPasteText(bulkText), [bulkText])
  const initialFormat: CardFormat = testModeToCardFormat(initialTestMode)

  const flashToast = (message: string) => {
    setToastMessage(message)
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev))
    }, 2600)
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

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
    setSessionAdded((prev) => [created, ...prev])
    flashToast('Saved card to deck!')
  }

  const handleHighlightCardsCreated = (created: Concept[]) => {
    if (created.length === 0) return
    setSessionAdded((prev) => [...created.reverse(), ...prev])
    flashToast(
      `Created ${created.length} ${created.length === 1 ? 'card' : 'cards'} from highlights!`,
    )
  }

  const handleImportedCardsSaved = (created: Concept[]) => {
    if (created.length === 0) return
    setSessionAdded((prev) => [...created.reverse(), ...prev])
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
      setSessionAdded((prev) => [...created.reverse(), ...prev])
      flashToast(
        `Added ${created.length} ${created.length === 1 ? 'card' : 'cards'}!`,
      )
    } finally {
      setSavingBulk(false)
    }
  }

  const handleRemoveSessionCard = async (conceptId: string) => {
    await deleteConcept(conceptId)
    setSessionAdded((prev) => prev.filter((c) => c.id !== conceptId))
    flashToast('Removed card')
  }

  return (
    <div
      className="bg-paper-grain workspace-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-cards-workspace-title"
    >
      <div className="workspace-container">
        {/* Top Workspace Header: Single ← Back to Deck CTA + Deck Context */}
        <header className="workspace-header">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-3)',
              minWidth: 0,
              flex: '1 1 auto',
            }}
          >
            <button
              type="button"
              className="btn-stationery"
              style={{ minHeight: '42px', flexShrink: 0 }}
              onClick={onClose}
            >
              <span aria-hidden="true">←</span>
              <span>Back to Deck</span>
            </button>

            <div style={{ minWidth: 0 }}>
              <h1
                id="add-cards-workspace-title"
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 900,
                  fontSize: 'var(--text-xl)',
                  lineHeight: 'var(--leading-tight)',
                }}
              >
                Add Cards
              </h1>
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
                Adding to <strong>{deck.title}</strong>
              </p>
            </div>
          </div>

          {toastMessage && (
            <span className="pill-matcha anim-pop-in" role="status">
              <CheckIcon size={14} />
              <span>{toastMessage}</span>
            </span>
          )}
        </header>

        {/* Three Mode Tabs: Quick Card | Highlight Notes | Bulk Paste (+ Phase 3 Import File) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 'var(--space-3)',
          }}
        >
          <div
            className="folder-tabs"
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

        {/* Main Responsive Workspace Grid (Editor + Live Recently Added List) */}
        <div className="workspace-grid">
          {/* Left / Primary Authoring Column */}
          <section aria-label="Card editor">
            {activeTab === 'quick' && (
              <PolymorphicCardForm
                initialFormat={initialFormat}
                spacious
                submitLabel="Save Card"
                submitIcon="plus"
                resetAfterSubmit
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

          {/* Right / Bottom Live Session Feed: Recently Added in This Session */}
          <aside
            className="surface-panel workspace-recent-panel"
            aria-label="Recently added in this session"
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 'var(--space-2)',
              }}
            >
              <h2
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 900,
                  fontSize: 'var(--text-base)',
                }}
              >
                Recently Added in This Session
              </h2>
              <span className="pill-caramel">{sessionAdded.length}</span>
            </div>

            {sessionAdded.length === 0 ? (
              <p
                style={{
                  margin: 0,
                  fontSize: 'var(--text-xs)',
                  color: 'var(--ink-secondary)',
                  lineHeight: 'var(--leading-relaxed)',
                }}
              >
                Cards you create in Quick Card, Highlight Notes, Bulk Paste, or
                Import File will appear here live as you build your deck.
              </p>
            ) : (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--space-2)',
                }}
              >
                {sessionAdded.map((card) => {
                  const fmtMeta = getCardFormatMeta(card.cardFormat)
                  return (
                    <article
                      key={card.id}
                      className="card-list-row anim-pop-in"
                      style={{ padding: 'var(--space-3)' }}
                    >
                      <div style={{ minWidth: 0, flex: '1 1 auto' }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            marginBottom: '4px',
                          }}
                        >
                          <span
                            className="pill-caramel"
                            style={{ padding: '1px 8px', fontSize: '0.68rem' }}
                          >
                            {fmtMeta.shortLabel}
                          </span>
                        </div>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: 'var(--text-xs)',
                            color: 'var(--ink-primary)',
                            lineHeight: 'var(--leading-snug)',
                          }}
                        >
                          {card.questionPrompt}
                        </div>
                        <div
                          style={{
                            fontSize: 'var(--text-xs)',
                            color: 'var(--ink-secondary)',
                            marginTop: '3px',
                            lineHeight: 'var(--leading-snug)',
                          }}
                        >
                          {card.idealAnswer}
                        </div>
                      </div>

                      <button
                        type="button"
                        className="btn-icon"
                        style={{
                          width: '32px',
                          height: '32px',
                          minWidth: '32px',
                        }}
                        aria-label={`Remove ${card.questionPrompt.slice(0, 28)}`}
                        title="Remove card"
                        onClick={() => void handleRemoveSessionCard(card.id)}
                      >
                        <CloseIcon size={14} />
                      </button>
                    </article>
                  )
                })}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}
