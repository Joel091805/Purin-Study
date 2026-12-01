import { useEffect, useMemo, useState } from 'react'
import type { Deck } from '../db/schema'
import { triggerHaptic, useSheetDragDismiss } from '../platform'
import { CheckIcon, CloseIcon, PurinSticker, StudyIcon } from '../assets/purin'
import { Portal } from './Portal'

interface DailyReviewModalProps {
  decks: Deck[]
  dueByDeckId: Map<string, number>
  initialSelectedDeckIds?: string[]
  onStart: (selectedDeckIds: string[], sessionTitle: string) => void
  onClose: () => void
}

interface SubjectGroup {
  subject: string
  deckIds: string[]
  dueCount: number
}

export function DailyReviewModal({
  decks,
  dueByDeckId,
  initialSelectedDeckIds,
  onStart,
  onClose,
}: DailyReviewModalProps) {
  const { sheetRef, backdropRef, grabZoneProps } = useSheetDragDismiss({
    isOpen: true,
    onClose,
  })
  const dueDecks = useMemo(
    () => decks.filter((d) => (dueByDeckId.get(d.id) ?? 0) > 0),
    [decks, dueByDeckId],
  )

  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    const validDueIds = new Set(dueDecks.map((d) => d.id))
    if (initialSelectedDeckIds && initialSelectedDeckIds.length > 0) {
      const filtered = initialSelectedDeckIds.filter((id) =>
        validDueIds.has(id),
      )
      if (filtered.length > 0) return filtered
    }
    return dueDecks.map((d) => d.id)
  })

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

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])

  const subjectGroups = useMemo<SubjectGroup[]>(() => {
    const map = new Map<string, { deckIds: string[]; dueCount: number }>()
    for (const deck of dueDecks) {
      const subj = deck.subjectTag.trim()
      if (!subj) continue
      const due = dueByDeckId.get(deck.id) ?? 0
      const entry = map.get(subj) ?? { deckIds: [], dueCount: 0 }
      entry.deckIds.push(deck.id)
      entry.dueCount += due
      map.set(subj, entry)
    }
    return Array.from(map.entries())
      .map(([subject, data]) => ({
        subject,
        deckIds: data.deckIds,
        dueCount: data.dueCount,
      }))
      .sort((a, b) =>
        a.subject.localeCompare(b.subject, undefined, {
          numeric: true,
          sensitivity: 'base',
        }),
      )
  }, [dueByDeckId, dueDecks])

  const totalDue = useMemo(
    () =>
      dueDecks.reduce((sum, d) => sum + (dueByDeckId.get(d.id) ?? 0), 0),
    [dueByDeckId, dueDecks],
  )

  const selectedDueCount = useMemo(
    () =>
      dueDecks.reduce(
        (sum, d) =>
          selectedSet.has(d.id) ? sum + (dueByDeckId.get(d.id) ?? 0) : sum,
        0,
      ),
    [dueByDeckId, dueDecks, selectedSet],
  )

  const toggleDeck = (deckId: string) => {
    triggerHaptic('light')
    setSelectedIds((prev) =>
      prev.includes(deckId)
        ? prev.filter((id) => id !== deckId)
        : [...prev, deckId],
    )
  }

  const toggleSubjectGroup = (group: SubjectGroup) => {
    triggerHaptic('light')
    const allSelected = group.deckIds.every((id) => selectedSet.has(id))
    setSelectedIds((prev) => {
      if (allSelected) {
        const toRemove = new Set(group.deckIds)
        return prev.filter((id) => !toRemove.has(id))
      }
      const next = new Set(prev)
      for (const id of group.deckIds) next.add(id)
      return Array.from(next)
    })
  }

  const handleSelectAll = () => {
    triggerHaptic('light')
    setSelectedIds(dueDecks.map((d) => d.id))
  }

  const handleClear = () => {
    triggerHaptic('light')
    setSelectedIds([])
  }

  const handleStart = () => {
    if (selectedDueCount === 0) return
    const chosenDecks = dueDecks.filter((d) => selectedSet.has(d.id))
    const chosenSubjects = new Set(
      chosenDecks.map((d) => d.subjectTag.trim()).filter(Boolean),
    )
    const sessionTitle =
      chosenSubjects.size === 1
        ? `Daily Review · ${Array.from(chosenSubjects)[0]}`
        : 'Daily Review'
    onStart(
      chosenDecks.map((d) => d.id),
      sessionTitle,
    )
  }

  return (
    <Portal>
      <div
        ref={backdropRef}
        className="modal-backdrop quiz-settings-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="daily-review-picker-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose()
        }}
      >
      <div
        ref={sheetRef}
        className="card-stationery stationery-modal stationery-modal--sheet anim-pop-in"
        style={{ maxWidth: '520px' }}
      >
        <div className="modal-header modal-sheet-grab-zone" {...grabZoneProps}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <PurinSticker
              name="school"
              size={44}
              flipX
              animation="march"
              decorative
            />
            <div style={{ minWidth: 0 }}>
              <h2
                id="daily-review-picker-title"
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 900,
                  fontSize: 'var(--text-xl)',
                  lineHeight: 1.2,
                }}
              >
                Daily Review
              </h2>
              <span
                style={{
                  fontSize: 'var(--text-xs)',
                  color: 'var(--ink-secondary)',
                }}
              >
                {totalDue} due across {dueDecks.length}{' '}
                {dueDecks.length === 1 ? 'deck' : 'decks'}
              </span>
            </div>
          </div>

          <button
            type="button"
            className="btn-icon--ghost"
            onClick={onClose}
            aria-label="Close daily review picker"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="modal-body">
          {subjectGroups.length > 0 && (
            <section className="daily-scope-section" aria-label="Filter by subject">
              <div className="daily-scope-section-label">Subjects</div>
              <div className="filter-pill-row">
                {subjectGroups.map((group) => {
                  const selectedInGroup = group.deckIds.filter((id) =>
                    selectedSet.has(id),
                  ).length
                  const allSelected = selectedInGroup === group.deckIds.length
                  const partial =
                    selectedInGroup > 0 &&
                    selectedInGroup < group.deckIds.length
                  return (
                    <button
                      key={group.subject}
                      type="button"
                      className="filter-pill"
                      aria-pressed={allSelected}
                      data-active={allSelected ? 'true' : 'false'}
                      data-partial={partial ? 'true' : 'false'}
                      onClick={() => toggleSubjectGroup(group)}
                    >
                      <span>{group.subject}</span>
                      <span className="filter-pill-count">
                        ({group.dueCount} due)
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>
          )}

          <section className="daily-scope-section" aria-label="Choose decks to review">
            <div className="daily-scope-decks-header">
              <span className="daily-scope-section-label">Decks</span>
              <div className="daily-scope-bulk-actions">
                <button
                  type="button"
                  className="btn-ghost daily-scope-ghost-btn"
                  disabled={selectedIds.length === dueDecks.length}
                  onClick={handleSelectAll}
                >
                  Select All
                </button>
                <button
                  type="button"
                  className="btn-ghost daily-scope-ghost-btn"
                  disabled={selectedIds.length === 0}
                  onClick={handleClear}
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="daily-scope-deck-list">
              {dueDecks.map((deck) => {
                const isChecked = selectedSet.has(deck.id)
                const dueCount = dueByDeckId.get(deck.id) ?? 0
                return (
                  <button
                    key={deck.id}
                    type="button"
                    role="checkbox"
                    aria-checked={isChecked}
                    className="daily-scope-deck-row"
                    data-checked={isChecked ? 'true' : 'false'}
                    onClick={() => toggleDeck(deck.id)}
                  >
                    <span
                      className="daily-scope-checkbox"
                      data-checked={isChecked ? 'true' : 'false'}
                      aria-hidden="true"
                    >
                      {isChecked && <CheckIcon size={13} />}
                    </span>

                    <span
                      className="deck-folder-dot"
                      style={{ backgroundColor: deck.colorAccent || '#F6C445' }}
                      aria-hidden="true"
                    />

                    <span className="daily-scope-deck-text">
                      <span className="daily-scope-deck-title">
                        {deck.title}
                      </span>
                      {deck.subjectTag.trim() && (
                        <span className="daily-scope-deck-subject">
                          {deck.subjectTag.trim()}
                        </span>
                      )}
                    </span>

                    <span
                      className={isChecked ? 'pill-apricot' : 'pill-caramel'}
                      style={{ flexShrink: 0 }}
                    >
                      {dueCount} due
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-pudding"
            disabled={selectedDueCount === 0}
            onClick={handleStart}
          >
            <StudyIcon size={17} />
            <span>Start Review ({selectedDueCount})</span>
          </button>
        </div>
      </div>
      </div>
    </Portal>
  )
}
