export type PurinExpression =
  | 'focused'
  | 'streak'
  | 'pudding-break'
  | 'celebrate'

interface PeekingPurinHeadProps {
  expression: PurinExpression
}

const STROKE = '#5C3A21'
const CUSTARD = '#FDE49B'
const BERET = '#7B4B2A'
const BLUSH = '#F4A28C'
const MATCHA = '#63B57E'
const CREAM = '#FFFDF7'

/**
 * Peeking Purin Head & Beret layer (z-index: 5, sits flush behind the card's top rim).
 * Pair with <PeekingPurinPaws /> at z-index: 12 so the paws overlap the 2px top border.
 */
export function PeekingPurinHead({ expression }: PeekingPurinHeadProps) {
  const isStreak = expression === 'streak'
  const isBreak = expression === 'pudding-break'
  const isCelebrate = expression === 'celebrate'
  const beretTransform = isStreak
    ? 'translate(0, -5) rotate(-5 80 26)'
    : isCelebrate
      ? 'translate(0, -3) rotate(4 80 26)'
      : undefined

  return (
    <svg
      key={expression}
      className="anim-mascot-bob"
      width="160"
      height="66"
      viewBox="0 0 160 66"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`Purin looking ${expression.replace('-', ' ')}`}
    >
      {/* Sparkle lines on 5+ streak */}
      {isStreak && (
        <g stroke={STROKE} strokeWidth="2.5" strokeLinecap="round">
          <path d="M26 20 L31 15 M23 28 L29 27" />
          <path d="M134 20 L129 15 M137 28 L131 27" />
          <path d="M80 4 L80 9" stroke="#F6C445" strokeWidth="3" />
        </g>
      )}

      {/* Confetti dots on celebrate */}
      {isCelebrate && (
        <g>
          <circle cx="24" cy="18" r="3.5" fill={MATCHA} stroke={STROKE} strokeWidth="2" />
          <circle cx="136" cy="16" r="3.5" fill="#F6C445" stroke={STROKE} strokeWidth="2" />
          <path
            d="M34 9 L38 14 M126 10 L122 15"
            stroke={BLUSH}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Floppy Left & Right Ears */}
      <path
        d="M46 34 C33 34 28 48 33 56 C38 62 47 56 50 48"
        fill={CUSTARD}
        stroke={STROKE}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M114 34 C127 34 132 48 127 56 C122 62 113 56 110 48"
        fill={CUSTARD}
        stroke={STROKE}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Chubby Head Dome */}
      <path
        d="M45 62 C45 34 58 22 80 22 C102 22 115 34 115 62 Z"
        fill={CUSTARD}
        stroke={STROKE}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Signature Chestnut Beret */}
      <g transform={beretTransform}>
        <ellipse
          cx="80"
          cy="22"
          rx="23"
          ry="9.5"
          fill={BERET}
          stroke={STROKE}
          strokeWidth="2.5"
        />
        <path
          d="M80 12.5 L80 8.5"
          stroke={STROKE}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        {/* Subtle highlight on beret */}
        <path
          d="M68 19 C72 16.5 77 16 82 16.5"
          stroke="#A86E44"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>

      {/* Rosy Apricot Cheeks */}
      <ellipse cx="59" cy="46" rx="5.5" ry="3.2" fill={BLUSH} opacity="0.85" />
      <ellipse cx="101" cy="46" rx="5.5" ry="3.2" fill={BLUSH} opacity="0.85" />

      {/* Eyes by Expression */}
      {isCelebrate ? (
        <g stroke={STROKE} strokeWidth="2.5" strokeLinecap="round" fill="none">
          <path d="M62 41 C64 37.5 68 37.5 70 41" />
          <path d="M90 41 C92 37.5 96 37.5 98 41" />
        </g>
      ) : isBreak ? (
        <g stroke={STROKE} strokeWidth="2.5" strokeLinecap="round" fill="none">
          <path d="M62 40 C64.5 42.5 67.5 42.5 70 40" />
          <path d="M90 40 C92.5 42.5 95.5 42.5 98 40" />
        </g>
      ) : (
        <g fill={STROKE}>
          <circle cx="66" cy="40" r="2.8" />
          <circle cx="94" cy="40" r="2.8" />
          {isStreak && (
            <>
              <circle cx="65" cy="39" r="0.9" fill={CREAM} />
              <circle cx="93" cy="39" r="0.9" fill={CREAM} />
            </>
          )}
        </g>
      )}

      {/* Classic Pompompurin Nose + ":3" Mouth */}
      <ellipse cx="80" cy="42.5" rx="2.4" ry="1.8" fill={STROKE} />
      <path
        d="M74 47 C76 49.5 79 48.5 80 46.5 C81 48.5 84 49.5 86 47"
        stroke={STROKE}
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />

      {/* Expression Props */}
      {expression === 'focused' && (
        /* Mini study pencil tucked by right cheek */
        <g transform="translate(116, 36) rotate(22)">
          <rect
            x="0"
            y="0"
            width="6"
            height="18"
            rx="2"
            fill="#F6C445"
            stroke={STROKE}
            strokeWidth="2.2"
          />
          <path d="M0 18 L3 24 L6 18 Z" fill={CREAM} stroke={STROKE} strokeWidth="2" />
          <rect x="0" y="-4" width="6" height="4.5" rx="1.5" fill={BLUSH} stroke={STROKE} strokeWidth="2" />
        </g>
      )}

      {isBreak && (
        /* Cozy warm teacup next to Purin */
        <g transform="translate(118, 42)">
          <path
            d="M2 5 H18 V13 C18 17 14.5 19 10 19 C5.5 19 2 17 2 13 Z"
            fill={CREAM}
            stroke={STROKE}
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path
            d="M18 8 C22 8 22 14 18 14"
            stroke={STROKE}
            strokeWidth="2.3"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M7 1 C7 -2 9 -2 9 -4 M13 1 C13 -2 15 -2 15 -4"
            stroke={STROKE}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      )}

      {isCelebrate && (
        /* Mini caramel pudding cup */
        <g transform="translate(118, 39)">
          <path
            d="M4 10 L7 20 H19 L22 10 Z"
            fill={CUSTARD}
            stroke={STROKE}
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path
            d="M5 10 C7 6 19 6 21 10 C19 12 16 11 13 12 C10 11 7 12 5 10 Z"
            fill={BERET}
            stroke={STROKE}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  )
}

/**
 * Peeking Purin's two front paws overlapping the card's 2px top border (z-index: 12).
 */
export function PeekingPurinPaws() {
  return (
    <svg
      width="160"
      height="24"
      viewBox="0 0 160 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Left Paw overlapping top border */}
      <ellipse
        cx="54"
        cy="12"
        rx="12"
        ry="8.5"
        fill={CUSTARD}
        stroke={STROKE}
        strokeWidth="2.5"
      />
      <path
        d="M50 13 V17 M54 13.5 V17.5 M58 13 V17"
        stroke={STROKE}
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Right Paw overlapping top border */}
      <ellipse
        cx="106"
        cy="12"
        rx="12"
        ry="8.5"
        fill={CUSTARD}
        stroke={STROKE}
        strokeWidth="2.5"
      />
      <path
        d="M102 13 V17 M106 13.5 V17.5 M110 13 V17"
        stroke={STROKE}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}
