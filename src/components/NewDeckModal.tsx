import { useCallback, useEffect, useRef, useState } from 'react'
import { createDeck } from '../db/dexie'
import { triggerHaptic, useSheetDragDismiss } from '../platform'
import { CheckIcon, CloseIcon, DecksIcon, PlusIcon } from '../assets/purin'
import { Portal } from './Portal'

interface NewDeckModalProps {
  onClose: () => void
  onCreated: (deckId: string) => void
}

const DECK_ACCENT_SWATCHES: ReadonlyArray<{
  hex: string
  label: string
}> = [
  { hex: '#F6C445', label: 'Purin Gold' },
  { hex: '#E88D67', label: 'Apricot Blush' },
  { hex: '#6B9E78', label: 'Matcha Leaf' },
  { hex: '#D98A3C', label: 'Caramel Amber' },
  { hex: '#C97B84', label: 'Berry Jam' },
  { hex: '#8B634B', label: 'Chestnut Beret' },
]

export function NewDeckModal({ onClose, onCreated }: NewDeckModalProps) {
  const [title, setTitle] = useState('')
  const [subjectTag, setSubjectTag] = useState('')
  const [colorAccent, setColorAccent] = useState<string>(
    DECK_ACCENT_SWATCHES[0].hex,
  )
  const [creating, setCreating] = useState(false)
  const titleInputRef = useRef<HTMLInputElement | null>(null)

  const handleRequestClose = useCallback(() => {
    if (!creating) onClose()
  }, [creating, onClose])

  const { sheetRef, backdropRef, grabZoneProps } = useSheetDragDismiss({
    isOpen: true,
    onClose: handleRequestClose,
  })

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      titleInputRef.current?.focus()
    })
    return () => cancelAnimationFrame(raf)
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !creating) {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [creating, onClose])

  const handleSubmit = async () => {
    const trimmedTitle = title.trim()
    if (!trimmedTitle || creating) return
    setCreating(true)
    try {
      const created = await createDeck({
        title: trimmedTitle,
        subjectTag: subjectTag.trim() || 'Study',
        colorAccent,
      })
      triggerHaptic('medium')
      onCreated(created.id)
    } finally {
      setCreating(false)
    }
  }

  return (
    <Portal>
      <div
        ref={backdropRef}
        className="modal-backdrop quiz-settings-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-deck-modal-title"
        onClick={(event) => {
          if (event.target === event.currentTarget && !creating) {
            onClose()
          }
        }}
      >
      <div
        ref={sheetRef}
        className="card-stationery stationery-modal stationery-modal--sheet anim-pop-in"
        style={{ maxWidth: '460px' }}
      >
        <div className="modal-header modal-sheet-grab-zone" {...grabZoneProps}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
            <span className="pill-caramel" style={{ padding: '6px 9px' }}>
              <DecksIcon size={17} />
            </span>
            <h2
              id="new-deck-modal-title"
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-xl)',
                lineHeight: 1.2,
              }}
            >
              New Deck
            </h2>
          </div>

          <button
            type="button"
            className="btn-icon--ghost"
            disabled={creating}
            onClick={onClose}
            aria-label="Close new deck modal"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="modal-body">
          <form
            id="new-deck-form"
            onSubmit={(event) => {
              event.preventDefault()
              void handleSubmit()
            }}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-4)',
            }}
          >
            <div>
              <label className="field-label" htmlFor="new-deck-title-input">
                <span>Deck Title</span>
              </label>
              <input
                ref={titleInputRef}
                id="new-deck-title-input"
                type="text"
                className="input-stationery"
                placeholder="e.g., Operating Systems — Threads"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={creating}
                maxLength={100}
              />
            </div>

            <div>
              <label className="field-label" htmlFor="new-deck-subject-input">
                <span>Subject Tag</span>
                <span
                  style={{
                    fontFamily: 'var(--font-body)',
                    fontWeight: 500,
                    fontSize: 'var(--text-xs)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  Optional
                </span>
              </label>
              <input
                id="new-deck-subject-input"
                type="text"
                className="input-stationery"
                placeholder="e.g., CS, History, Biology"
                value={subjectTag}
                onChange={(e) => setSubjectTag(e.target.value)}
                disabled={creating}
                maxLength={40}
              />
            </div>

            <div>
              <div className="field-label">
                <span>Folder Tab Accent</span>
                <span className="pill-caramel">
                  <span
                    className="deck-folder-dot"
                    style={{ backgroundColor: colorAccent }}
                    aria-hidden="true"
                  />
                  <span>{subjectTag.trim() || 'Study'}</span>
                </span>
              </div>

              <div
                className="accent-swatch-row"
                role="radiogroup"
                aria-label="Folder tab accent color"
              >
                {DECK_ACCENT_SWATCHES.map((swatch) => {
                  const selected = colorAccent === swatch.hex
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={swatch.label}
                      title={swatch.label}
                      className="accent-swatch-btn"
                      data-selected={selected ? 'true' : 'false'}
                      style={{ backgroundColor: swatch.hex }}
                      disabled={creating}
                      onClick={() => {
                        triggerHaptic('light')
                        setColorAccent(swatch.hex)
                      }}
                    >
                      {selected && <CheckIcon size={15} />}
                    </button>
                  )
                })}
              </div>
            </div>
          </form>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn-ghost"
            style={{ minHeight: '44px' }}
            disabled={creating}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="new-deck-form"
            className="btn-pudding"
            style={{ minHeight: '44px' }}
            disabled={!title.trim() || creating}
          >
            <PlusIcon size={17} />
            <span>{creating ? 'Creating...' : 'Create Deck'}</span>
          </button>
        </div>
      </div>
      </div>
    </Portal>
  )
}
