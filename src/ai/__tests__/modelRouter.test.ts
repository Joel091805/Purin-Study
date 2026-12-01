import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  API_KEY_STORAGE_KEY,
  VALIDATE_KEY_TIMEOUT_MS,
  formatGeminiError,
  redactSensitiveSecrets,
  validateGeminiApiKey,
} from '../modelRouter'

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

describe('modelRouter security hardening', () => {
  const originalFetch = globalThis.fetch
  const originalWindow = globalThis.window

  afterEach(() => {
    globalThis.fetch = originalFetch
    if (originalWindow === undefined) {
      Reflect.deleteProperty(globalThis, 'window')
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      })
    }
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('redacts leaked Google API keys and ?key= query params in formatGeminiError', () => {
    const fakeKey = 'AIzaSyFakeTestKey1234567890abcdefghijk'
    const formatted = formatGeminiError(
      new Error(
        `Upstream call failed for https://generativelanguage.googleapis.com/v1beta/models?key=${fakeKey}&alt=json with key ${fakeKey}`,
      ),
    )

    expect(formatted).not.toContain(fakeKey)
    expect(formatted).not.toContain('AIzaSy')
    expect(formatted).toContain('?key=[REDACTED]')
    expect(formatted).toContain('[REDACTED_API_KEY]')
  })

  it('redacts standalone API keys and query parameters via redactSensitiveSecrets', () => {
    const raw = 'Error with AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz123 and &key=secret_token_99'
    const scrubbed = redactSensitiveSecrets(raw)

    expect(scrubbed).toBe('Error with [REDACTED_API_KEY] and &key=[REDACTED]')
  })

  it('redacts x-goog-api-key headers, Bearer tokens, and newer non-AIza auth-key formats', () => {
    const authKey = 'AQ.Ab8RN6TestAuthKeyFormat2026_xyz123456789'
    const raw =
      `Headers: x-goog-api-key: custom-header-key-998877, {"x-goog-api-key": "json-key-445566"}, Authorization: Bearer tok_secret_12345 and token ${authKey}`
    const scrubbed = redactSensitiveSecrets(raw)

    expect(scrubbed).not.toContain('custom-header-key-998877')
    expect(scrubbed).not.toContain('json-key-445566')
    expect(scrubbed).not.toContain('tok_secret_12345')
    expect(scrubbed).not.toContain(authKey)
    expect(scrubbed).toContain('x-goog-api-key: [REDACTED]')
    expect(scrubbed).toContain('"x-goog-api-key": "[REDACTED]"')
    expect(scrubbed).toContain('Authorization: Bearer [REDACTED]')
    expect(scrubbed).toContain('[REDACTED_API_KEY]')
  })

  it('redacts the active stored API key even when it uses an unrecognized non-AIza format', () => {
    const customStoredKey = 'gais_live_custom_non_aiza_secret_2026'
    const mockStorage = createMemoryStorage()
    mockStorage.setItem(API_KEY_STORAGE_KEY, customStoredKey)
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: mockStorage },
      configurable: true,
      writable: true,
    })

    const formatted = formatGeminiError(
      new Error(`SDK failure echoing active key ${customStoredKey} in diagnostics`),
    )

    expect(formatted).not.toContain(customStoredKey)
    expect(formatted).toContain('[REDACTED_API_KEY]')
  })

  it('sends the API key via x-goog-api-key header with an AbortSignal in validateGeminiApiKey', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        models: [
          {
            name: 'models/gemini-3.5-flash',
            supportedGenerationMethods: ['generateContent'],
          },
        ],
      }),
    })
    globalThis.fetch = fetchMock as unknown as typeof fetch

    const fakeKey = 'AIzaSyHeaderTestKey1234567890abcdefgh'
    const res = await validateGeminiApiKey(fakeKey)

    expect(res.ok).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [calledUrl, calledInit] = fetchMock.mock.calls[0] as [
      string,
      RequestInit,
    ]
    expect(calledUrl).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models',
    )
    expect(calledUrl).not.toContain('?key=')
    expect(calledUrl).not.toContain(fakeKey)
    expect((calledInit.headers as Record<string, string>)['x-goog-api-key']).toBe(
      fakeKey,
    )
    expect(calledInit.signal).toBeInstanceOf(AbortSignal)
  })

  it('redacts an unsaved non-AIza key echoed by an upstream error in validateGeminiApiKey', async () => {
    const unsavedKey = 'custom_unsaved_studio_token_987654321'
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 418,
      text: async () => `Upstream rejected token ${unsavedKey}`,
    })
    globalThis.fetch = fetchMock as unknown as typeof fetch

    const res = await validateGeminiApiKey(unsavedKey)

    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.message).not.toContain(unsavedKey)
      expect(res.message).toContain('[REDACTED_API_KEY]')
    }
  })

  it('aborts validateGeminiApiKey cleanly when Google AI Studio times out', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn().mockImplementation(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'))
          })
        }),
    )
    globalThis.fetch = fetchMock as unknown as typeof fetch

    const promise = validateGeminiApiKey('AIzaSyTimeoutTestKey1234567890abcdef')
    await vi.advanceTimersByTimeAsync(VALIDATE_KEY_TIMEOUT_MS + 10)
    const res = await promise

    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.message).toMatch(/did not respond within \d+s/i)
    }
  })
})
