import { useMemo, useRef, useState } from 'react'
import type { Concept, Deck } from '../db/schema'
import {
  addConcept,
  addConceptsBulk,
  createDeck,
  deleteConcept,
} from '../db/dexie'
import { parseBulkPasteText, toConceptDrafts } from '../engine/bulkParser'
import { MASTERY_STABILITY_DAYS } from '../engine/recallLadder'
import {
  BeretStamp,
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  PlusIcon,
  StudioIcon,
} from '../assets/purin'
import { ClozeText } from './ClozeText'
import { InlineCardEditorModal } from './InlineCardEditorModal'

type StudioMode = 'quick' | 'bulk'

interface ManualDeckStudioProps {
  decks: Deck[]
  activeDeck: Deck
  concepts: Concept[]
  onSelectDeck: (deckId: string) => void
  onStartStudy: () => void
}

const BULK_SAMPLE = `OSPF Hello Interval :: Default 10 seconds on broadcast Ethernet links (Dead interval is 4x = 40s) :: Dead timer is always 4× Hello by default.
Q: What VLAN IDs are reserved for normal-range VLANs on Cisco switches? A: VLANs 1 through 1005.
Native VLAN\tThe single VLAN on an 802.1Q trunk whose frames are sent untagged`

export function ManualDeckStudio({
  decks,
  activeDeck,
  concepts,
  onSelectDeck,
  onStartStudy,
}: ManualDeckStudioProps) {
  const [mode, setMode] = useState<StudioMode>('quick')
  const [showNewDeckForm, setShowNewDeckForm] = useState(false)
  const [newDeckTitle, setNewDeckTitle] = useState('')
  const [newDeckSubject, setNewDeckSubject] = useState('')

  // Quick Card Form state
  const [coreTerm, setCoreTerm] = useState('')
  const [questionPrompt, setQuestionPrompt] = useState('')
  const [idealAnswer, setIdealAnswer] = useState('')
  const [clozeSentence, setClozeSentence] = useState('')
  const [remediationNote, setRemediationNote] = useState('')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [editingConcept, setEditingConcept] = useState<Concept | null>(null)

  // Bulk Paste state
  const [bulkText, setBulkText] = useState('')

  const promptInputRef = useRef<HTMLTextAreaElement | null>(null)
  const clozeInputRef = useRef<HTMLTextAreaElement | null>(null)

  const parsedBulkCards = useMemo(() => parseBulkPasteText(bulkText), [bulkText])

  const flashToast = (message: string) => {
    setToastMessage(message)
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev))
    }, 2400)
  }

  const handleCreateDeck = async () => {
    if (!newDeckTitle.trim()) return
    const created = await createDeck({
      title: newDeckTitle,
      subjectTag: newDeckSubject || 'Study',
    })
    setNewDeckTitle('')
    setNewDeckSubject('')
    setShowNewDeckForm(false)
    onSelectDeck(created.id)
    flashToast(`Created deck "${created.title}"`)
  }

  const handleWrapClozeSelection = () => {
    const el = clozeInputRef.current
    if (!el) return
    const start = el.selectionStart
    const end = el.selectionEnd
    if (start === end) {
      flashToast('Highlight a word in Cloze first to wrap it.')
      return
    }
    const selected = clozeSentence.slice(start, end)
    const wrapped = `{{c1::${selected}}}`
    const nextValue =
      clozeSentence.slice(0, start) + wrapped + clozeSentence.slice(end)
    setClozeSentence(nextValue)

    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start, start + wrapped.length)
    })
  }

  const handleSaveQuickCard = async () => {
    if (!questionPrompt.trim() || !idealAnswer.trim()) return
    await addConcept({
      deckId: activeDeck.id,
      coreTerm: coreTerm.trim() || questionPrompt.trim().slice(0, 60),
      questionPrompt,
      idealAnswer,
      clozeSentence,
      remediationNote,
    })

    setCoreTerm('')
    setQuestionPrompt('')
    setIdealAnswer('')
    setClozeSentence('')
    setRemediationNote('')
    flashToast('Saved card to deck!')
    requestAnimationFrame(() => {
      promptInputRef.current?.focus()
    })
  }

  const handleQuickKeyDown = (event: React.KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      void handleSaveQuickCard()
    }
  }

  const handleSaveBulkCards = async () => {
    if (parsedBulkCards.length === 0) return
    const drafts = toConceptDrafts(activeDeck.id, parsedBulkCards)
    await addConceptsBulk(drafts)
    setBulkText('')
    flashToast(`Added ${drafts.length} cards to ${activeDeck.title}!`)
  }

  const advancedFilledCount =
    (coreTerm.trim() ? 1 : 0) +
    (remediationNote.trim() ? 1 : 0) +
    (clozeSentence.trim() ? 1 : 0)

  return (
    <main className="purin-stage purin-stage--wide" style={{ gap: 'var(--space-4)' }}>
      {/* Deck Bar & Mode Switcher */}
      <section className="card-stationery" style={{ padding: 'var(--space-4)' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-3)',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)', minWidth: 0, maxWidth: '100%' }}>
            <label
              htmlFor="studio-deck-select"
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 800,
                fontSize: 'var(--text-sm)',
              }}
            >
              Deck:
            </label>
            <select
              id="studio-deck-select"
              className="input-stationery"
              style={{ width: 'auto', maxWidth: '100%', minWidth: 0, minHeight: '40px', padding: '6px 12px' }}
              value={activeDeck.id}
              onChange={(e) => onSelectDeck(e.target.value)}
            >
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn-stationery"
              style={{ minHeight: '40px' }}
              onClick={() => setShowNewDeckForm((v) => !v)}
            >
              <PlusIcon size={16} />
              <span>New Deck</span>
            </button>
          </div>

          <div className="folder-tabs" role="tablist" aria-label="Studio entry mode">
            <button
              type="button"
              role="tab"
              className="tab-folder"
              aria-selected={mode === 'quick'}
              data-active={mode === 'quick' ? 'true' : 'false'}
              onClick={() => setMode('quick')}
            >
              Quick Card
            </button>
            <button
              type="button"
              role="tab"
              className="tab-folder"
              aria-selected={mode === 'bulk'}
              data-active={mode === 'bulk' ? 'true' : 'false'}
              onClick={() => setMode('bulk')}
            >
              Bulk Paste
            </button>
          </div>
        </div>

        {showNewDeckForm && (
          <div
            className="anim-pop-in"
            style={{
              marginTop: 'var(--space-4)',
              paddingTop: 'var(--space-4)',
              borderTop: 'var(--border-hairline)',
              display: 'grid',
              gridTemplateColumns: '1fr auto',
              gap: 'var(--space-2)',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
              <input
                type="text"
                className="input-stationery"
                style={{ flex: '2 1 180px' }}
                placeholder="Deck title (e.g., Operating Systems — Threads)"
                value={newDeckTitle}
                onChange={(e) => setNewDeckTitle(e.target.value)}
              />
              <input
                type="text"
                className="input-stationery"
                style={{ flex: '1 1 110px' }}
                placeholder="Subject tag"
                value={newDeckSubject}
                onChange={(e) => setNewDeckSubject(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="btn-pudding"
              disabled={!newDeckTitle.trim()}
              onClick={() => void handleCreateDeck()}
            >
              Create
            </button>
          </div>
        )}
      </section>

      {toastMessage && (
        <div
          className="pill-matcha anim-pop-in"
          role="status"
          style={{ alignSelf: 'center', padding: '6px 14px' }}
        >
          <CheckIcon size={15} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Quick Card Form + Desktop Live Flashcard Preview */}
      {mode === 'quick' ? (
        <div className="studio-workbench-grid">
          <section
            className="card-stationery anim-pop-in"
            style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}
            onKeyDown={handleQuickKeyDown}
          >
            <div>
              <label className="field-label" htmlFor="quick-prompt">
                <span>Front / Question Prompt</span>
                <span className="keycap">Ctrl+↵ to save</span>
              </label>
              <textarea
                ref={promptInputRef}
                id="quick-prompt"
                className="textarea-stationery"
                value={questionPrompt}
                onChange={(e) => setQuestionPrompt(e.target.value)}
                placeholder="What happens when two OSPF routers have mismatched Hello timers?"
              />
            </div>

            <div>
              <label className="field-label" htmlFor="quick-answer">
                <span>Ideal Answer</span>
              </label>
              <textarea
                id="quick-answer"
                className="textarea-stationery"
                value={idealAnswer}
                onChange={(e) => setIdealAnswer(e.target.value)}
                placeholder="They fail to form an OSPF neighbor adjacency and remain in DOWN/INIT."
              />
            </div>

            {/* Collapsible Optional Fields (keeps Save Card above the fold on mobile) */}
            <div>
              <button
                type="button"
                className="btn-advanced-toggle"
                aria-expanded={showAdvanced}
                aria-controls="studio-advanced-fields"
                onClick={() => setShowAdvanced((v) => !v)}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                  <span>Advanced (Cloze &amp; Hint)</span>
                  {advancedFilledCount > 0 && (
                    <span className="pill-caramel">{advancedFilledCount} set</span>
                  )}
                </span>
                <span
                  style={{
                    display: 'inline-flex',
                    transform: showAdvanced ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform var(--dur-tap) var(--ease-smooth)',
                  }}
                >
                  <ChevronDownIcon size={18} />
                </span>
              </button>

              {showAdvanced && (
                <div
                  id="studio-advanced-fields"
                  className="anim-pop-in"
                  style={{
                    marginTop: 'var(--space-3)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 'var(--space-3)',
                  }}
                >
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                      gap: 'var(--space-3)',
                    }}
                  >
                    <div>
                      <label className="field-label" htmlFor="quick-term">
                        <span>Core Term (optional)</span>
                      </label>
                      <input
                        id="quick-term"
                        type="text"
                        className="input-stationery"
                        value={coreTerm}
                        onChange={(e) => setCoreTerm(e.target.value)}
                        placeholder="e.g., OSPF Hello Timer"
                      />
                    </div>

                    <div>
                      <label className="field-label" htmlFor="quick-hint">
                        <span>Pudding Break Hint (optional)</span>
                      </label>
                      <input
                        id="quick-hint"
                        type="text"
                        className="input-stationery"
                        value={remediationNote}
                        onChange={(e) => setRemediationNote(e.target.value)}
                        placeholder="Short mnemonic shown if missed"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="field-label">
                      <label htmlFor="quick-cloze">Cloze Sentence (optional)</label>
                      <button
                        type="button"
                        className="btn-stationery"
                        style={{ minHeight: '30px', padding: '0 10px', fontSize: 'var(--text-xs)' }}
                        onClick={handleWrapClozeSelection}
                      >
                        Wrap {'{{c1::word}}'}
                      </button>
                    </div>
                    <textarea
                      ref={clozeInputRef}
                      id="quick-cloze"
                      className="textarea-stationery"
                      style={{ minHeight: '72px' }}
                      value={clozeSentence}
                      onChange={(e) => setClozeSentence(e.target.value)}
                      placeholder="Highlight any key phrase here and click Wrap {{c1::word}}."
                    />
                  </div>
                </div>
              )}
            </div>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 'var(--space-3)',
              }}
            >
              <button type="button" className="btn-stationery" onClick={onStartStudy}>
                Study This Deck ({concepts.length})
              </button>
              <button
                type="button"
                className="btn-pudding"
                disabled={!questionPrompt.trim() || !idealAnswer.trim()}
                onClick={() => void handleSaveQuickCard()}
              >
                <PlusIcon size={18} />
                <span>Save &amp; Next Card</span>
                <span className="keycap">Ctrl+↵</span>
              </button>
            </div>
          </section>

          {/* Desktop Side-by-Side Live Flashcard Preview (visible at 900px+) */}
          <aside
            className="studio-preview-pane"
            aria-label="Live flashcard preview"
          >
            <div
              className="card-stationery"
              style={{
                padding: 'var(--space-5)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-4)',
                minHeight: '320px',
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
                <span className="pill-caramel">
                  {coreTerm.trim() ||
                    questionPrompt.trim().slice(0, 32) ||
                    'Core Term'}
                </span>
                <span className="pill-sky">Live Preview</span>
              </div>

              <div>
                <div
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontWeight: 800,
                    fontSize: 'var(--text-xs)',
                    color: 'var(--ink-secondary)',
                    marginBottom: '6px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                  }}
                >
                  Front Prompt
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: 'var(--text-base)',
                    fontWeight: 600,
                    lineHeight: 'var(--leading-relaxed)',
                    color: questionPrompt.trim()
                      ? 'var(--ink-primary)'
                      : 'var(--ink-muted)',
                  }}
                >
                  {questionPrompt.trim() ||
                    'Type a question on the left to preview your index card.'}
                </p>
              </div>

              {clozeSentence.trim() && (
                <div
                  style={{
                    padding: 'var(--space-3)',
                    backgroundColor: 'var(--surface-elevated)',
                    border: 'var(--border-hairline)',
                    borderRadius: 'var(--radius-md)',
                    fontSize: 'var(--text-sm)',
                    lineHeight: 'var(--leading-relaxed)',
                  }}
                >
                  <div
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontWeight: 800,
                      fontSize: 'var(--text-xs)',
                      color: 'var(--ink-secondary)',
                      marginBottom: '4px',
                    }}
                  >
                    Level 2 Cloze Preview
                  </div>
                  <ClozeText text={clozeSentence} reveal={false} />
                </div>
              )}

              <div
                style={{
                  paddingTop: 'var(--space-3)',
                  borderTop: 'var(--border-hairline)',
                }}
              >
                <div
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontWeight: 800,
                    fontSize: 'var(--text-xs)',
                    color: 'var(--state-matcha)',
                    marginBottom: '6px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                  }}
                >
                  Back · Ideal Answer
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: 'var(--text-sm)',
                    lineHeight: 'var(--leading-relaxed)',
                    color: idealAnswer.trim()
                      ? 'var(--ink-primary)'
                      : 'var(--ink-muted)',
                  }}
                >
                  {idealAnswer.trim() ||
                    'Your ideal answer will appear here once you start typing.'}
                </p>
              </div>

              {remediationNote.trim() && (
                <div
                  className="pudding-break-drawer"
                  style={{ marginTop: 0, padding: 'var(--space-3)' }}
                >
                  <div
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontWeight: 800,
                      fontSize: 'var(--text-xs)',
                      color: 'var(--state-apricot)',
                      marginBottom: '4px',
                    }}
                  >
                    Pudding Break Hint
                  </div>
                  <div style={{ fontSize: 'var(--text-xs)' }}>
                    {remediationNote}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      ) : (
        /* Bulk Paste Parser */
        <section
          className="card-stationery anim-pop-in"
          style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}
        >
          <div className="field-label">
            <label htmlFor="bulk-paste-input">
              Paste pairs (<code>Term :: Definition</code>, <code>Q: ... A: ...</code>, or TSV)
            </label>
            <button
              type="button"
              className="btn-stationery"
              style={{ minHeight: '30px', padding: '0 10px', fontSize: 'var(--text-xs)' }}
              onClick={() => setBulkText(BULK_SAMPLE)}
            >
              Load Example
            </button>
          </div>

          <textarea
            id="bulk-paste-input"
            className="textarea-stationery"
            style={{ minHeight: '140px', fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={'Term :: Definition :: Optional Hint\nQ: Question? A: Answer'}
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
              {parsedBulkCards.length} {parsedBulkCards.length === 1 ? 'card' : 'cards'} detected
            </span>
            <button
              type="button"
              className="btn-pudding"
              disabled={parsedBulkCards.length === 0}
              onClick={() => void handleSaveBulkCards()}
            >
              <CheckIcon size={18} />
              <span>Import {parsedBulkCards.length} Cards</span>
            </button>
          </div>

          {parsedBulkCards.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              {parsedBulkCards.slice(0, 6).map((card, idx) => (
                <div
                  key={idx}
                  className="code-block-stationery"
                  style={{ fontFamily: 'var(--font-body)' }}
                >
                  <div style={{ fontWeight: 700 }}>{card.questionPrompt}</div>
                  <div style={{ color: 'var(--ink-secondary)', marginTop: '2px' }}>
                    {card.idealAnswer}
                  </div>
                </div>
              ))}
              {parsedBulkCards.length > 6 && (
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
                  + {parsedBulkCards.length - 6} more ready to import
                </span>
              )}
            </div>
          )}
        </section>
      )}

      {/* Existing Cards List */}
      <section className="card-stationery" style={{ padding: 'var(--space-5)' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 'var(--space-3)',
          }}
        >
          <h3
            style={{
              margin: 0,
              fontFamily: 'var(--font-display)',
              fontWeight: 900,
              fontSize: 'var(--text-lg)',
            }}
          >
            Cards in {activeDeck.title} ({concepts.length})
          </h3>
        </div>

        {concepts.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--ink-secondary)', fontSize: 'var(--text-sm)' }}>
            No cards in this deck yet. Add one above!
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {concepts.map((concept) => (
              <div
                key={concept.id}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 'var(--space-3)',
                  padding: 'var(--space-3)',
                  backgroundColor: 'var(--surface-elevated)',
                  border: 'var(--border-hairline)',
                  borderRadius: 'var(--radius-md)',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontWeight: 800,
                      fontSize: 'var(--text-sm)',
                    }}
                  >
                    {concept.coreTerm}
                  </div>
                  <div
                    style={{
                      fontSize: 'var(--text-sm)',
                      color: 'var(--ink-secondary)',
                      marginTop: '2px',
                    }}
                  >
                    {concept.questionPrompt}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)', flexShrink: 0 }}>
                  {concept.stability >= MASTERY_STABILITY_DAYS && (
                    <BeretStamp size={34} />
                  )}
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label={`Edit ${concept.coreTerm}`}
                    onClick={() => setEditingConcept(concept)}
                  >
                    <StudioIcon size={16} />
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label={`Delete ${concept.coreTerm}`}
                    onClick={() => void deleteConcept(concept.id)}
                  >
                    <CloseIcon size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {editingConcept && (
        <InlineCardEditorModal
          concept={editingConcept}
          onClose={() => setEditingConcept(null)}
        />
      )}
    </main>
  )
}
