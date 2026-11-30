const MUTE_STORAGE_KEY = 'purinstudy.audio.muted'

let audioCtx: AudioContext | null = null
let userGestureUnlocked = false
let unlockListenersAttached = false

function attachGestureUnlockListeners(): void {
  if (
    typeof window === 'undefined' ||
    unlockListenersAttached ||
    userGestureUnlocked
  ) {
    return
  }
  unlockListenersAttached = true

  const onFirstActivation = () => {
    userGestureUnlocked = true
    window.removeEventListener('pointerdown', onFirstActivation, true)
    window.removeEventListener('keydown', onFirstActivation, true)
    if (audioCtx && audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {})
    }
  }

  window.addEventListener('pointerdown', onFirstActivation, {
    capture: true,
    passive: true,
  })
  window.addEventListener('keydown', onFirstActivation, {
    capture: true,
    passive: true,
  })
}

attachGestureUnlockListeners()

function hasAudioUserActivation(): boolean {
  if (userGestureUnlocked) return true
  if (typeof navigator !== 'undefined') {
    try {
      const activation = (
        navigator as Navigator & {
          userActivation?: { hasBeenActive?: boolean }
        }
      ).userActivation
      if (activation) {
        if (activation.hasBeenActive) {
          userGestureUnlocked = true
          return true
        }
        return false
      }
    } catch {
      // Fall back to gesture unlock listeners
    }
  }
  return userGestureUnlocked
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  attachGestureUnlockListeners()
  if (!hasAudioUserActivation()) return null

  if (audioCtx) {
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {})
    }
    return audioCtx
  }
  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext
  if (!AudioCtx) return null
  try {
    audioCtx = new AudioCtx()
    return audioCtx
  } catch {
    return null
  }
}

export function isAudioMuted(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

export function setAudioMuted(muted: boolean): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? 'true' : 'false')
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function toggleAudioMuted(): boolean {
  const next = !isAudioMuted()
  setAudioMuted(next)
  return next
}

/**
 * Subtle synthesized cardstock flip swoosh (~85ms filtered noise + warm body).
 */
export function playPaperFlip(): void {
  if (isAudioMuted()) return
  const ctx = getAudioContext()
  if (!ctx) return

  const now = ctx.currentTime
  const duration = 0.085
  const sampleCount = Math.floor(ctx.sampleRate * duration)
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate)
  const data = buffer.getChannelData(0)

  for (let i = 0; i < sampleCount; i++) {
    const env = Math.sin((i / sampleCount) * Math.PI)
    data[i] = (Math.random() * 2 - 1) * env * 0.25
  }

  const noise = ctx.createBufferSource()
  noise.buffer = buffer

  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(1100, now)
  filter.frequency.exponentialRampToValueAtTime(2200, now + duration)
  filter.Q.value = 1.4

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.001, now)
  gain.gain.linearRampToValueAtTime(0.14, now + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration)

  noise.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)

  noise.start(now)
  noise.stop(now + duration)
}

/**
 * Warm marimba chime on clean recall; adds a cheerful third note on 5+ streak.
 */
export function playStreakChime(streak = 1): void {
  if (isAudioMuted()) return
  const ctx = getAudioContext()
  if (!ctx) return

  const now = ctx.currentTime
  // Warm C-major pentatonic intervals (C5, E5, G5)
  const notes = streak >= 5 ? [523.25, 659.25, 783.99] : [523.25, 659.25]

  notes.forEach((freq, idx) => {
    const start = now + idx * 0.065
    const osc = ctx.createOscillator()
    const overtone = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, start)

    overtone.type = 'triangle'
    overtone.frequency.setValueAtTime(freq * 2, start)

    const overtoneGain = ctx.createGain()
    overtoneGain.gain.setValueAtTime(0.03, start)
    overtoneGain.gain.exponentialRampToValueAtTime(0.0008, start + 0.09)

    gain.gain.setValueAtTime(0.001, start)
    gain.gain.linearRampToValueAtTime(0.13, start + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.24)

    osc.connect(gain)
    overtone.connect(overtoneGain)
    overtoneGain.connect(gain)
    gain.connect(ctx.destination)

    osc.start(start)
    overtone.start(start)
    osc.stop(start + 0.26)
    overtone.stop(start + 0.12)
  })
}

/**
 * Soft muted wooden tap for Pudding Break remediation (calm, non-punitive).
 */
export function playPuddingBreakTap(): void {
  if (isAudioMuted()) return
  const ctx = getAudioContext()
  if (!ctx) return

  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()

  osc.type = 'triangle'
  osc.frequency.setValueAtTime(240, now)
  osc.frequency.exponentialRampToValueAtTime(115, now + 0.085)

  gain.gain.setValueAtTime(0.001, now)
  gain.gain.linearRampToValueAtTime(0.15, now + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.095)

  osc.connect(gain)
  gain.connect(ctx.destination)

  osc.start(now)
  osc.stop(now + 0.1)
}

/**
 * Gentle two-note warm bell chime for the cold-launch intro beret drop.
 * Safely respects browser autoplay policies without throwing or queueing late audio.
 */
export function playIntroChime(): void {
  if (isAudioMuted()) return
  const ctx = getAudioContext()
  if (!ctx) return

  const scheduleNotes = (activeCtx: AudioContext) => {
    try {
      const now = activeCtx.currentTime
      const notes = [587.33, 880.0] // D5 -> A5 warm music-box fifth
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.08
        const osc = activeCtx.createOscillator()
        const gain = activeCtx.createGain()

        osc.type = 'sine'
        osc.frequency.setValueAtTime(freq, start)

        gain.gain.setValueAtTime(0.0008, start)
        gain.gain.linearRampToValueAtTime(0.085, start + 0.015)
        gain.gain.exponentialRampToValueAtTime(0.0006, start + 0.28)

        osc.connect(gain)
        gain.connect(activeCtx.destination)

        osc.start(start)
        osc.stop(start + 0.3)
      })
    } catch {
      // Safely ignore Web Audio scheduling errors
    }
  }

  if (ctx.state === 'running') {
    scheduleNotes(ctx)
    return
  }

  // Only play if autoplay resume resolves right away; never queue a delayed chime
  let settled = false
  const timeoutId = window.setTimeout(() => {
    settled = true
  }, 60)

  void ctx
    .resume()
    .then(() => {
      window.clearTimeout(timeoutId)
      if (!settled && ctx.state === 'running') {
        scheduleNotes(ctx)
      }
    })
    .catch(() => {
      window.clearTimeout(timeoutId)
    })
}
