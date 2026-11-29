import { useCallback, useEffect, useRef, useState } from 'react'
import { PurinSticker } from '../assets/purin'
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
const CUSTARD = '#FDE49B'
const BERET_MID = '#7B4B2A'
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

        {/* Main Pompompurin Study Illustration */}
        <div className="purin-intro-mascot-wrap purin-intro-sticker-enter">
          <PurinSticker
            name="study-icon"
            size="clamp(148px, 24vw, 188px)"
            animation="float"
            alt="Pompompurin ready to study with books and snacks"
          />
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
