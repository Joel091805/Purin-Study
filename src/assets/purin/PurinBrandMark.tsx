interface PurinBrandMarkProps {
  size?: number
}

const INK = '#5C3A21'
const PURIN_GOLD = '#F6C445'
const CUSTARD_RING = '#FFF3D1'
const BLUSH = '#F4A28C'

/**
 * Crisp 32x32 circular Pompompurin brand emblem for the app header.
 * Features a #F6C445 golden face, floppy ears, #5C3A21 beret + 2px ink border,
 * and rosy #F4A28C cheeks.
 */
export function PurinBrandMark({ size = 32 }: PurinBrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      style={{ display: 'block', flexShrink: 0 }}
    >
      {/* Circular emblem backing with 2px ink border */}
      <circle
        cx="18"
        cy="18"
        r="16.5"
        fill={CUSTARD_RING}
        stroke={INK}
        strokeWidth="2"
      />

      {/* Floppy Left & Right Ears */}
      <path
        d="M10 17.5 C6.2 17.5 4.8 22.5 7 25 C8.8 26.8 11.2 24.8 11.8 22"
        fill={PURIN_GOLD}
        stroke={INK}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M26 17.5 C29.8 17.5 31.2 22.5 29 25 C27.2 26.8 24.8 24.8 24.2 22"
        fill={PURIN_GOLD}
        stroke={INK}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Golden Pompompurin Face */}
      <ellipse
        cx="18"
        cy="21"
        rx="9.5"
        ry="8.5"
        fill={PURIN_GOLD}
        stroke={INK}
        strokeWidth="2"
      />

      {/* Dark-Brown Beret (#5C3A21) + Stem */}
      <ellipse
        cx="18"
        cy="12.2"
        rx="7.5"
        ry="3.4"
        fill={INK}
        stroke={INK}
        strokeWidth="2"
      />
      <path
        d="M18 8.8 L18 6.6"
        stroke={INK}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M14.2 11.2 C15.8 10.2 17.5 10 19.4 10.3"
        stroke="#9A6B49"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {/* Rosy Cheeks (#F4A28C) */}
      <ellipse cx="12.4" cy="22.8" rx="2.1" ry="1.3" fill={BLUSH} />
      <ellipse cx="23.6" cy="22.8" rx="2.1" ry="1.3" fill={BLUSH} />

      {/* Crisp Eyes */}
      <circle cx="14.5" cy="20.4" r="1.25" fill={INK} />
      <circle cx="21.5" cy="20.4" r="1.25" fill={INK} />

      {/* Classic Tiny Nose & ":3" Smile */}
      <ellipse cx="18" cy="21.4" rx="1.05" ry="0.75" fill={INK} />
      <path
        d="M15.8 23.4 C16.6 24.4 17.6 24 18 23.2 C18.4 24 19.4 24.4 20.2 23.4"
        stroke={INK}
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  )
}
