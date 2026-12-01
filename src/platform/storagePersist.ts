export interface StoragePersistResult {
  supported: boolean
  persisted: boolean
}

export interface StoragePersistenceInfo {
  supported: boolean
  persisted: boolean
  isStandalonePwa: boolean
  isIosSafariTab: boolean
}

interface SafariNavigator extends Navigator {
  standalone?: boolean
}

function detectStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false
  try {
    if (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches
    ) {
      return true
    }
  } catch {
    // Ignore matchMedia errors
  }
  if (typeof navigator !== 'undefined') {
    const nav = navigator as SafariNavigator
    if (nav.standalone === true) return true
  }
  return false
}

function detectIosSafariTab(isStandalonePwa: boolean): boolean {
  if (isStandalonePwa || typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1)
  if (!isIosDevice) return false
  const isSafariEngine =
    /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua)
  return isSafariEngine
}

/**
 * Safely inspects durable IndexedDB persistence status alongside standalone PWA
 * and iOS Safari browser-tab context for the Settings offline storage indicator.
 */
export async function getStoragePersistenceStatus(): Promise<StoragePersistenceInfo> {
  const isStandalonePwa = detectStandalonePwa()
  const isIosSafariTab = detectIosSafariTab(isStandalonePwa)

  try {
    if (
      typeof navigator === 'undefined' ||
      !('storage' in navigator) ||
      !navigator.storage ||
      typeof navigator.storage.persisted !== 'function'
    ) {
      return {
        supported: false,
        persisted: false,
        isStandalonePwa,
        isIosSafariTab,
      }
    }

    const persisted = Boolean(await navigator.storage.persisted())
    return {
      supported: true,
      persisted,
      isStandalonePwa,
      isIosSafariTab,
    }
  } catch {
    return {
      supported: false,
      persisted: false,
      isStandalonePwa,
      isIosSafariTab,
    }
  }
}

/**
 * Requests durable IndexedDB persistence via navigator.storage.persist() on boot
 * to reduce the risk of browser eviction on mobile Safari / PWA installs.
 */
export async function requestPersistentStorage(): Promise<StoragePersistResult> {
  try {
    if (
      typeof navigator === 'undefined' ||
      !('storage' in navigator) ||
      !navigator.storage ||
      typeof navigator.storage.persist !== 'function'
    ) {
      return { supported: false, persisted: false }
    }

    const alreadyPersisted =
      typeof navigator.storage.persisted === 'function'
        ? await navigator.storage.persisted()
        : false
    if (alreadyPersisted) {
      return { supported: true, persisted: true }
    }
    const granted = await navigator.storage.persist()
    return { supported: true, persisted: Boolean(granted) }
  } catch {
    return { supported: false, persisted: false }
  }
}
