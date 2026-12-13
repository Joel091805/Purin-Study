import { useId } from 'react'

interface StationeryBackdropProps {
  subtle?: boolean
}

/**
 * Sunlit Hobonichi + Pompompurin Stationery Endpapers Desk Backdrop (z-index: 0, pointer-events: none).
 * Renders a calm, static 2-layer surface:
 *   1. Atmospheric lighting (.stationery-lighting): golden-hour 118deg sunbeams in Day Custard,
 *      warm toasted-honey brass desk-lamp pool in Midnight Study Desk.
 *   2. Minimalist 180x180 half-drop line-art endpaper pattern (.stationery-endpaper) with
 *      beret, caramel pudding cup, paw print, and 4-point star motifs masked softly around center cards.
 * Pass `subtle` on the active recall study stage to dial opacity to 0.55 for distraction-free focus.
 */
export function StationeryBackdrop({
  subtle = false,
}: StationeryBackdropProps) {
  const rawId = useId()
  const patternId = `purin-endpaper-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`

  return (
    <div
      className={
        subtle
          ? 'stationery-backdrop stationery-backdrop--subtle'
          : 'stationery-backdrop'
      }
      aria-hidden="true"
    >
      {/* Layer 1: Atmospheric Desk Lighting (Day Sunbeams / Night Brass Lamp Pool) */}
      <div className="stationery-lighting" />

      {/* Layer 2: Seamless 180x180 Half-Drop Pompompurin Stationery Endpaper */}
      <div className="stationery-endpaper">
        <svg
          className="stationery-endpaper-svg"
          width="100%"
          height="100%"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <pattern
              id={patternId}
              width="180"
              height="180"
              patternUnits="userSpaceOnUse"
            >
              <g
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {/* 1. Top-Left: Pompompurin Beret */}
                <g transform="translate(42 42) rotate(-10)">
                  <path d="M-14 2 C-14 -4.5 -7.8 -8 0 -8 C7.8 -8 14 -4.5 14 2 C14 5.5 8 7.2 0 7.2 C-8 7.2 -14 5.5 -14 2 Z" />
                  <path d="M0 -8 L0 -12.5" />
                  <path d="M-7 -2.5 C-3.5 -4.2 1.5 -4.4 5.5 -3.2" />
                </g>

                {/* 2. Top-Right (Half-Drop Offset): Crisp 4-Point Star */}
                <g transform="translate(132 54) rotate(8)">
                  <path d="M0 -10.5 L2.6 -2.6 L10.5 0 L2.6 2.6 L0 10.5 L-2.6 2.6 L-10.5 0 L-2.6 -2.6 Z" />
                </g>

                {/* 3. Bottom-Left (Half-Drop Offset): Small Paw Print */}
                <g transform="translate(54 134) rotate(7)">
                  <path d="M-6.5 4.5 C-6.5 0.8 -3.6 -1.8 0 -1.8 C3.6 -1.8 6.5 0.8 6.5 4.5 C6.5 7 4.4 8.6 2 8.1 C0.7 7.8 -0.7 7.8 -2 8.1 C-4.4 8.6 -6.5 7 -6.5 4.5 Z" />
                  <circle cx="-8.5" cy="-3.5" r="2.5" />
                  <circle cx="0" cy="-7.2" r="2.7" />
                  <circle cx="8.5" cy="-3.5" r="2.5" />
                </g>

                {/* 4. Bottom-Right: Tiny Caramel Pudding Cup */}
                <g transform="translate(138 138) rotate(-8)">
                  <ellipse cx="0" cy="9.5" rx="13" ry="3.2" />
                  <path d="M-9.2 -3 L-6.8 8.2 H6.8 L9.2 -3" />
                  <path d="M-9.6 -3 C-7.8 -10.2 7.8 -10.2 9.6 -3 C7 -1 4.6 -2.6 2.2 -1 C0 -2.6 -2.2 -1 -4.6 -2.4 C-6.8 -1.2 -8.2 -1.6 -9.6 -3 Z" />
                </g>
              </g>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${patternId})`} />
        </svg>
      </div>
    </div>
  )
}
