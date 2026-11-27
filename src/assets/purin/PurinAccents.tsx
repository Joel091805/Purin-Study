interface BadgeProps {
  size?: number
}

const STROKE = '#5C3A21'

/**
 * Chubby Pompompurin paw badge for KPI cards (Daily Streak).
 * Matches the unified 2.5px rounded #5C3A21 stroke kit.
 */
export function PurinPawBadge({ size = 34 }: BadgeProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Warm custard circle backing */}
      <circle
        cx="18"
        cy="18"
        r="15.5"
        fill="#FFF3D1"
        stroke={STROKE}
        strokeWidth="2.5"
      />
      {/* Main paw pad */}
      <path
        d="M12.5 22.2 C12.5 19 15 17 18 17 C21 17 23.5 19 23.5 22.2 C23.5 24.4 21.6 25.8 19.6 25.4 C18.5 25.2 17.5 25.2 16.4 25.4 C14.4 25.8 12.5 24.4 12.5 22.2 Z"
        fill="#F4A28C"
        stroke={STROKE}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Three chubby toe beans */}
      <circle
        cx="11.5"
        cy="15.5"
        r="2.4"
        fill="#FDE49B"
        stroke={STROKE}
        strokeWidth="2.2"
      />
      <circle
        cx="18"
        cy="12.2"
        r="2.6"
        fill="#FDE49B"
        stroke={STROKE}
        strokeWidth="2.2"
      />
      <circle
        cx="24.5"
        cy="15.5"
        r="2.4"
        fill="#FDE49B"
        stroke={STROKE}
        strokeWidth="2.2"
      />
    </svg>
  )
}

/**
 * Cozy matcha-and-custard beret ribbon badge for Clean Recall KPI card.
 */
export function PurinCleanRecallBadge({ size = 34 }: BadgeProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Matcha soft seal */}
      <circle
        cx="18"
        cy="18"
        r="15.5"
        fill="#EAF5ED"
        stroke={STROKE}
        strokeWidth="2.5"
      />
      {/* Mini chestnut beret */}
      <ellipse
        cx="18"
        cy="14"
        rx="8.5"
        ry="4.2"
        fill="#7B4B2A"
        stroke={STROKE}
        strokeWidth="2.2"
      />
      <path
        d="M18 9.8 L18 7.5"
        stroke={STROKE}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Clean checkmark */}
      <path
        d="M12.5 23 L16.2 26.5 L24 19.5"
        stroke="#4E9A67"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
