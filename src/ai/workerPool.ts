import { formatGeminiError } from './modelRouter'

export const CONCURRENCY = 3

export type WorkerItemStatus = 'queued' | 'processing' | 'done' | 'error'

export interface WorkerPoolItem<T> {
  id: string
  payload: T
}

export interface WorkerPoolCallbacks<R> {
  onStatusChange?: (id: string, status: WorkerItemStatus, errorMessage?: string) => void
  onResult?: (id: string, result: R) => void
  onRateLimitPause?: (id: string, waitMs: number, attempt: number) => void
}

export interface WorkerPoolOptions<R> extends WorkerPoolCallbacks<R> {
  concurrency?: number
  maxRetries?: number
  baseBackoffMs?: number
  signal?: AbortSignal
}

export function isRateLimitError(error: unknown): boolean {
  if (!error) return false
  const message =
    error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : NaN

  return (
    status === 429 ||
    /\b429\b|RESOURCE_EXHAUSTED|rate[\s_-]?limit|too many requests|quota/i.test(
      message,
    )
  )
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      window.clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * Executes a single task with a short capped retry on persistent HTTP 429
 * rate-limit errors after `executeWithFreeTierModel()` has exhausted fast
 * model failover (`404`/`429`/`503`/timeout).
 */
export async function runSingleWithRetry<T, R>(
  item: WorkerPoolItem<T>,
  worker: (payload: T) => Promise<R>,
  options: Omit<WorkerPoolOptions<R>, 'concurrency'> = {},
): Promise<{ ok: true; result: R } | { ok: false; error: string }> {
  const maxRetries = options.maxRetries ?? 1
  const baseBackoffMs = options.baseBackoffMs ?? 2_000

  options.onStatusChange?.(item.id, 'processing')

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    if (options.signal?.aborted) {
      const msg = 'Import cancelled.'
      options.onStatusChange?.(item.id, 'error', msg)
      return { ok: false, error: msg }
    }

    try {
      const result = await worker(item.payload)
      options.onResult?.(item.id, result)
      options.onStatusChange?.(item.id, 'done')
      return { ok: true, result }
    } catch (err) {
      if (options.signal?.aborted) {
        const msg = 'Import cancelled.'
        options.onStatusChange?.(item.id, 'error', msg)
        return { ok: false, error: msg }
      }

      const rateLimited = isRateLimitError(err)
      if (rateLimited && attempt < maxRetries) {
        const jitter = Math.floor(Math.random() * 600)
        const waitMs = Math.min(5_000, baseBackoffMs * 2 ** attempt + jitter)
        options.onRateLimitPause?.(item.id, waitMs, attempt + 1)
        try {
          await sleep(waitMs, options.signal)
        } catch {
          const msg = 'Import cancelled.'
          options.onStatusChange?.(item.id, 'error', msg)
          return { ok: false, error: msg }
        }
        continue
      }

      const errorMessage = formatGeminiError(err)
      options.onStatusChange?.(item.id, 'error', errorMessage)
      return { ok: false, error: errorMessage }
    }
  }

  const fallbackMsg = 'Rate limit persisted after retries. Try again in a moment.'
  options.onStatusChange?.(item.id, 'error', fallbackMsg)
  return { ok: false, error: fallbackMsg }
}

/**
 * Bounded concurrent runner (`CONCURRENCY = 3`) with exponential backoff + jitter
 * on 429 rate-limit errors and per-section progress callbacks.
 */
export async function runWorkerPool<T, R>(
  items: ReadonlyArray<WorkerPoolItem<T>>,
  worker: (payload: T) => Promise<R>,
  options: WorkerPoolOptions<R> = {},
): Promise<Map<string, R>> {
  const results = new Map<string, R>()
  if (items.length === 0) return results

  for (const item of items) {
    options.onStatusChange?.(item.id, 'queued')
  }

  const limit = Math.max(1, Math.min(options.concurrency ?? CONCURRENCY, items.length))
  let cursor = 0

  const runWorkerSlot = async () => {
    while (cursor < items.length) {
      if (options.signal?.aborted) return
      const current = items[cursor]
      cursor += 1
      const outcome = await runSingleWithRetry(current, worker, {
        maxRetries: options.maxRetries,
        baseBackoffMs: options.baseBackoffMs,
        signal: options.signal,
        onStatusChange: options.onStatusChange,
        onResult: (id, value) => {
          results.set(id, value)
          options.onResult?.(id, value)
        },
        onRateLimitPause: options.onRateLimitPause,
      })
      if (!outcome.ok && options.signal?.aborted) {
        return
      }
    }
  }

  await Promise.all(Array.from({ length: limit }, () => runWorkerSlot()))
  return results
}
