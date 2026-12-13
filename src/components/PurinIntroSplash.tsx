import { useCallback, useEffect, useRef, useState } from 'react'
import {
  PeekingPurinHead,
  PeekingPurinPaws,
  PurinHighlighterIcon,
} from '../assets/purin'
import { playIntroChime, triggerHaptic } from '../platform'

const PURIN_INTRO_SESSION_KEY = 'purin_intro_shown_v1'

const FULL_CHOREOGRAPHY_LIFT_MS = 2450
const FULL_CHOREOGRAPHY_FINISH_MS = 3300
const REDUCED_MOTION_LIFT_MS = 540
const REDUCED_MOTION_FINISH_MS = 900
const EARLY_EXIT_DURATION_MS = 320
const PURIN_HOP_CUE_MS = 1150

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
 * 100% wordless 3.3-second "Golden-Hour Pop-Up Study Notebook" tactile stationery intro.
 *
 * Choreography:
 *   Beat 1 (0.00s – 0.95s): Elastic strap releases and 3D hardcover notebook swings open on desk
 *   Beat 2 (0.85s – 2.35s): Live translucent custard highlighter sweep, Pompompurin paws-over-the-border
 *                           pop-up (synced with chime/haptic at 1.15s) framed by 2 warm sparkles, and
 *                           vermilion-apricot hanko beret seal impact + 2px card micro-recoil
 *   Beat 3 (2.45s – 3.30s): Tactile 3D page-turn lift and seamless dissolve into the Home Hub
 *
 * Silent tap/click or Escape/Enter/Space anywhere triggers an immediate 320ms exit.
 * Under prefers-reduced-motion: reduce, plays a calm 900ms stationery fade.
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

    // Beat 2 (1.15s): Sync gentle chime & light haptic with Pompompurin's pop-up
    const hopCueId = window.setTimeout(() => {
      triggerHaptic('light')
      playIntroChime()
    }, PURIN_HOP_CUE_MS)

    // Beat 3 (2.45s - 3.30s): Tactile page-turn lift & dissolve into Home Hub
    const liftId = window.setTimeout(() => {
      setPhase((prev) => (prev === 'playing' ? 'lift' : prev))
    }, FULL_CHOREOGRAPHY_LIFT_MS)

    const finishId = window.setTimeout(() => {
      completeIntro()
    }, FULL_CHOREOGRAPHY_FINISH_MS)

    timersRef.current.push(hopCueId, liftId, finishId)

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
      {/* Dual-theme Hobonichi micro-graph stationery desk backdrop */}
      <div className="purin-intro-desk" aria-hidden="true" />

      {/* Day Custard: Two soft slanted golden-hour window sunbeam bands */}
      <div className="purin-intro-sunbeams" aria-hidden="true">
        <span className="purin-intro-sunbeam purin-intro-sunbeam--1" />
        <span className="purin-intro-sunbeam purin-intro-sunbeam--2" />
      </div>

      {/* Midnight Study Desk: Warm toasted-honey radial brass desk-lamp cone */}
      <div className="purin-intro-lamp-cone" aria-hidden="true" />

      {/* Five tiny warm golden dust motes */}
      <div className="purin-intro-motes" aria-hidden="true">
        <span className="purin-intro-mote purin-intro-mote--1" />
        <span className="purin-intro-mote purin-intro-mote--2" />
        <span className="purin-intro-mote purin-intro-mote--3" />
        <span className="purin-intro-mote purin-intro-mote--4" />
        <span className="purin-intro-mote purin-intro-mote--5" />
      </div>

      {/* Centered 3D perspective stage */}
      <div className="purin-intro-stage" aria-hidden="true">
        <div className="purin-intro-diorama">
          <div className="purin-intro-notebook-assembly">
            {/* Soft warm espresso desk contact shadow directly under notebook */}
            <div className="purin-intro-contact-shadow" />

            {/* Secondary cream flashcard peeking at -4deg underneath */}
            <div className="purin-intro-under-card" />

            {/* Beat 2 (1.15s): Pompompurin head anchored flush behind top 2px border (z-index: 2) */}
            <div className="purin-intro-purin-head-layer">
              <div className="purin-intro-purin-head-hop">
                <PeekingPurinHead expression="happy" />
              </div>
              {/* 2 warm sparkles framing PeekingPurinHead as the undisputed focal point */}
              <svg
                className="purin-intro-sparkle purin-intro-sparkle--1"
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z"
                  fill="#F6C445"
                  stroke="#5C3A21"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </svg>
              <svg
                className="purin-intro-sparkle purin-intro-sparkle--2"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z"
                  fill="#E88D67"
                  stroke="#5C3A21"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            {/* Open vanilla ruled stationery page with vertical margin rule (z-index: 4) */}
            <div className="purin-intro-notebook-page">
              <div className="purin-intro-page-spine" />
              <div className="purin-intro-page-body">
                {/* 3 varied-length delicate ink strokes aligned cleanly to 26px notebook rules */}
                <div className="purin-intro-ruled-bars">
                  <div className="purin-intro-ruled-row">
                    <span className="purin-intro-bar purin-intro-bar--1" />
                  </div>
                  <div className="purin-intro-ruled-row">
                    <div className="purin-intro-highlight-row">
                      <span className="purin-intro-highlight-pill" />
                      <span className="purin-intro-bar purin-intro-bar--2" />
                      <div className="purin-intro-highlighter-carrier">
                        <span className="purin-intro-highlighter-pen">
                          <PurinHighlighterIcon size={22} />
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="purin-intro-ruled-row">
                    <span className="purin-intro-bar purin-intro-bar--3" />
                  </div>
                </div>

                {/* Beat 2 (1.65s): Warm Japanese vermilion-apricot hanko beret seal */}
                <div className="purin-intro-stamp-anchor">
                  <div className="purin-intro-stamp-drop">
                    <svg
                      className="purin-intro-hanko-stamp"
                      width="100%"
                      height="100%"
                      viewBox="0 0 40 40"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <circle
                        cx="20"
                        cy="20"
                        r="18"
                        stroke="currentColor"
                        strokeWidth="2"
                      />
                      <circle
                        cx="20"
                        cy="20"
                        r="14.5"
                        stroke="currentColor"
                        strokeWidth="1"
                      />
                      <path
                        d="M20 15.8 L20 12.1"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                      <path
                        d="M10.4 22.8 C10.4 17.8 14.6 15 20 15 C25.4 15 29.6 17.8 29.6 22.8 C29.6 25.1 25.8 26.5 20 26.5 C14.2 26.5 10.4 25.1 10.4 22.8 Z"
                        fill="currentColor"
                      />
                    </svg>
                  </div>
                </div>
              </div>
            </div>

            {/* Beat 2 (1.15s): Pompompurin paws anchored flush over top 2px border (z-index: 8) */}
            <div className="purin-intro-purin-paws-layer">
              <div className="purin-intro-purin-paws-hop">
                <PeekingPurinPaws />
              </div>
            </div>

            {/* Beat 1 (0.0s - 0.95s): 3D opening front cover with stitched spine, beret crest & strap */}
            <div className="purin-intro-cover-scene">
              <div className="purin-intro-cover">
                <span className="purin-intro-cover-spine" />
                <div className="purin-intro-cover-crest">
                  <svg
                    width="58"
                    height="42"
                    viewBox="0 0 58 42"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <circle
                      cx="29"
                      cy="22"
                      r="17"
                      fill="var(--surface-card)"
                      stroke="var(--border-ink-color)"
                      strokeWidth="2"
                      opacity="0.92"
                    />
                    <ellipse
                      cx="29"
                      cy="23.5"
                      rx="11.5"
                      ry="5.8"
                      fill="#7B4B2A"
                      stroke="#5C3A21"
                      strokeWidth="2.1"
                    />
                    <path
                      d="M29 17.7 L29 14.5"
                      stroke="#5C3A21"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M23 22 C25.5 20.5 28.5 20.2 31.5 20.7"
                      stroke="#B87E52"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
                <span className="purin-intro-cover-strap" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
