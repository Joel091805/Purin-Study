import { useCallback, useEffect, useRef, useState } from 'react'
import { PurinBrandMark } from '../assets/purin'
import { playIntroChime, triggerHaptic } from '../platform'

const PURIN_INTRO_SESSION_KEY = 'purin_intro_shown_v1'

const FULL_CHOREOGRAPHY_LIFT_MS = 4400
const FULL_CHOREOGRAPHY_FINISH_MS = 5000
const REDUCED_MOTION_LIFT_MS = 820
const REDUCED_MOTION_FINISH_MS = 1200
const EARLY_EXIT_DURATION_MS = 450
const STAMP_LAND_CUE_MS = 780

function isReducedMotionPreferred(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return Boolean(
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    )
  } catch {
    return false
  }
}

function shouldShowPurinIntro(): boolean {
  if (typeof window === 'undefined') return false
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

/**
 * 100% wordless 5.0-second tactile stationery cold-launch intro centered on
 * a hero-scale (136px) circular PurinBrandMark.
 *
 * Choreography:
 *   Act I   (0.0s – 1.1s): Desk dot-grid illumination + pudding stamp drop & dual gold ripples
 *   Act II  (1.1s – 3.7s): Cozy crest sway, breathing halo, happy bounce & 3 sequential ✦ sparkles, golden shimmer
 *   Act III (3.7s – 5.0s): Outward caramel-custard ribbon rule (0 -> 120px) + notebook page lift
 *
 * Silent tap/click or Escape/Enter/Space anywhere triggers an immediate 450ms exit.
 * Under prefers-reduced-motion: reduce, plays a calm 1.2s crest dissolve.
 */
export function PurinIntroSplash({
  forceShow = false,
  onFinish,
}: PurinIntroSplashProps) {
  const [visible, setVisible] = useState<boolean>(
    () => forceShow || shouldShowPurinIntro(),
  )
  const [reducedMotion] = useState<boolean>(() => isReducedMotionPreferred())
  const [phase, setPhase] = useState<'playing' | 'lift' | 'skipping'>('playing')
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

  const handleSilentExit = useCallback(() => {
    if (!visible || finishedRef.current || phase === 'skipping') return
    clearAllTimers()
    markPurinIntroShown()
    setPhase('skipping')
    const exitId = window.setTimeout(() => {
      completeIntro()
    }, EARLY_EXIT_DURATION_MS)
    timersRef.current.push(exitId)
  }, [clearAllTimers, completeIntro, phase, visible])

  useEffect(() => {
    if (!visible) return

    if (reducedMotion) {
      const dissolveId = window.setTimeout(() => {
        setPhase((prev) => (prev === 'playing' ? 'lift' : prev))
      }, REDUCED_MOTION_LIFT_MS)

      const finishId = window.setTimeout(() => {
        completeIntro()
      }, REDUCED_MOTION_FINISH_MS)

      timersRef.current.push(dissolveId, finishId)
      return () => {
        clearAllTimers()
      }
    }

    // Act I landing cue when the 136px crest stamps onto the desk
    const stampCueId = window.setTimeout(() => {
      triggerHaptic('light')
      playIntroChime()
    }, STAMP_LAND_CUE_MS)

    // Act III (4.4s - 5.0s): Smooth notebook-page sheet lift
    const liftId = window.setTimeout(() => {
      setPhase((prev) => (prev === 'playing' ? 'lift' : prev))
    }, FULL_CHOREOGRAPHY_LIFT_MS)

    const finishId = window.setTimeout(() => {
      completeIntro()
    }, FULL_CHOREOGRAPHY_FINISH_MS)

    timersRef.current.push(stampCueId, liftId, finishId)

    return () => {
      clearAllTimers()
    }
  }, [clearAllTimers, completeIntro, reducedMotion, visible])

  useEffect(() => {
    if (!visible) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' ||
        event.key === ' ' ||
        event.key === 'Enter'
      ) {
        event.preventDefault()
        handleSilentExit()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleSilentExit, visible])

  if (!visible) return null

  return (
    <div
      className="purin-intro-splash"
      data-phase={phase}
      data-reduced={reducedMotion ? 'true' : 'false'}
      role="presentation"
      onClick={handleSilentExit}
    >
      {/* Act I (0.0s - 0.45s): Expanding 24px stationery dot-grid */}
      <div className="purin-intro-dotgrid" aria-hidden="true" />

      {/* Subtle index-card corner registration ticks */}
      <div className="purin-intro-corners" aria-hidden="true">
        <span className="purin-intro-corner purin-intro-corner--tl" />
        <span className="purin-intro-corner purin-intro-corner--tr" />
        <span className="purin-intro-corner purin-intro-corner--bl" />
        <span className="purin-intro-corner purin-intro-corner--br" />
      </div>

      {/* Faint drifting cream / custard dust motes */}
      <div className="purin-intro-motes" aria-hidden="true">
        <span className="purin-intro-mote purin-intro-mote--1" />
        <span className="purin-intro-mote purin-intro-mote--2" />
        <span className="purin-intro-mote purin-intro-mote--3" />
        <span className="purin-intro-mote purin-intro-mote--4" />
        <span className="purin-intro-mote purin-intro-mote--5" />
      </div>

      {/* Warm breathing golden spotlight halo */}
      <div className="purin-intro-halo" aria-hidden="true" />

      <div className="purin-intro-stage" aria-hidden="true">
        <div className="purin-intro-crest-anchor">
          {/* Act I: Two concentric Custard Gold (#F6C445) wax-seal ripple rings */}
          <span className="purin-intro-ripple purin-intro-ripple--1" />
          <span className="purin-intro-ripple purin-intro-ripple--2" />

          {/* Act I drop + Act II sway / bounce / shimmer */}
          <div className="purin-intro-crest-drop">
            <div className="purin-intro-crest-motion">
              <div className="purin-intro-crest-shell">
                <PurinBrandMark size={136} disableHoverWiggle />
                <span className="purin-intro-crest-shimmer" />
              </div>
            </div>
          </div>

          {/* Act II (2.2s - 3.1s): Three sequential 4-point sparkles around upper-right rim */}
          <svg
            className="purin-intro-sparkle-star purin-intro-sparkle-star--1"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M12 2L14.3 9.7L22 12L14.3 14.3L12 22L9.7 14.3L2 12L9.7 9.7L12 2Z"
              fill="#F6C445"
              stroke="#5C3A21"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </svg>

          <svg
            className="purin-intro-sparkle-star purin-intro-sparkle-star--2"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z"
              fill="#E88D67"
              stroke="#5C3A21"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </svg>

          <svg
            className="purin-intro-sparkle-star purin-intro-sparkle-star--3"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4L12 2Z"
              fill="#F6C445"
              stroke="#5C3A21"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        {/* Act III (3.7s - 4.4s): Tactile caramel-and-custard horizon ribbon rule */}
        <div className="purin-intro-ribbon-slot">
          <span className="purin-intro-ribbon" />
        </div>
      </div>
    </div>
  )
}
