interface SleepingPurinMuffinProps {
  width?: number
}

const STROKE = '#5C3A21'

/**
 * Purin napping peacefully beside Muffin the hamster.
 * Displayed on empty decks and when daily due reviews reach 0.
 */
export function SleepingPurinMuffin({ width = 200 }: SleepingPurinMuffinProps) {
  return (
    <svg
      width={width}
      height={Math.round(width * 0.56)}
      viewBox="0 0 220 124"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Purin and Muffin taking a cozy nap"
    >
      {/* Soft Cushion */}
      <ellipse
        cx="110"
        cy="104"
        rx="88"
        ry="14"
        fill="#FFF3D1"
        stroke={STROKE}
        strokeWidth="2.5"
      />

      {/* Purin Loaf Body */}
      <path
        d="M38 96 C38 64 62 48 96 48 C130 48 152 64 152 96 C152 103 142 106 130 106 H60 C46 106 38 103 38 96 Z"
        fill="#FDE49B"
        stroke={STROKE}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />

      {/* Purin Floppy Ear */}
      <path
        d="M52 64 C40 68 34 80 40 88 C45 94 55 88 58 78"
        fill="#FDE49B"
        stroke={STROKE}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Purin Beret resting tilted */}
      <g transform="rotate(-10 86 48)">
        <ellipse
          cx="86"
          cy="48"
          rx="22"
          ry="8.5"
          fill="#7B4B2A"
          stroke={STROKE}
          strokeWidth="2.5"
        />
        <path d="M86 39.5 L86 35.5" stroke={STROKE} strokeWidth="2.5" strokeLinecap="round" />
      </g>

      {/* Purin Sleeping Face */}
      <path d="M64 76 C67 79 71 79 74 76" stroke={STROKE} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M86 76 C89 79 93 79 96 76" stroke={STROKE} strokeWidth="2.5" strokeLinecap="round" />
      <ellipse cx="60" cy="82" rx="5" ry="3" fill="#F4A28C" opacity="0.85" />
      <ellipse cx="100" cy="82" rx="5" ry="3" fill="#F4A28C" opacity="0.85" />
      <path d="M77 83 C79 85 81 85 83 83" stroke={STROKE} strokeWidth="2.3" strokeLinecap="round" />

      {/* Muffin the Hamster curled beside Purin */}
      <g transform="translate(148, 72)">
        <circle cx="22" cy="18" r="15" fill="#FFFDF7" stroke={STROKE} strokeWidth="2.5" />
        {/* Hamster Ears */}
        <circle cx="11" cy="7" r="4.5" fill="#F4A28C" stroke={STROKE} strokeWidth="2.3" />
        <circle cx="33" cy="7" r="4.5" fill="#F4A28C" stroke={STROKE} strokeWidth="2.3" />
        {/* Warm Patch */}
        <path
          d="M11 11 C15 7 21 8 22 14 C17 15 12 14 11 11 Z"
          fill="#E6CFA8"
        />
        {/* Closed Eyes */}
        <path d="M15 19 C17 21 19 21 20 19" stroke={STROKE} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M24 19 C26 21 28 21 29 19" stroke={STROKE} strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="22" cy="22" r="1.4" fill="#F4A28C" />
      </g>

      {/* Floating zZz */}
      <g stroke={STROKE} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M126 34 H134 L126 42 H134" />
        <path d="M142 22 H152 L142 32 H152" />
        <path d="M162 12 H170 L162 20 H170" opacity="0.7" />
      </g>
    </svg>
  )
}
