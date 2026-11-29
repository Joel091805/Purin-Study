import { useCallback, useEffect, useRef, useState } from 'react'
import { playIntroChime, triggerHaptic } from '../platform'

const PURIN_INTRO_SESSION_KEY = 'purin_intro_shown_v1'

function shouldShowPurinIntro(): boolean {
  if (typeof window === 'undefined') return false
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return false
    }
  } catch {
    // Ignore matchMedia errors
  }
  try {
    return window.sessionStorage.getItem(PURIN_INTRO_SESSION_KEY) !== '1'
  } catch {
    return false
  }
}

function markPurinIntroShown(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(PURIN_INTRO_SESSION_KEY, '1')
  } catch {
    // Ignore sessionStorage restrictions in private browsing
  }
}

interface PurinIntroSplashProps {
  forceShow?: boolean
  onFinish?: () => void
}

const STROKE = '#5C3A21'
const PURIN_GOLD = '#F6C445'
const CUSTARD = '#FDE49B'
const BERET_DARK = '#5C3A21'
const BERET_MID = '#7B4B2A'
const BLUSH = '#F4A28C'
const CREAM = '#FFFDF7'

/**
 * Tactile ~2.2s cold-launch Pompompurin intro overlay.
 * Choreography:
 *   0ms-650ms:    Warm custard canvas + floating pudding cup + golden face spring bounce
 *   650ms-1200ms: Dark-brown beret drops onto head + ear wiggle + sparkles + gentle haptic/chime
 *   1100ms-1650ms: "Purin Study" display wordmark reveals beneath him
 *   1750ms-2200ms: Smooth curtain fade/lift revealing the main desk
 * Instantly skippable via tap/click or Escape/Space/Enter.
 */
export function PurinIntroSplash({
  forceShow = false,
  onFinish,
}: PurinIntroSplashProps) {
  const [visible, setVisible] = useState<boolean>(
    () => forceShow || shouldShowPurinIntro(),
  )
  const [phase, setPhase] = useState<'playing' | 'curtain' | 'skipping'>(
    'playing',
  )
  const finishedRef = useRef(false)
  const timersRef = useRef<number[]>([])

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id))
    timersRef.current = []
  }, [])

  const completeIntro = useCallback(() => {
    if (finishedRef.current) return
    finishedRef.current = true
    clearAllTimers()
    markPurinIntroShown()
    setVisible(false)
    onFinish?.()
  }, [clearAllTimers, onFinish])

  const handleSkip = useCallback(() => {
    if (!visible || finishedRef.current || phase === 'skipping') return
    clearAllTimers()
    markPurinIntroShown()
    setPhase('skipping')
    const exitId = window.setTimeout(() => {
      completeIntro()
    }, 180)
    timersRef.current.push(exitId)
  }, [clearAllTimers, completeIntro, phase, visible])

  useEffect(() => {
    if (!visible) return

    // Stage 2 cue: beret lands at ~680ms -> light haptic + optional subtle chime
    const beretCueId = window.setTimeout(() => {
      triggerHaptic('light')
      playIntroChime()
    }, 680)

    // Stage 4: smooth curtain lift/fade (1750ms-2200ms)
    const curtainId = window.setTimeout(() => {
      setPhase((prev) => (prev === 'playing' ? 'curtain' : prev))
    }, 1750)

    const finishId = window.setTimeout(() => {
      completeIntro()
    }, 2200)

    timersRef.current.push(beretCueId, curtainId, finishId)

    return () => {
      clearAllTimers()
    }
  }, [clearAllTimers, completeIntro, visible])

  useEffect(() => {
    if (!visible) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' ||
        event.key === ' ' ||
        event.key === 'Enter'
      ) {
        event.preventDefault()
        handleSkip()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleSkip, visible])

  if (!visible) return null

  return (
    <div
      className="purin-intro-splash"
      data-phase={phase}
      role="dialog"
      aria-label="Purin Study welcome animation"
      aria-modal="true"
      onClick={handleSkip}
    >
      <div className="purin-intro-glow" aria-hidden="true" />

      <div className="purin-intro-stage">
        {/* Soft floating caramel pudding cup accent */}
        <svg
          className="purin-intro-pudding"
          width="54"
          height="54"
          viewBox="0 0 54 54"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Little plate */}
          <ellipse
            cx="27"
            cy="43"
            rx="20"
            ry="5"
            fill={CREAM}
            stroke={STROKE}
            strokeWidth="2.5"
          />
          {/* Custard pudding body */}
          <path
            d="M14 24 L17.5 41.5 C18 43 36 43 36.5 41.5 L40 24 Z"
            fill={CUSTARD}
            stroke={STROKE}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {/* Glossy caramel drizzle top */}
          <path
            d="M13.5 24 C15.5 14 38.5 14 40.5 24 C37 26.5 33.5 24.5 30 27 C26.5 24.5 23 27 19.5 25 C17 26 15 25.5 13.5 24 Z"
            fill={BERET_MID}
            stroke={STROKE}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {/* Highlight shine */}
          <path
            d="M20 20 C22.5 18 26 17.5 29.5 18"
            stroke="#C98A54"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>

        {/* Main Pompompurin Hero SVG */}
        <div className="purin-intro-mascot-wrap">
          <svg
            className="purin-intro-svg"
            width="180"
            height="156"
            viewBox="0 0 180 156"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            role="img"
            aria-label="Pompompurin bouncing in with his beret"
          >
            {/* Golden 4-point sparkles popping when beret lands (650ms-1200ms) */}
            <g className="purin-intro-sparkles">
              <path
                className="purin-intro-sparkle purin-intro-sparkle--1"
                d="M28 34 L31 41 L38 44 L31 47 L28 54 L25 47 L18 44 L25 41 Z"
                fill={PURIN_GOLD}
                stroke={STROKE}
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path
                className="purin-intro-sparkle purin-intro-sparkle--2"
                d="M150 28 L153.2 35.8 L161 39 L153.2 42.2 L150 50 L146.8 42.2 L139 39 L146.8 35.8 Z"
                fill={PURIN_GOLD}
                stroke={STROKE}
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <circle
                className="purin-intro-sparkle purin-intro-sparkle--3"
                cx="144"
                cy="66"
                r="4"
                fill={BLUSH}
                stroke={STROKE}
                strokeWidth="2"
              />
              <circle
                className="purin-intro-sparkle purin-intro-sparkle--4"
                cx="36"
                cy="70"
                r="3.5"
                fill="#6B9E78"
                stroke={STROKE}
                strokeWidth="2"
              />
            </g>

            {/* Face + Ears Group (0ms-650ms spring squash-and-stretch) */}
            <g className="purin-intro-face-group">
              {/* Soft ground shadow under Purin */}
              <ellipse
                cx="90"
                cy="142"
                rx="46"
                ry="7"
                fill="rgba(92, 58, 33, 0.14)"
              />

              {/* Left Floppy Ear */}
              <g className="purin-intro-ear-left">
                <path
                  d="M46 72 C24 72 18 96 27 110 C35 122 50 112 52 96"
                  fill={PURIN_GOLD}
                  stroke={STROKE}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>

              {/* Right Floppy Ear */}
              <g className="purin-intro-ear-right">
                <path
                  d="M134 72 C156 72 162 96 153 110 C145 122 130 112 128 96"
                  fill={PURIN_GOLD}
                  stroke={STROKE}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>

              {/* Chubby Golden Head & Body Silhouette */}
              <path
                d="M44 106 C44 66 60 52 90 52 C120 52 136 66 136 106 C136 128 118 139 90 139 C62 139 44 128 44 106 Z"
                fill={CUSTARD}
                stroke={STROKE}
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Warm forehead highlight */}
              <path
                d="M62 66 C70 60 80 58 92 58"
                stroke={CREAM}
                strokeWidth="3.2"
                strokeLinecap="round"
                opacity="0.7"
              />

              {/* Rosy Cheeks */}
              <ellipse
                cx="64"
                cy="99"
                rx="8"
                ry="4.8"
                fill={BLUSH}
                opacity="0.88"
              />
              <ellipse
                cx="116"
                cy="99"
                rx="8"
                ry="4.8"
                fill={BLUSH}
                opacity="0.88"
              />

              {/* Expressive Eyes */}
              <circle cx="72" cy="89" r="3.8" fill={STROKE} />
              <circle cx="108" cy="89" r="3.8" fill={STROKE} />
              <circle cx="70.8" cy="87.6" r="1.2" fill={CREAM} />
              <circle cx="106.8" cy="87.6" r="1.2" fill={CREAM} />

              {/* Classic Pompompurin Nose & ":3" Smile */}
              <ellipse cx="90" cy="92.5" rx="3" ry="2.2" fill={STROKE} />
              <path
                d="M82 99 C85 103 88.5 101.5 90 98.5 C91.5 101.5 95 103 98 99"
                stroke={STROKE}
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />

              {/* Cute tucked front paws */}
              <ellipse
                cx="70"
                cy="132"
                rx="11"
                ry="7"
                fill={CUSTARD}
                stroke={STROKE}
                strokeWidth="2.6"
              />
              <ellipse
                cx="110"
                cy="132"
                rx="11"
                ry="7"
                fill={CUSTARD}
                stroke={STROKE}
                strokeWidth="2.6"
              />
            </g>

            {/* Dark-Brown Beret dropping onto head (650ms-1200ms) */}
            <g className="purin-intro-beret-group">
              <ellipse
                cx="90"
                cy="51"
                rx="30"
                ry="12.5"
                fill={BERET_DARK}
                stroke={STROKE}
                strokeWidth="2.8"
              />
              <path
                d="M90 38.5 L90 31.5"
                stroke={STROKE}
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <path
                d="M74 47 C80 43.5 87 43 95 43.8"
                stroke="#9C6B47"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </g>
          </svg>
        </div>

        {/* Display Wordmark Reveal (1100ms-1650ms) */}
        <div className="purin-intro-wordmark">
          <span className="purin-intro-title">Purin Study</span>
          <span className="purin-intro-sub">Your cozy active-recall desk</span>
        </div>
      </div>

      <span className="purin-intro-skip-hint">Tap anywhere to skip</span>
    </div>
  )
}
