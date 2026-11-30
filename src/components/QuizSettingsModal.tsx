import { useEffect } from 'react'
import type {
  CardScope,
  QuestionStylePreference,
  QuizSettings,
} from '../platform'
import { CloseIcon, SettingsIcon } from '../assets/purin'
import { Portal } from './Portal'

interface QuizSettingsModalProps {
  settings: QuizSettings
  totalCardCount: number
  dueCardCount: number
  onChange: (next: QuizSettings) => void
  onClose: () => void
}

const QUESTION_STYLE_OPTIONS: ReadonlyArray<{
  id: QuestionStylePreference
  label: string
  description: string
}> = [
  {
    id: 'mixed',
    label: 'Mixed',
    description:
      'Uses each card’s format, or blends Q&A, MCQ, Fill the blanks, and True/False',
  },
  {
    id: 'mcq_only',
    label: 'Multiple choice only',
    description: '4 options auto-filled from distractors and your decks',
  },
  {
    id: 'typing_preferred',
    label: 'Typing preferred',
    description: 'Typed Q&A recall and Fill the blanks',
  },
  {
    id: 'flashcards_only',
    label: 'Flashcards only',
    description: 'Classic 3D flip cards with Still Learning / Got It!',
  },
] as const

export function QuizSettingsModal({
  settings,
  totalCardCount,
  dueCardCount,
  onChange,
  onClose,
}: QuizSettingsModalProps) {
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

  const scopeOptions: ReadonlyArray<{
    id: CardScope
    label: string
    description: string
  }> = [
    {
      id: 'all',
      label: `All cards (${totalCardCount})`,
      description: 'Study every card in deck order',
    },
    {
      id: 'shuffle_all',
      label: `Shuffle all cards (${totalCardCount})`,
      description: 'Randomized order for exam cramming',
    },
    {
      id: 'due',
      label: `Due cards (${dueCardCount})`,
      description: 'Spaced repetition — only cards due for review now',
    },
  ]

  return (
    <Portal>
      <div
        className="modal-backdrop quiz-settings-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="quiz-settings-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose()
        }}
      >
      <div
        className="card-stationery stationery-modal stationery-modal--sheet anim-pop-in"
        style={{ maxWidth: '480px' }}
      >
        {/* Fixed Header */}
        <div className="modal-header">
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 'var(--space-2)',
            }}
          >
            <SettingsIcon size={20} />
            <h2
              id="quiz-settings-title"
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-lg)',
              }}
            >
              Quiz Settings
            </h2>
          </div>

          <button
            type="button"
            className="btn-icon--ghost"
            onClick={onClose}
            aria-label="Close quiz settings"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="modal-body">
          {/* Group 1: Preferred Question Style */}
          <fieldset className="quiz-settings-fieldset">
            <legend className="quiz-settings-legend">
              Preferred question style
            </legend>
            <div className="quiz-settings-radio-list" role="radiogroup">
              {QUESTION_STYLE_OPTIONS.map((option) => {
                const selected = settings.questionStyle === option.id
                return (
                  <label
                    key={option.id}
                    className="quiz-settings-option"
                    data-selected={selected ? 'true' : 'false'}
                  >
                    <input
                      type="radio"
                      name="purin-question-style"
                      value={option.id}
                      checked={selected}
                      onChange={() =>
                        onChange({
                          ...settings,
                          questionStyle: option.id,
                        })
                      }
                      className="quiz-settings-radio-input"
                    />
                    <span
                      className="quiz-settings-radio-dot"
                      data-selected={selected ? 'true' : 'false'}
                      aria-hidden="true"
                    />
                    <span className="quiz-settings-option-text">
                      <span className="quiz-settings-option-title">
                        {option.label}
                      </span>
                      <span className="quiz-settings-option-desc">
                        {option.description}
                      </span>
                    </span>
                  </label>
                )
              })}
            </div>
          </fieldset>

          {/* Group 2: Card Scope (Spaced Repetition) */}
          <fieldset className="quiz-settings-fieldset">
            <legend className="quiz-settings-legend">
              Card scope (Spaced repetition)
            </legend>
            <div className="quiz-settings-radio-list" role="radiogroup">
              {scopeOptions.map((option) => {
                const selected = settings.cardScope === option.id
                return (
                  <label
                    key={option.id}
                    className="quiz-settings-option"
                    data-selected={selected ? 'true' : 'false'}
                  >
                    <input
                      type="radio"
                      name="purin-card-scope"
                      value={option.id}
                      checked={selected}
                      onChange={() =>
                        onChange({
                          ...settings,
                          cardScope: option.id,
                        })
                      }
                      className="quiz-settings-radio-input"
                    />
                    <span
                      className="quiz-settings-radio-dot"
                      data-selected={selected ? 'true' : 'false'}
                      aria-hidden="true"
                    />
                    <span className="quiz-settings-option-text">
                      <span className="quiz-settings-option-title">
                        {option.label}
                      </span>
                      <span className="quiz-settings-option-desc">
                        {option.description}
                      </span>
                    </span>
                  </label>
                )
              })}
            </div>
          </fieldset>
        </div>

        {/* Fixed Done Footer */}
        <div className="modal-footer">
          <button
            type="button"
            className="btn-pudding"
            style={{ width: '100%' }}
            onClick={onClose}
          >
            Done
          </button>
        </div>
      </div>
      </div>
    </Portal>
  )
}
