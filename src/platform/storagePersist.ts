export interface StoragePersistResult {
  supported: boolean
  persisted: boolean
}

/**
 * Requests durable IndexedDB persistence via navigator.storage.persist() on boot
 * to reduce the risk of browser eviction on mobile Safari / PWA installs.
 */
export async function requestPersistentStorage(): Promise<StoragePersistResult> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persist !== 'function'
  ) {
    return { supported: false, persisted: false }
  }

  try {
    const alreadyPersisted =
      typeof navigator.storage.persisted === 'function'
        ? await navigator.storage.persisted()
        : false
    if (alreadyPersisted) {
      return { supported: true, persisted: true }
    }
    const granted = await navigator.storage.persist()
    return { supported: true, persisted: granted }
  } catch {
    return { supported: true, persisted: false }
  }
}
