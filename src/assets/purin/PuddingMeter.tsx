import { PurinSticker } from './PurinSticker'

interface PuddingMeterProps {
  /** Incrementing key triggers a fresh pudding wobble on correct recall */
  wobbleKey?: number
  size?: number
}

interface PuddingMeterTrackProps {
  /** Progress percentage from 0 to 100. Renders genuinely empty at 0%. */
  progressPct: number
  wobbleKey?: number
  size?: number
  compact?: boolean
  slim?: boolean
  /** Shows Pompompurin marching forward along the progress fill leading edge. */
  showRunner?: boolean
  ariaLabel?: string
  className?: string
}

const STROKE = '#5C3A21'

/**
 * Caramel pudding cup icon anchored to the right end of the session progress bar.
 * Wobbles via .anim-wobble whenever wobbleKey increments.
 */
export function PuddingMeter({ wobbleKey = 0, size = 32 }: PuddingMeterProps) {
  return (
    <svg
      key={wobbleKey}
      className={wobbleKey > 0 ? 'anim-wobble' : undefined}
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Plate */}
      <ellipse
        cx="18"
        cy="30"
        rx="13"
        ry="3.5"
        fill="#FFFDF7"
        stroke={STROKE}
        strokeWidth="2.5"
      />
      {/* Custard Body */}
      <path
        d="M8 28 L10.5 14 C11 11 25 11 25.5 14 L28 28 Z"
        fill="#FDE49B"
        stroke={STROKE}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* Caramel Crown */}
      <path
        d="M10 15 C10.5 10.5 25.5 10.5 26 15 C24 17.5 21.5 15 19.5 17.5 C17.5 19.5 15 16 13 17.5 C11.5 18.5 10.5 16.5 10 15 Z"
        fill="#7B4B2A"
        stroke={STROKE}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* Glossy Highlight */}
      <path
        d="M14 13 C15.5 12 17.5 12 19 12.5"
        stroke="#F6C445"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Cute tiny smile on pudding */}
      <circle cx="15" cy="22.5" r="1.2" fill={STROKE} />
      <circle cx="21" cy="22.5" r="1.2" fill={STROKE} />
      <path
        d="M16.5 24.5 C17.3 25.5 18.7 25.5 19.5 24.5"
        stroke={STROKE}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}

/**
 * Complete progress track + wobbling caramel pudding cup.
 * Renders the fill genuinely empty (width: 0; opacity: 0) when progressPct <= 0.
 */
export function PuddingMeterTrack({
  progressPct,
  wobbleKey = 0,
  size = 28,
  compact = false,
  slim = false,
  showRunner = false,
  ariaLabel,
  className,
}: PuddingMeterTrackProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(progressPct)))
  const isEmpty = clamped <= 0
  const trackClasses = [
    'pudding-track',
    compact ? 'pudding-track--compact' : '',
    slim ? 'pudding-track--slim' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const barClasses = [
    'pudding-meter-bar',
    showRunner ? 'pudding-meter-bar--with-runner' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div
      className={barClasses}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      aria-label={ariaLabel ?? `Progress ${clamped}%`}
    >
      <div className="pudding-track-stage">
        {showRunner && (
          <div
            className="pudding-runner-anchor"
            style={{
              left: `clamp(8px, calc(${clamped}% - 12px), calc(100% - 28px))`,
            }}
            aria-hidden="true"
          >
            <PurinSticker
              name="school"
              size={34}
              flipX
              animation="march"
              decorative
            />
          </div>
        )}
        <div className={trackClasses}>
          <div
            className="pudding-fill pudding-meter-fill"
            data-empty={isEmpty ? 'true' : 'false'}
            style={{ width: isEmpty ? '0%' : `${Math.max(4, clamped)}%` }}
          />
        </div>
      </div>
      <PuddingMeter wobbleKey={wobbleKey} size={size} />
    </div>
  )
}
