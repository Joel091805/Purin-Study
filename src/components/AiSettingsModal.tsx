import { useEffect, useState } from 'react'
import {
  clearApiKey,
  formatGeminiError,
  FREE_TIER_MODELS,
  getDailyRpdUsage,
  getStoredApiKey,
  saveApiKey,
  validateGeminiApiKey,
  type DailyRpdUsage,
} from '../ai'
import {
  CheckIcon,
  CloseIcon,
  SparklesIcon,
  TrashIcon,
} from '../assets/purin'

interface AiSettingsModalProps {
  onClose: () => void
  onKeyStatusChange?: (hasKey: boolean) => void
}

export function AiSettingsModal({
  onClose,
  onKeyStatusChange,
}: AiSettingsModalProps) {
  const [apiKeyInput, setApiKeyInput] = useState<string>(() => getStoredApiKey())
  const [showKey, setShowKey] = useState(false)
  const [validating, setValidating] = useState(false)
  const [statusBanner, setStatusBanner] = useState<{
    tone: 'matcha' | 'apricot' | 'sky'
    message: string
  } | null>(null)
  const [rpdUsage, setRpdUsage] = useState<DailyRpdUsage>(() =>
    getDailyRpdUsage(),
  )

  const savedKeyPresent = getStoredApiKey().length > 0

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

  const handleValidateAndSave = async () => {
    const trimmed = apiKeyInput.trim()
    if (!trimmed) {
      setStatusBanner({
        tone: 'apricot',
        message: 'Paste your Google AI Studio API key first.',
      })
      return
    }

    setValidating(true)
    setStatusBanner(null)
    try {
      const result = await validateGeminiApiKey(trimmed)
      setRpdUsage(getDailyRpdUsage())
      if (result.ok) {
        saveApiKey(trimmed)
        onKeyStatusChange?.(true)
        setStatusBanner({
          tone: 'matcha',
          message:
            'Key verified with Google AI Studio (0 RPD used) and saved!',
        })
      } else if (result.offline) {
        saveApiKey(trimmed)
        onKeyStatusChange?.(true)
        setStatusBanner({
          tone: 'sky',
          message: result.message,
        })
      } else {
        setStatusBanner({
          tone: 'apricot',
          message: formatGeminiError(result.message),
        })
      }
    } catch (err) {
      setStatusBanner({
        tone: 'apricot',
        message: formatGeminiError(err),
      })
    } finally {
      setValidating(false)
    }
  }

  const handleClear = () => {
    clearApiKey()
    setApiKeyInput('')
    onKeyStatusChange?.(false)
    setStatusBanner({
      tone: 'sky',
      message: 'API key removed from this device.',
    })
  }

  return (
    <div
      className="modal-backdrop quiz-settings-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-settings-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="card-stationery quiz-settings-sheet anim-pop-in"
        style={{ maxWidth: '520px' }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-2)',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <span className="pill-sky" style={{ padding: '5px 8px' }}>
              <SparklesIcon size={15} />
            </span>
            <div>
              <h2
                id="ai-settings-title"
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 900,
                  fontSize: 'var(--text-xl)',
                  lineHeight: 1.2,
                }}
              >
                AI Engine (BYOK Free Tier)
              </h2>
              <p
                style={{
                  margin: '2px 0 0',
                  fontSize: 'var(--text-xs)',
                  color: 'var(--ink-secondary)',
                }}
              >
                $0-cost Google AI Studio models only — key stays on this device
              </p>
            </div>
          </div>

          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="Close AI settings"
          >
            <CloseIcon />
          </button>
        </div>

        {/* BYOK API Key Input */}
        <div
          className="surface-panel"
          style={{
            padding: 'var(--space-4)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-3)',
          }}
        >
          <div className="field-label" style={{ marginBottom: 0 }}>
            <label htmlFor="purin-gemini-key-input">
              Google AI Studio API Key
            </label>
            <span className={savedKeyPresent ? 'pill-matcha' : 'pill-caramel'}>
              {savedKeyPresent ? 'Key Saved' : 'Not Configured'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
            <input
              id="purin-gemini-key-input"
              type={showKey ? 'text' : 'password'}
              className="input-stationery"
              style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="AIzaSy..."
              autoComplete="off"
              spellCheck={false}
            />
            <button
              type="button"
              className="btn-stationery"
              style={{ minHeight: '44px', padding: '0 var(--space-3)', flexShrink: 0 }}
              onClick={() => setShowKey((prev) => !prev)}
            >
              {showKey ? 'Hide' : 'Show'}
            </button>
          </div>

          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noreferrer"
            className="ai-studio-link"
          >
            Get a free API key from Google AI Studio ↗
          </a>

          <p
            style={{
              margin: 0,
              fontSize: 'var(--text-xs)',
              color: 'var(--ink-secondary)',
              lineHeight: 'var(--leading-relaxed)',
            }}
          >
            Stored strictly in <code>localStorage</code>. Purin Study never sends
            your key to any third-party server and never enables paid tools.
          </p>

          {statusBanner && (
            <div
              className={
                statusBanner.tone === 'matcha'
                  ? 'pill-matcha'
                  : statusBanner.tone === 'apricot'
                    ? 'pill-apricot'
                    : 'pill-sky'
              }
              style={{
                whiteSpace: 'normal',
                borderRadius: 'var(--radius-md)',
                padding: 'var(--space-2) var(--space-3)',
                fontFamily: 'var(--font-body)',
                fontWeight: 600,
              }}
              role="status"
            >
              {statusBanner.message}
            </div>
          )}

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 'var(--space-2)',
            }}
          >
            <button
              type="button"
              className="btn-stationery"
              style={{ minHeight: '40px', padding: '0 var(--space-3)' }}
              disabled={!savedKeyPresent && !apiKeyInput}
              onClick={handleClear}
            >
              <TrashIcon size={15} />
              <span>Clear</span>
            </button>

            <button
              type="button"
              className="btn-pudding"
              style={{ minHeight: '40px', padding: '0 var(--space-4)' }}
              disabled={validating || !apiKeyInput.trim()}
              onClick={() => void handleValidateAndSave()}
            >
              <CheckIcon size={16} />
              <span>{validating ? 'Validating...' : 'Validate & Save'}</span>
            </button>
          </div>
        </div>

        {/* Today's Free-Tier RPD Meter */}
        <div
          className="surface-panel"
          style={{
            padding: 'var(--space-4)',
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
              gap: 'var(--space-2)',
            }}
          >
            <span
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-sm)',
              }}
            >
              Today&apos;s Free-Tier Requests (RPD)
            </span>
            <span
              className="pill-caramel"
              style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem' }}
            >
              {rpdUsage.date}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            {FREE_TIER_MODELS.map((model) => {
              const used = rpdUsage.counts[model.id] ?? 0
              const pct = Math.min(
                100,
                Math.round((used / model.dailyFreeLimit) * 100),
              )
              return (
                <div key={model.id} className="rpd-meter-row">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'baseline',
                      justifyContent: 'space-between',
                      gap: 'var(--space-2)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontWeight: 600,
                          fontSize: 'var(--text-xs)',
                          color: 'var(--ink-primary)',
                        }}
                      >
                        {model.id}
                      </div>
                      <div
                        style={{
                          fontSize: '0.72rem',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        {model.role}
                      </div>
                    </div>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 600,
                        fontSize: 'var(--text-xs)',
                        color:
                          pct >= 85
                            ? 'var(--state-apricot)'
                            : 'var(--ink-secondary)',
                        flexShrink: 0,
                      }}
                    >
                      {used} / {model.dailyFreeLimit}
                    </span>
                  </div>
                  <div
                    className="rpd-track"
                    role="progressbar"
                    aria-valuenow={used}
                    aria-valuemin={0}
                    aria-valuemax={model.dailyFreeLimit}
                    aria-label={`${model.id} daily requests`}
                  >
                    <div
                      className="rpd-fill"
                      data-warn={pct >= 85 ? 'true' : 'false'}
                      style={{ width: `${used > 0 ? Math.max(4, pct) : 0}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
