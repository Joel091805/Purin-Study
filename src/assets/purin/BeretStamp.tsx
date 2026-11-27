interface BeretStampProps {
  size?: number
  animate?: boolean
}

const STROKE = '#5C3A21'

/**
 * Circular stationery ink stamp featuring Purin's beret.
 * Applied to concepts once FSRS stability >= 21 days.
 */
export function BeretStamp({ size = 56, animate = true }: BeretStampProps) {
  return (
    <svg
      className={animate ? 'anim-stamp' : undefined}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Mastered concept beret stamp"
    >
      {/* Outer dashed stationery stamp ring */}
      <circle
        cx="32"
        cy="32"
        r="28"
        fill="#EAF5ED"
        stroke="#4E9A67"
        strokeWidth="2.5"
        strokeDasharray="4 3"
      />
      <circle
        cx="32"
        cy="32"
        r="23"
        fill="none"
        stroke="#4E9A67"
        strokeWidth="1.8"
      />

      {/* Beret Emblem */}
      <ellipse
        cx="32"
        cy="29"
        rx="13"
        ry="6.5"
        fill="#7B4B2A"
        stroke={STROKE}
        strokeWidth="2.4"
      />
      <path
        d="M32 22.5 L32 19"
        stroke={STROKE}
        strokeWidth="2.4"
        strokeLinecap="round"
      />

      {/* Matcha Sparkle Accent */}
      <path
        d="M17 42 H47"
        stroke="#4E9A67"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <text
        x="32"
        y="50"
        textAnchor="middle"
        fill="#4E9A67"
        fontFamily="Nunito, sans-serif"
        fontWeight="900"
        fontSize="7.5"
        letterSpacing="0.8"
      >
        MASTERED
      </text>
    </svg>
  )
}
