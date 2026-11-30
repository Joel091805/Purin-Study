import { useEffect, useRef, useState } from 'react'
import { playStreakChime, triggerHaptic } from '../../platform'

export type PurinExpression =
  | 'idle'
  | 'focused'
  | 'happy'
  | 'streak'
  | 'pudding-break'
  | 'celebrate'
  | 'sleepy'

interface PeekingPurinHeadProps {
  expression: PurinExpression
  interactive?: boolean
  reactionKey?: number
  onBoop?: () => void
}

const STROKE = '#5C3A21'
const CUSTARD = '#FDE49B'
const PURIN_GOLD = '#F6C445'
const BERET = '#7B4B2A'
const BLUSH = '#F4A28C'
const MATCHA = '#63B57E'
const CREAM = '#FFFDF7'
const SWEAT_TINT = '#FDECC8'

/**
 * Peeking Purin Head & Beret layer (z-index: 5, sits flush behind the card's top rim).
 * Supports 7 rich expressions ('idle', 'focused', 'happy', 'streak', 'pudding-break',
 * 'celebrate', 'sleepy') and optional tactile boop interaction (`interactive`).
 * Pair with <PeekingPurinPaws /> at z-index: 12 so the paws overlap the 2px top border.
 */
export function PeekingPurinHead({
  expression,
  interactive = false,
  reactionKey = 0,
  onBoop,
}: PeekingPurinHeadProps) {
  const [boopTick, setBoopTick] = useState(0)
  const [boopActive, setBoopActive] = useState(false)
  const boopTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (boopTimerRef.current !== null) {
        window.clearTimeout(boopTimerRef.current)
      }
    }
  }, [])

  const handleBoop = () => {
    if (!interactive) return
    triggerHaptic('light')
    playStreakChime(1)
    setBoopTick((n) => n + 1)
    setBoopActive(true)
    if (boopTimerRef.current !== null) {
      window.clearTimeout(boopTimerRef.current)
    }
    boopTimerRef.current = window.setTimeout(() => {
      setBoopActive(false)
      boopTimerRef.current = null
    }, 850)
    onBoop?.()
  }

  const activeExpression: PurinExpression =
    boopActive && expression !== 'celebrate' ? 'happy' : expression

  const isAttentive =
    activeExpression === 'idle' || activeExpression === 'focused'
  const isJoyful =
    activeExpression === 'happy' || activeExpression === 'streak'
  const isBreak = activeExpression === 'pudding-break'
  const isCelebrate = activeExpression === 'celebrate'
  const isSleepy = activeExpression === 'sleepy'

  const beretTransform = isJoyful
    ? 'translate(0, -5) rotate(-6 80 26)'
    : isCelebrate
      ? 'translate(0, -4) rotate(5 80 26)'
      : isBreak
        ? 'translate(2, 1) rotate(6 80 26)'
        : isSleepy
          ? 'translate(0, 1.5) rotate(-3 80 26)'
          : undefined

  // Ear poses tailored by expression
  const leftEarTransform = isJoyful
    ? 'rotate(14 48 38)'
    : isCelebrate
      ? 'rotate(18 48 38)'
      : isSleepy
        ? 'rotate(-8 48 38)'
        : undefined

  const rightEarTransform = isJoyful
    ? 'rotate(-14 112 38)'
    : isCelebrate
      ? 'rotate(-18 112 38)'
      : isBreak
        ? 'rotate(16 112 38)'
        : isSleepy
          ? 'rotate(8 112 38)'
          : undefined

  const svgClass = boopActive
    ? 'anim-purin-boop'
    : isJoyful
      ? 'anim-purin-cheer'
      : isCelebrate
        ? 'anim-purin-celebrate'
        : isBreak
          ? 'anim-purin-comfort'
          : 'anim-mascot-bob'

  const svgMarkup = (
    <svg
      key={`${activeExpression}-${boopTick}-${reactionKey}`}
      className={`peeking-purin-head ${svgClass}`}
      width="160"
      height="66"
      viewBox="0 0 160 66"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={interactive ? undefined : 'img'}
      aria-hidden={interactive ? true : undefined}
      aria-label={
        interactive
          ? undefined
          : `Purin looking ${activeExpression.replace('-', ' ')}`
      }
    >
      {/* Joyful sparkles for 'happy' & 'streak' (and interactive boops) */}
      {isJoyful && (
        <g>
          <path
            d="M24 14 L26 19 L31 21 L26 23 L24 28 L22 23 L17 21 L22 19 Z"
            fill={PURIN_GOLD}
            stroke={STROKE}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M136 14 L138 19 L143 21 L138 23 L136 28 L134 23 L129 21 L134 19 Z"
            fill={PURIN_GOLD}
            stroke={STROKE}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M80 3 L80 8"
            stroke={PURIN_GOLD}
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Confetti dots & cheer bursts on 'celebrate' */}
      {isCelebrate && (
        <g>
          <circle
            cx="24"
            cy="15"
            r="3.5"
            fill={MATCHA}
            stroke={STROKE}
            strokeWidth="2"
          />
          <circle
            cx="136"
            cy="14"
            r="3.5"
            fill={PURIN_GOLD}
            stroke={STROKE}
            strokeWidth="2"
          />
          <path
            d="M35 8 L39 13 M125 8 L121 13"
            stroke={BLUSH}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Cozy floating 'z' marks on 'sleepy' */}
      {isSleepy && (
        <g
          stroke={STROKE}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.72"
        >
          <path d="M122 22 H129 L122 28 H129" />
          <path d="M133 13 H138 L133 17.5 H138" />
        </g>
      )}

      {/* Floppy Left & Right Ears */}
      <g className="purin-ear-left" transform={leftEarTransform}>
        <path
          d="M46 34 C33 34 28 48 33 56 C38 62 47 56 50 48"
          fill={CUSTARD}
          stroke={STROKE}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <g className="purin-ear-right" transform={rightEarTransform}>
        <path
          d="M114 34 C127 34 132 48 127 56 C122 62 113 56 110 48"
          fill={CUSTARD}
          stroke={STROKE}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Cheering mini raised paws on 'celebrate' */}
      {isCelebrate && (
        <g>
          <ellipse
            cx="33"
            cy="37"
            rx="8.5"
            ry="6.5"
            transform="rotate(-24 33 37)"
            fill={CUSTARD}
            stroke={STROKE}
            strokeWidth="2.4"
          />
          <ellipse
            cx="127"
            cy="37"
            rx="8.5"
            ry="6.5"
            transform="rotate(24 127 37)"
            fill={CUSTARD}
            stroke={STROKE}
            strokeWidth="2.4"
          />
        </g>
      )}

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
        <path
          d="M68 19 C72 16.5 77 16 82 16.5"
          stroke="#A86E44"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>

      {/* Rosy Apricot Cheeks (brighter blush on happy/streak/celebrate) */}
      <ellipse
        cx="59"
        cy="46.5"
        rx={isJoyful || isCelebrate ? '6.6' : '5.5'}
        ry={isJoyful || isCelebrate ? '3.8' : '3.2'}
        fill={BLUSH}
        opacity={isJoyful || isCelebrate ? '0.95' : '0.82'}
      />
      <ellipse
        cx="101"
        cy="46.5"
        rx={isJoyful || isCelebrate ? '6.6' : '5.5'}
        ry={isJoyful || isCelebrate ? '3.8' : '3.2'}
        fill={BLUSH}
        opacity={isJoyful || isCelebrate ? '0.95' : '0.82'}
      />

      {/* Eyes by Expression */}
      {isCelebrate ? (
        /* Starry golden celebration eyes */
        <g>
          <path
            d="M66 35 L67.6 38.4 L71 40 L67.6 41.6 L66 45 L64.4 41.6 L61 40 L64.4 38.4 Z"
            fill={PURIN_GOLD}
            stroke={STROKE}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M94 35 L95.6 38.4 L99 40 L95.6 41.6 L94 45 L92.4 41.6 L89 40 L92.4 38.4 Z"
            fill={PURIN_GOLD}
            stroke={STROKE}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
        </g>
      ) : isJoyful ? (
        /* Joyful curved ^ ^ eyes */
        <g stroke={STROKE} strokeWidth="2.6" strokeLinecap="round" fill="none">
          <path d="M61.5 41.5 C63.8 37.2 68.2 37.2 70.5 41.5" />
          <path d="M89.5 41.5 C91.8 37.2 96.2 37.2 98.5 41.5" />
        </g>
      ) : isBreak ? (
        /* Gentle worried/comforting brows + soft eyes + sweatdrop */
        <g>
          <path
            d="M61 35.5 L68.5 34"
            stroke={STROKE}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <path
            d="M99 35.5 L91.5 34"
            stroke={STROKE}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="66" cy="40.5" r="2.6" fill={STROKE} />
          <circle cx="94" cy="40.5" r="2.6" fill={STROKE} />
          <circle cx="65.2" cy="39.5" r="0.85" fill={CREAM} />
          <circle cx="93.2" cy="39.5" r="0.85" fill={CREAM} />
          {/* Warm custard sweatdrop */}
          <path
            d="M107 29.5 C107 29.5 110.5 33.8 110.5 36 C110.5 37.9 108.9 39.2 107 39.2 C105.1 39.2 103.5 37.9 103.5 36 C103.5 33.8 107 29.5 107 29.5 Z"
            fill={SWEAT_TINT}
            stroke={STROKE}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </g>
      ) : isSleepy ? (
        /* Half-lidded cozy eyes */
        <g>
          <path
            d="M61.5 39.5 H70.5"
            stroke={STROKE}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M63 39.5 C63.5 42.2 68.5 42.2 69 39.5"
            fill={STROKE}
          />
          <path
            d="M89.5 39.5 H98.5"
            stroke={STROKE}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M91 39.5 C91.5 42.2 96.5 42.2 97 39.5"
            fill={STROKE}
          />
        </g>
      ) : (
        /* Calm attentive eyes ('idle' / 'focused') */
        <g fill={STROKE}>
          <circle cx="66" cy="40" r="2.8" />
          <circle cx="94" cy="40" r="2.8" />
          <circle cx="65.1" cy="39" r="0.85" fill={CREAM} />
          <circle cx="93.1" cy="39" r="0.85" fill={CREAM} />
        </g>
      )}

      {/* Classic Pompompurin Nose + ":3" Mouth */}
      <ellipse cx="80" cy="42.5" rx="2.4" ry="1.8" fill={STROKE} />
      {isBreak ? (
        <path
          d="M75.5 48 C77.5 46.8 82.5 46.8 84.5 48"
          stroke={STROKE}
          strokeWidth="2.2"
          strokeLinecap="round"
          fill="none"
        />
      ) : (
        <path
          d="M74 47 C76 49.5 79 48.5 80 46.5 C81 48.5 84 49.5 86 47"
          stroke={STROKE}
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      )}

      {/* Expression Props */}
      {isAttentive && (
        /* Mini study pencil tucked by right cheek */
        <g transform="translate(116, 36) rotate(22)">
          <rect
            x="0"
            y="0"
            width="6"
            height="18"
            rx="2"
            fill={PURIN_GOLD}
            stroke={STROKE}
            strokeWidth="2.2"
          />
          <path
            d="M0 18 L3 24 L6 18 Z"
            fill={CREAM}
            stroke={STROKE}
            strokeWidth="2"
          />
          <rect
            x="0"
            y="-4"
            width="6"
            height="4.5"
            rx="1.5"
            fill={BLUSH}
            stroke={STROKE}
            strokeWidth="2"
          />
        </g>
      )}

      {isBreak && (
        /* Cozy warm teacup next to Purin */
        <g transform="translate(119, 42)">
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
        <g transform="translate(122, 41)">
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

  if (!interactive) {
    return svgMarkup
  }

  return (
    <button
      type="button"
      className="peeking-purin-interactive-btn"
      onClick={handleBoop}
      aria-label="Pat Pompompurin"
      title="Pat Purin"
    >
      {svgMarkup}
    </button>
  )
}

/**
 * Peeking Purin's two front paws overlapping the card's 2px top border (z-index: 12).
 */
export function PeekingPurinPaws() {
  return (
    <svg
      className="peeking-purin-paws"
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
