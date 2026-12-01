import { useEffect } from 'react'
import {
  STUDY_FORMATS,
  triggerHaptic,
  useSheetDragDismiss,
  type CardScope,
  type QuizSettings,
  type StudyFormat,
  type ThemeMode,
} from '../platform'
import {
  CloseIcon,
  DecksIcon,
  FillBlanksIcon,
  ImageIcon,
  MatchPairsIcon,
  McqModeIcon,
  MoonIcon,
  OrderItemsIcon,
  QaModeIcon,
  SettingsIcon,
  SparklesIcon,
  SunIcon,
  TrueFalseIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from '../assets/purin'
import { Portal } from './Portal'

export function StudyFormatIcon({
  format,
  size = 16,
}: {
  format: StudyFormat
  size?: number
}) {
  switch (format) {
    case 'smart_mix':
      return <SparklesIcon size={size} />
    case 'typing':
      return <QaModeIcon size={size} />
    case 'mcq':
      return <McqModeIcon size={size} />
    case 'flashcards':
      return <DecksIcon size={size} />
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

export interface StudyOptionsModalProps {
  settings: QuizSettings
  /** Effective format currently active for this deck/session (handles 0-image/0-order fallback display) */
  activeStudyFormat?: StudyFormat
  totalCardCount: number
  dueCardCount: number
  orderCardCount: number
  imageCardCount: number
  lockScope?: boolean
  inActiveSession?: boolean
  muted?: boolean
  onToggleMute?: () => void
  theme?: ThemeMode
  onToggleTheme?: () => void
  onChange: (next: QuizSettings) => void
  onClose: () => void
}

export function StudyOptionsModal({
  settings,
  activeStudyFormat,
  totalCardCount,
  dueCardCount,
  orderCardCount,
  imageCardCount,
  lockScope = false,
  inActiveSession = false,
  muted = false,
  onToggleMute,
  theme = 'light',
  onToggleTheme,
  onChange,
  onClose,
}: StudyOptionsModalProps) {
  const { sheetRef, backdropRef, grabZoneProps } = useSheetDragDismiss({
    isOpen: true,
    onClose,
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

  const displayedFormat = activeStudyFormat ?? settings.studyFormat

  const scopeOptions: ReadonlyArray<{
    id: CardScope
    label: string
    description: string
  }> = [
    {
      id: 'due',
      label: `Due & Learning (${dueCardCount})`,
      description:
        dueCardCount === 0 && totalCardCount > 0
          ? 'All caught up — will practice all cards automatically'
          : 'Spaced repetition — prioritizes cards due for review now',
    },
    {
      id: 'all',
      label: `All Cards (${totalCardCount})`,
      description: 'Study every card in learning-priority order',
    },
    {
      id: 'shuffle_all',
      label: `Shuffle All (${totalCardCount})`,
      description: 'Randomized order for exam cramming',
    },
  ]

  const showMobileQuickControls = Boolean(
    inActiveSession && onToggleMute && onToggleTheme,
  )

  return (
    <Portal>
      <div
        ref={backdropRef}
        className="modal-backdrop quiz-settings-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="study-options-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose()
        }}
      >
        <div
          ref={sheetRef}
          className="card-stationery stationery-modal stationery-modal--sheet anim-pop-in"
          style={{ maxWidth: '500px' }}
        >
          {/* Fixed Header + Mobile Swipe-to-Dismiss Grab Zone */}
          <div className="modal-header modal-sheet-grab-zone" {...grabZoneProps}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 'var(--space-2)',
              }}
            >
              <SettingsIcon size={20} />
              <h2
                id="study-options-title"
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 900,
                  fontSize: 'var(--text-lg)',
                }}
              >
                Study Options
              </h2>
            </div>

            <button
              type="button"
              className="btn-icon--ghost"
              onClick={onClose}
              aria-label="Close study options"
            >
              <CloseIcon size={16} />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="modal-body">
            {/* Section 1: Question Format */}
            <fieldset className="quiz-settings-fieldset">
              <legend className="quiz-settings-legend">Question Format</legend>
              <div className="quiz-settings-radio-list" role="radiogroup">
                {STUDY_FORMATS.map((format) => {
                  const isOrderDisabled =
                    format.id === 'order_items' && orderCardCount === 0
                  const isImageDisabled =
                    format.id === 'image_question' && imageCardCount === 0
                  const disabled = isOrderDisabled || isImageDisabled
                  const selected = !disabled && displayedFormat === format.id
                  const description = isOrderDisabled
                    ? 'No sequence cards'
                    : format.description

                  return (
                    <label
                      key={format.id}
                      className="quiz-settings-option study-options-format-row"
                      data-selected={selected ? 'true' : 'false'}
                      data-disabled={disabled ? 'true' : 'false'}
                    >
                      <input
                        type="radio"
                        name="purin-study-format"
                        value={format.id}
                        checked={selected}
                        disabled={disabled}
                        onChange={() => {
                          if (disabled) return
                          triggerHaptic('light')
                          onChange({
                            ...settings,
                            studyFormat: format.id,
                          })
                        }}
                        className="quiz-settings-radio-input"
                      />
                      <span
                        className="quiz-settings-radio-dot"
                        data-selected={selected ? 'true' : 'false'}
                        aria-hidden="true"
                      />
                      <span
                        className="study-options-format-icon"
                        data-selected={selected ? 'true' : 'false'}
                        aria-hidden="true"
                      >
                        <StudyFormatIcon format={format.id} size={17} />
                      </span>
                      <span className="quiz-settings-option-text">
                        <span className="study-options-title-row">
                          <span className="quiz-settings-option-title">
                            {format.label}
                          </span>
                          {format.id === 'order_items' && orderCardCount > 0 && (
                            <span className="pill-caramel study-options-count-badge">
                              {orderCardCount} seq
                            </span>
                          )}
                          {format.id === 'image_question' && (
                            <span className="pill-caramel study-options-count-badge">
                              {imageCardCount} img
                            </span>
                          )}
                        </span>
                        <span className="quiz-settings-option-desc">
                          {description}
                        </span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            {/* Section 2: Cards to Study (hidden when scope is locked) */}
            {!lockScope && (
              <fieldset className="quiz-settings-fieldset">
                <legend className="quiz-settings-legend">Cards to Study</legend>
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
                          onChange={() => {
                            triggerHaptic('light')
                            onChange({
                              ...settings,
                              cardScope: option.id,
                            })
                          }}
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
            )}

            {/* Mobile Session Quick Controls (< 768px inside active study session) */}
            {showMobileQuickControls && (
              <div className="study-options-mobile-controls">
                <div className="quiz-settings-legend">Session Controls</div>
                <div
                  className="settings-quick-prefs"
                  role="group"
                  aria-label="Session audio and theme controls"
                >
                  <button
                    type="button"
                    className="settings-pref-tile"
                    aria-pressed={!muted}
                    onClick={() => onToggleMute?.()}
                    aria-label={
                      muted ? 'Turn on study chimes' : 'Mute study chimes'
                    }
                  >
                    <span className="settings-pref-leading">
                      <span className="settings-pref-icon">
                        {muted ? (
                          <VolumeOffIcon size={18} />
                        ) : (
                          <VolumeOnIcon size={18} />
                        )}
                      </span>
                      <span className="settings-pref-text">
                        <span className="settings-pref-label">Sound</span>
                        <span className="settings-pref-value">
                          {muted ? 'Muted' : 'Chimes On'}
                        </span>
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    className="settings-pref-tile"
                    onClick={() => {
                      triggerHaptic('light')
                      onToggleTheme?.()
                    }}
                    aria-label={`Switch to ${theme === 'light' ? 'Night Desk' : 'Day Custard'} theme`}
                  >
                    <span className="settings-pref-leading">
                      <span className="settings-pref-icon">
                        {theme === 'light' ? (
                          <SunIcon size={18} />
                        ) : (
                          <MoonIcon size={18} />
                        )}
                      </span>
                      <span className="settings-pref-text">
                        <span className="settings-pref-label">Theme</span>
                        <span className="settings-pref-value">
                          {theme === 'light' ? 'Day Custard' : 'Night Desk'}
                        </span>
                      </span>
                    </span>
                  </button>
                </div>
              </div>
            )}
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
