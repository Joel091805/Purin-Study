import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'

export type HapticKind = 'light' | 'medium' | 'success' | 'warning'

const WEB_VIBRATION_MS: Record<HapticKind, number | number[]> = {
  light: 8,
  medium: 16,
  success: [10, 30, 14],
  warning: [18, 24, 18],
}

function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

function hasWebUserActivation(): boolean {
  if (typeof navigator === 'undefined') return false
  try {
    const activation = (
      navigator as Navigator & {
        userActivation?: { hasBeenActive?: boolean }
      }
    ).userActivation
    return activation ? Boolean(activation.hasBeenActive) : true
  } catch {
    return false
  }
}

/**
 * Native Taptic Engine & Android Haptics adapter powered by @capacitor/haptics.
 * Uses native Haptics.impact / Haptics.notification on Capacitor iOS & Android
 * while preserving the subtle navigator.vibrate / silent no-op fallback on web.
 */
export function triggerHaptic(kind: HapticKind): void {
  if (isNativePlatform()) {
    try {
      switch (kind) {
        case 'light':
          void Haptics.impact({ style: ImpactStyle.Light }).catch(
            () => undefined,
          )
          return
        case 'medium':
          void Haptics.impact({ style: ImpactStyle.Medium }).catch(
            () => undefined,
          )
          return
        case 'success':
          void Haptics.notification({ type: NotificationType.Success }).catch(
            () => undefined,
          )
          return
        case 'warning':
          void Haptics.notification({ type: NotificationType.Warning }).catch(
            () => undefined,
          )
          return
      }
    } catch {
      return
    }
  }

  if (typeof navigator === 'undefined') return
  if (typeof navigator.vibrate !== 'function') return
  if (!hasWebUserActivation()) return
  try {
    navigator.vibrate(WEB_VIBRATION_MS[kind])
  } catch {
    // Silent web/desktop no-op fallback
  }
}
