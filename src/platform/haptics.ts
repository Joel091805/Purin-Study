export type HapticKind = 'light' | 'medium' | 'success' | 'warning'

const WEB_VIBRATION_MS: Record<HapticKind, number | number[]> = {
  light: 8,
  medium: 16,
  success: [10, 30, 14],
  warning: [18, 24, 18],
}

/**
 * Capacitor-ready haptics adapter.
 * Uses subtle navigator.vibrate on supported mobile browsers and safely no-ops
 * on desktop/Safari web. Phase 5 will swap in @capacitor/haptics here.
 */
export function triggerHaptic(kind: HapticKind): void {
  if (typeof navigator === 'undefined') return
  if (typeof navigator.vibrate !== 'function') return
  try {
    navigator.vibrate(WEB_VIBRATION_MS[kind])
  } catch {
    // Web no-op fallback
  }
}
