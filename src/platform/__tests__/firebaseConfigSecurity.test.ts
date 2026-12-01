import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  FIREBASE_CONFIG_STORAGE_KEY,
  isValidFirebaseAuthDomain,
  readStoredFirebaseConfig,
} from '../backupSync'

function createMemoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear() {
      store.clear()
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null
    },
    removeItem(key: string) {
      store.delete(key)
    },
    setItem(key: string, value: string) {
      store.set(key, String(value))
    },
  }
}

describe('custom Firebase config authDomain validation', () => {
  const originalWindow = globalThis.window
  let mockStorage: Storage

  beforeEach(() => {
    mockStorage = createMemoryStorage()
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: mockStorage },
      configurable: true,
      writable: true,
    })
  })

  afterEach(() => {
    if (originalWindow === undefined) {
      Reflect.deleteProperty(globalThis, 'window')
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      })
    }
  })

  it('accepts valid firebaseapp.com and web.app authDomains', () => {
    expect(isValidFirebaseAuthDomain('purin-study.firebaseapp.com')).toBe(true)
    expect(isValidFirebaseAuthDomain('my-study-app-123.web.app')).toBe(true)

    mockStorage.setItem(
      FIREBASE_CONFIG_STORAGE_KEY,
      JSON.stringify({
        apiKey: 'test-key',
        authDomain: 'purin-study.firebaseapp.com',
        projectId: 'purin-study',
        appId: '1:123:web:abc',
      }),
    )
    expect(readStoredFirebaseConfig()?.authDomain).toBe(
      'purin-study.firebaseapp.com',
    )
  })

  it('rejects untrusted or malformed authDomains in purin_firebase_config_v1', () => {
    const invalidDomains = [
      'evil.example.com',
      'purin-study.firebaseapp.com.evil.com',
      'https://purin-study.firebaseapp.com',
      'sub.domain.firebaseapp.com',
      'UPPERCASE.firebaseapp.com',
      '',
    ]

    for (const badDomain of invalidDomains) {
      expect(isValidFirebaseAuthDomain(badDomain)).toBe(false)
      mockStorage.setItem(
        FIREBASE_CONFIG_STORAGE_KEY,
        JSON.stringify({
          apiKey: 'test-key',
          authDomain: badDomain,
          projectId: 'purin-study',
          appId: '1:123:web:abc',
        }),
      )
      expect(readStoredFirebaseConfig()).toBeNull()
    }
  })
})
