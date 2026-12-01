import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  formatGeminiError,
  redactSensitiveSecrets,
  validateGeminiApiKey,
} from '../modelRouter'

describe('modelRouter security hardening', () => {
  const originalFetch = globalThis.fetch

  afterEach(() => {
    globalThis.fetch = originalFetch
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

  it('sends the API key via x-goog-api-key header instead of URL query string in validateGeminiApiKey', async () => {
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
  })
})
