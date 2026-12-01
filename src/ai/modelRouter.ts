import { GoogleGenAI } from '@google/genai'

/**
 * Mandatory $0-Cost Free-Tier Model Guardrail.
 * Only Google AI Studio free-tier models are permitted in Purin Study.
 */
export type FreeTierModel =
  | 'gemini-3.5-flash'
  | 'gemini-3.5-flash-lite'

export const API_KEY_STORAGE_KEY = 'purin_gemini_api_key_v1'
export const RPD_STORAGE_KEY = 'purin_gemini_rpd_v1'
export const AVAILABLE_MODELS_STORAGE_KEY = 'purin_gemini_available_models_v1'
export const PER_ATTEMPT_TIMEOUT_MS = 45_000
export const VALIDATE_KEY_TIMEOUT_MS = 15_000

export interface ExecuteModelOptions {
  timeoutMs?: number
  signal?: AbortSignal
}

class ModelAttemptTimeoutError extends Error {
  readonly modelId: string
  readonly timeoutMs: number

  constructor(modelId: string, timeoutMs: number) {
    const seconds = Math.max(1, Math.round(timeoutMs / 1000))
    super(`Request to ${modelId} timed out after ${seconds}s.`)
    this.name = 'TimeoutError'
    this.modelId = modelId
    this.timeoutMs = timeoutMs
  }
}

const GEMINI_MODELS_LIST_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models'

const GOOGLE_API_KEY_RE = /AIza[0-9A-Za-z_-]{20,}/g
const GOOGLE_AUTH_KEY_RE = /\bAQ\.[0-9A-Za-z._-]{20,}/g
const QUERY_KEY_PARAM_RE = /([?&]key=)[^&\s"'<>]+/gi
const X_GOOG_API_KEY_HEADER_RE =
  /((?:["'])?x-goog-api-key(?:["'])?\s*[:=]\s*(?:["'])?)([^"'\s,;}\]>]+)/gi
const AUTH_BEARER_HEADER_RE =
  /((?:["'])?authorization(?:["'])?\s*[:=]\s*(?:["'])?bearer\s+)([^"'\s,;}\]>]+)/gi
const MIN_LITERAL_SECRET_REDACT_LEN = 8

/**
 * Redacts leaked Google API keys (`AIza...`, newer `AQ....` AI Studio keys),
 * `x-goog-api-key` / `Authorization: Bearer` headers, `?key=` / `&key=` query
 * parameters, and any active stored or in-flight API key string before an error
 * message is rendered in the UI.
 */
export function redactSensitiveSecrets(
  text: string,
  extraSecrets?: ReadonlyArray<string | null | undefined>,
): string {
  let scrubbed = text
    .replace(X_GOOG_API_KEY_HEADER_RE, '$1[REDACTED]')
    .replace(AUTH_BEARER_HEADER_RE, '$1[REDACTED]')
    .replace(QUERY_KEY_PARAM_RE, '$1[REDACTED]')
    .replace(GOOGLE_API_KEY_RE, '[REDACTED_API_KEY]')
    .replace(GOOGLE_AUTH_KEY_RE, '[REDACTED_API_KEY]')

  const candidateSecrets = new Set<string>()
  const storedKey = getStoredApiKey()
  if (storedKey.length >= MIN_LITERAL_SECRET_REDACT_LEN) {
    candidateSecrets.add(storedKey)
  }
  if (extraSecrets) {
    for (const secret of extraSecrets) {
      if (typeof secret === 'string') {
        const trimmed = secret.trim()
        if (trimmed.length >= MIN_LITERAL_SECRET_REDACT_LEN) {
          candidateSecrets.add(trimmed)
        }
      }
    }
  }

  for (const secret of candidateSecrets) {
    if (scrubbed.includes(secret)) {
      scrubbed = scrubbed.split(secret).join('[REDACTED_API_KEY]')
    }
    const encoded = encodeURIComponent(secret)
    if (encoded !== secret && scrubbed.includes(encoded)) {
      scrubbed = scrubbed.split(encoded).join('[REDACTED_API_KEY]')
    }
  }

  return scrubbed
}

export interface FreeTierModelMeta {
  id: FreeTierModel
  label: string
  role: string
  dailyFreeLimit: number
}

export const FREE_TIER_MODELS: ReadonlyArray<FreeTierModelMeta> = [
  {
    id: 'gemini-3.5-flash',
    label: 'Gemini 3.5 Flash',
    role: 'Document & image extraction, deep mastery grading',
    dailyFreeLimit: 250,
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    role: 'Fast Teach-Back grading, smart distractors & card enrichment',
    dailyFreeLimit: 1000,
  },
] as const

export interface DailyRpdUsage {
  date: string
  counts: Record<FreeTierModel, number>
}

export interface CachedAvailableModels {
  flash: string[]
  flashLite: string[]
  updatedAt: number
}

interface ParsedGeminiError {
  status?: number
  apiStatus?: string
  reason?: string
  message: string
}

export function getLocalDateKey(now = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function createEmptyRpdUsage(date = getLocalDateKey()): DailyRpdUsage {
  return {
    date,
    counts: {
      'gemini-3.5-flash': 0,
      'gemini-3.5-flash-lite': 0,
    },
  }
}

export function getStoredApiKey(): string {
  try {
    return (window.localStorage.getItem(API_KEY_STORAGE_KEY) ?? '').trim()
  } catch {
    return ''
  }
}

export function hasApiKey(): boolean {
  return getStoredApiKey().length > 0
}

export function saveApiKey(rawKey: string): void {
  const trimmed = rawKey.trim()
  try {
    if (!trimmed) {
      window.localStorage.removeItem(API_KEY_STORAGE_KEY)
    } else {
      window.localStorage.setItem(API_KEY_STORAGE_KEY, trimmed)
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function clearApiKey(): void {
  try {
    window.localStorage.removeItem(API_KEY_STORAGE_KEY)
    window.localStorage.removeItem(AVAILABLE_MODELS_STORAGE_KEY)
  } catch {
    // Ignore storage errors
  }
}

export function getCachedAvailableModels(): CachedAvailableModels | null {
  try {
    const raw = window.localStorage.getItem(AVAILABLE_MODELS_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CachedAvailableModels>
    if (
      !Array.isArray(parsed.flash) ||
      !Array.isArray(parsed.flashLite) ||
      typeof parsed.updatedAt !== 'number'
    ) {
      return null
    }
    return {
      flash: parsed.flash.filter((id): id is string => typeof id === 'string' && id.length > 0),
      flashLite: parsed.flashLite.filter(
        (id): id is string => typeof id === 'string' && id.length > 0,
      ),
      updatedAt: parsed.updatedAt,
    }
  } catch {
    return null
  }
}

function saveCachedAvailableModels(models: CachedAvailableModels): void {
  try {
    window.localStorage.setItem(
      AVAILABLE_MODELS_STORAGE_KEY,
      JSON.stringify(models),
    )
  } catch {
    // Ignore storage errors
  }
}

/**
 * Reads today's daily RPD usage, cleanly resetting any stale `2.5` entries
 * or previous-day counters.
 */
export function getDailyRpdUsage(): DailyRpdUsage {
  const today = getLocalDateKey()
  try {
    const raw = window.localStorage.getItem(RPD_STORAGE_KEY)
    if (!raw) return createEmptyRpdUsage(today)
    const parsed = JSON.parse(raw) as {
      date?: unknown
      counts?: Record<string, unknown>
    }
    const counts = parsed.counts
    const hasStaleLegacyKeys =
      !counts ||
      Object.keys(counts).some(
        (key) => key !== 'gemini-3.5-flash' && key !== 'gemini-3.5-flash-lite',
      )

    if (parsed.date !== today || !counts || hasStaleLegacyKeys) {
      const fresh = createEmptyRpdUsage(today)
      window.localStorage.setItem(RPD_STORAGE_KEY, JSON.stringify(fresh))
      return fresh
    }

    return {
      date: today,
      counts: {
        'gemini-3.5-flash': Number(counts['gemini-3.5-flash'] ?? 0) || 0,
        'gemini-3.5-flash-lite':
          Number(counts['gemini-3.5-flash-lite'] ?? 0) || 0,
      },
    }
  } catch {
    return createEmptyRpdUsage(today)
  }
}

export function incrementRpdUsage(model: FreeTierModel): DailyRpdUsage {
  const usage = getDailyRpdUsage()
  const next: DailyRpdUsage = {
    date: usage.date,
    counts: {
      ...usage.counts,
      [model]: (usage.counts[model] ?? 0) + 1,
    },
  }
  try {
    window.localStorage.setItem(RPD_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage errors
  }
  return next
}

export function createGeminiClient(explicitKey?: string): GoogleGenAI {
  const apiKey = (explicitKey ?? getStoredApiKey()).trim()
  if (!apiKey) {
    throw new Error(
      'No Google AI Studio API key saved yet. Open AI Key settings to add your free-tier key.',
    )
  }
  return new GoogleGenAI({ apiKey })
}

function tryParseJsonPayload(text: string): Record<string, unknown> | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  const start = trimmed.indexOf('{')
  const end = trimmed.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  try {
    const parsed: unknown = JSON.parse(trimmed.slice(start, end + 1))
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

function extractGeminiErrorDetails(err: unknown): ParsedGeminiError {
  if (!err) {
    return { message: 'Unexpected error while contacting Google AI Studio.' }
  }

  let status: number | undefined
  let apiStatus: string | undefined
  let reason: string | undefined
  let rawMessage = ''

  if (typeof err === 'string') {
    rawMessage = err
  } else if (err instanceof Error) {
    rawMessage = err.message
    if ('status' in err && typeof (err as { status?: unknown }).status === 'number') {
      status = (err as { status: number }).status
    }
    if ('code' in err && typeof (err as { code?: unknown }).code === 'number') {
      status ??= (err as { code: number }).code
    }
  } else if (typeof err === 'object') {
    const obj = err as Record<string, unknown>
    if (typeof obj.status === 'number') status = obj.status
    if (typeof obj.code === 'number') status ??= obj.code
    if (typeof obj.message === 'string') rawMessage = obj.message
    if (typeof obj.error === 'object' && obj.error !== null) {
      const inner = obj.error as Record<string, unknown>
      if (typeof inner.code === 'number') status ??= inner.code
      if (typeof inner.status === 'string') apiStatus = inner.status
      if (typeof inner.message === 'string') rawMessage = inner.message
    }
  }

  const jsonPayload = tryParseJsonPayload(rawMessage)
  if (jsonPayload) {
    const inner =
      typeof jsonPayload.error === 'object' && jsonPayload.error !== null
        ? (jsonPayload.error as Record<string, unknown>)
        : jsonPayload
    if (typeof inner.code === 'number') status ??= inner.code
    if (typeof inner.status === 'string') apiStatus ??= inner.status
    if (typeof inner.message === 'string' && inner.message.trim()) {
      rawMessage = inner.message.trim()
    }
    if (Array.isArray(inner.details)) {
      for (const detail of inner.details) {
        if (
          typeof detail === 'object' &&
          detail !== null &&
          typeof (detail as Record<string, unknown>).reason === 'string'
        ) {
          reason = (detail as Record<string, string>).reason
          break
        }
      }
    }
  }

  if (status === undefined) {
    const codeMatch = rawMessage.match(/\b(400|401|403|404|429|500|502|503)\b/)
    if (codeMatch) {
      status = Number(codeMatch[1])
    }
  }

  return {
    status,
    apiStatus,
    reason,
    message: rawMessage.replace(/\s+/g, ' ').trim(),
  }
}

function isModelNotFoundError(err: unknown): boolean {
  const info = extractGeminiErrorDetails(err)
  return (
    info.status === 404 ||
    info.apiStatus === 'NOT_FOUND' ||
    /not found for api version|is not supported for generatecontent|\bNOT_FOUND\b/i.test(
      info.message,
    )
  )
}

function isQuotaOrRateLimitError(err: unknown): boolean {
  const info = extractGeminiErrorDetails(err)
  return (
    info.status === 429 ||
    info.apiStatus === 'RESOURCE_EXHAUSTED' ||
    /\b429\b|RESOURCE_EXHAUSTED|rate[\s_-]?limit|too many requests|quota/i.test(
      info.message,
    )
  )
}

function isTimeoutError(err: unknown): boolean {
  if (err instanceof ModelAttemptTimeoutError) return true
  if (err instanceof Error && err.name === 'TimeoutError') return true
  const info = extractGeminiErrorDetails(err)
  return (
    info.apiStatus === 'DEADLINE_EXCEEDED' ||
    /\btimeout\b|timed out|DEADLINE_EXCEEDED/i.test(info.message)
  )
}

function isTransientServerError(err: unknown): boolean {
  const info = extractGeminiErrorDetails(err)
  return (
    info.status === 500 ||
    info.status === 502 ||
    info.status === 503 ||
    info.status === 504 ||
    info.apiStatus === 'UNAVAILABLE' ||
    info.apiStatus === 'INTERNAL' ||
    /\b503\b|\b502\b|\b504\b|UNAVAILABLE|temporarily busy|overloaded|high demand|try again later/i.test(
      info.message,
    )
  )
}

/**
 * Parses raw `@google/genai` or REST JSON error payloads into a clean,
 * human-readable message suitable for UI banners and tooltips.
 */
export function formatGeminiError(
  err: unknown,
  extraSecrets?: ReadonlyArray<string | null | undefined>,
): string {
  if (isTimeoutError(err)) {
    const seconds =
      err instanceof ModelAttemptTimeoutError
        ? Math.max(1, Math.round(err.timeoutMs / 1000))
        : Math.round(PER_ATTEMPT_TIMEOUT_MS / 1000)
    return `Google AI Studio timed out after ${seconds}s on all available free-tier models. Please retry.`
  }

  const info = extractGeminiErrorDetails(err)
  const combined = `${info.reason ?? ''} ${info.apiStatus ?? ''} ${info.message}`

  if (
    /failed to fetch|networkerror|network request failed|load failed|offline|enotfound|err_internet_disconnected/i.test(
      combined,
    )
  ) {
    return 'Could not reach Google AI Studio. Check your internet connection and try again.'
  }

  if (
    info.reason === 'API_KEY_INVALID' ||
    /API_KEY_INVALID|API key not valid|API key expired|invalid api key/i.test(
      combined,
    ) ||
    info.status === 401 ||
    info.status === 403 ||
    info.apiStatus === 'UNAUTHENTICATED' ||
    info.apiStatus === 'PERMISSION_DENIED'
  ) {
    return 'That Google AI Studio API key was rejected. Double-check your key in AI Key settings.'
  }

  if (isQuotaOrRateLimitError(err)) {
    return 'Google AI Studio free-tier rate limit reached (429). Wait a moment and try again.'
  }

  if (isModelNotFoundError(err)) {
    return 'That Gemini model is unavailable for this API key (404). Open AI Key settings and click Validate & Save to refresh available models.'
  }

  if (isTransientServerError(err)) {
    return 'Google AI Studio is temporarily busy across available models. Please try again in a few seconds.'
  }

  if (info.message) {
    return redactSensitiveSecrets(info.message, extraSecrets)
  }

  return 'Something went wrong while contacting Google AI Studio. Please try again.'
}

function mapModelToRpdBucket(modelId: string, fallback: FreeTierModel): FreeTierModel {
  if (/flash-lite/i.test(modelId)) {
    return 'gemini-3.5-flash-lite'
  }
  if (/flash/i.test(modelId)) {
    return 'gemini-3.5-flash'
  }
  return fallback
}

function dedupeModels(ids: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const id of ids) {
    const cleaned = id.trim()
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned)
      result.push(cleaned)
    }
  }
  return result
}

const FLASH_PRIORITY_ORDER = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-2.5-flash',
]

const FLASH_LITE_PRIORITY_ORDER = [
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite',
]

const FLASH_FAILOVER_ORDER = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-2.5-flash',
]

/**
 * Resolves the ordered list of free-tier model IDs to try for a given tier,
 * failing over rapidly across `gemini-3.8-flash` → `gemini-3.6-flash` →
 * `gemini-3.5-flash-lite` → `gemini-2.5-flash-lite` (then any other cached
 * Flash models) on `404`, `429`, `503`, or per-attempt timeout.
 */
export function resolveCandidateModels(tier: FreeTierModel): string[] {
  const cached = getCachedAvailableModels()

  if (tier === 'gemini-3.5-flash') {
    const cachedFlash = cached?.flash ?? []
    const cachedFlashLite = cached?.flashLite ?? []
    return dedupeModels([
      ...FLASH_FAILOVER_ORDER,
      ...cachedFlash,
      ...cachedFlashLite,
    ])
  }

  const preferredLiteFromCache = cached
    ? [
        ...cached.flashLite,
        ...cached.flash,
      ]
    : []
  return dedupeModels([
    ...FLASH_LITE_PRIORITY_ORDER,
    ...preferredLiteFromCache,
    'gemini-3.8-flash',
    'gemini-3.6-flash',
    'gemini-2.5-flash',
  ])
}

async function runAttemptWithTimeout<T>(
  modelId: string,
  runner: (modelId: string, abortSignal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  parentSignal?: AbortSignal,
): Promise<T> {
  if (parentSignal?.aborted) {
    throw new DOMException('Aborted', 'AbortError')
  }

  const attemptController = new AbortController()
  let timerId: ReturnType<typeof setTimeout> | null = null
  let didTimeout = false

  const onParentAbort = () => {
    attemptController.abort(parentSignal?.reason)
  }
  parentSignal?.addEventListener('abort', onParentAbort, { once: true })

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timerId = setTimeout(() => {
      didTimeout = true
      const timeoutErr = new ModelAttemptTimeoutError(modelId, timeoutMs)
      attemptController.abort(timeoutErr)
      reject(timeoutErr)
    }, timeoutMs)
  })

  const runnerPromise = Promise.resolve().then(() =>
    runner(modelId, attemptController.signal),
  )
  // Prevent unhandled rejection if timeout rejects first and runner rejects later
  runnerPromise.catch(() => undefined)

  try {
    return await Promise.race([runnerPromise, timeoutPromise])
  } catch (err) {
    if (didTimeout && !parentSignal?.aborted) {
      throw new ModelAttemptTimeoutError(modelId, timeoutMs)
    }
    throw err
  } finally {
    if (timerId !== null) {
      clearTimeout(timerId)
    }
    parentSignal?.removeEventListener('abort', onParentAbort)
  }
}

/**
 * Runs a Gemini generation request against the requested free-tier model with:
 * - Hard per-attempt `AbortController` timeout (`PER_ATTEMPT_TIMEOUT_MS = 45_000`)
 *   passed via `abortSignal` and raced against a timeout rejection
 * - Immediate failover to the next candidate model on `404`, `429`, `503`
 *   ("temporarily busy"), or timeout instead of sleeping on a congested endpoint
 * - Accurate RPD accounting: increments `purin_gemini_rpd_v1` ONLY on successful
 *   responses or HTTP `429` rate-limit responses (never on 400/401/403/404 errors)
 */
export async function executeWithFreeTierModel<T>(
  tier: FreeTierModel,
  runner: (modelId: string, abortSignal: AbortSignal) => Promise<T>,
  options: ExecuteModelOptions = {},
): Promise<T> {
  const candidates = resolveCandidateModels(tier)
  const timeoutMs =
    typeof options.timeoutMs === 'number' &&
    Number.isFinite(options.timeoutMs) &&
    options.timeoutMs > 0
      ? options.timeoutMs
      : PER_ATTEMPT_TIMEOUT_MS
  const parentSignal = options.signal
  let lastFailoverError: unknown = null

  for (const modelId of candidates) {
    if (parentSignal?.aborted) {
      throw new DOMException('Aborted', 'AbortError')
    }

    try {
      const result = await runAttemptWithTimeout(
        modelId,
        runner,
        timeoutMs,
        parentSignal,
      )
      incrementRpdUsage(mapModelToRpdBucket(modelId, tier))
      return result
    } catch (err) {
      if (parentSignal?.aborted) {
        throw err
      }

      if (isModelNotFoundError(err)) {
        lastFailoverError = err
        continue
      }

      if (isQuotaOrRateLimitError(err)) {
        incrementRpdUsage(mapModelToRpdBucket(modelId, tier))
        lastFailoverError = err
        continue
      }

      if (isTransientServerError(err) || isTimeoutError(err)) {
        lastFailoverError = err
        continue
      }

      throw err
    }
  }

  throw (
    lastFailoverError ??
    new Error('No supported free-tier Gemini Flash model was available for this API key.')
  )
}

function classifyAvailableModels(
  rawModels: Array<{ name?: string; supportedGenerationMethods?: string[] }>,
): CachedAvailableModels {
  const flashAll: string[] = []
  const flashLiteAll: string[] = []

  for (const item of rawModels) {
    if (typeof item.name !== 'string') continue
    if (
      Array.isArray(item.supportedGenerationMethods) &&
      !item.supportedGenerationMethods.includes('generateContent')
    ) {
      continue
    }
    const id = item.name.replace(/^models\//, '').trim()
    if (!/^gemini-/i.test(id) || !/flash/i.test(id)) continue
    // Exclude audio/tts/image-only/live-only specialized variants
    if (/(tts|audio|live|image-generation|embedding)/i.test(id)) continue

    if (/flash-lite/i.test(id)) {
      flashLiteAll.push(id)
    } else {
      flashAll.push(id)
    }
  }

  const prioritize = (list: string[], preferredOrder: string[]): string[] => {
    const preferred = preferredOrder.filter((id) => list.includes(id))
    const remaining = list.filter((id) => !preferred.includes(id))
    return dedupeModels([...preferred, ...remaining])
  }

  return {
    flash: prioritize(flashAll, FLASH_PRIORITY_ORDER),
    flashLite: prioritize(flashLiteAll, FLASH_LITE_PRIORITY_ORDER),
    updatedAt: Date.now(),
  }
}

/**
 * Validates a user's BYOK Google AI Studio key by querying Google's model
 * listing endpoint (`GET /v1beta/models`) — consumes 0 RPD and caches the
 * project's available Flash / Flash-Lite model IDs in `localStorage`.
 */
export async function validateGeminiApiKey(
  apiKey: string,
): Promise<
  | { ok: true; availableModels: CachedAvailableModels }
  | { ok: false; offline?: boolean; message: string }
> {
  const trimmed = apiKey.trim()
  if (!trimmed) {
    return { ok: false, message: 'Please paste your Google AI Studio API key first.' }
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      offline: true,
      message:
        'You appear to be offline. Key saved locally and ready to use once you reconnect.',
    }
  }

  const controller = new AbortController()
  let didTimeout = false
  const timeoutId = setTimeout(() => {
    didTimeout = true
    controller.abort()
  }, VALIDATE_KEY_TIMEOUT_MS)

  try {
    const response = await fetch(GEMINI_MODELS_LIST_ENDPOINT, {
      method: 'GET',
      headers: {
        'x-goog-api-key': trimmed,
      },
      signal: controller.signal,
    })

    if (!response.ok) {
      let bodyText = ''
      try {
        bodyText = await response.text()
      } catch {
        // Ignore body read error
      }
      const errObj = {
        status: response.status,
        message: bodyText || `HTTP ${response.status}`,
      }
      return {
        ok: false,
        message: formatGeminiError(errObj, [trimmed]),
      }
    }

    const payload = (await response.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>
    }
    const availableModels = classifyAvailableModels(
      Array.isArray(payload.models) ? payload.models : [],
    )
    saveCachedAvailableModels(availableModels)
    return { ok: true, availableModels }
  } catch (err) {
    if (didTimeout) {
      const seconds = Math.max(1, Math.round(VALIDATE_KEY_TIMEOUT_MS / 1000))
      return {
        ok: false,
        message: `Google AI Studio did not respond within ${seconds}s while validating your key. Please try again.`,
      }
    }
    const rawMsg = err instanceof Error ? err.message : ''
    if (
      /failed to fetch|networkerror|network request failed|load failed|offline|enotfound|err_internet_disconnected/i.test(
        rawMsg,
      )
    ) {
      return {
        ok: false,
        offline: true,
        message:
          'Could not reach Google AI Studio (offline or network blocked). Key saved locally for when you reconnect.',
      }
    }
    return { ok: false, message: formatGeminiError(err, [trimmed]) }
  } finally {
    clearTimeout(timeoutId)
  }
}
