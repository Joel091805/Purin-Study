// Polyfill Promise.withResolvers for iOS Safari < 17.4 (required by pdfjs-dist v6)
type PromiseWithResolversResult<T> = {
  promise: Promise<T>
  resolve: (value: T | PromiseLike<T>) => void
  reject: (reason?: unknown) => void
}

type PromiseConstructorWithResolvers = PromiseConstructor & {
  withResolvers?: <T = unknown>() => PromiseWithResolversResult<T>
}

const promiseCtor = Promise as PromiseConstructorWithResolvers
if (typeof promiseCtor.withResolvers !== 'function') {
  promiseCtor.withResolvers = function withResolvers<T = unknown>(): PromiseWithResolversResult<T> {
    let resolve!: (value: T | PromiseLike<T>) => void
    let reject!: (reason?: unknown) => void
    const promise = new Promise<T>((res, rej) => {
      resolve = res
      reject = rej
    })
    return { promise, resolve, reject }
  }
}

import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import './styles/primitives.css'
import './styles/animations.css'
import App from './App.tsx'

const GOOGLE_API_KEY_RE = /AIza[0-9A-Za-z_-]{20,}/g
const GOOGLE_AUTH_KEY_RE = /\bAQ\.[0-9A-Za-z._-]{20,}/g
const QUERY_KEY_PARAM_RE = /([?&]key=)[^&\s"'<>]+/gi
const X_GOOG_API_KEY_HEADER_RE =
  /((?:["'])?x-goog-api-key(?:["'])?\s*[:=]\s*(?:["'])?)([^"'\s,;}\]>]+)/gi
const AUTH_BEARER_HEADER_RE =
  /((?:["'])?authorization(?:["'])?\s*[:=]\s*(?:["'])?bearer\s+)([^"'\s,;}\]>]+)/gi

function redactStartupSecrets(text: string): string {
  let scrubbed = text
    .replace(X_GOOG_API_KEY_HEADER_RE, '$1[REDACTED]')
    .replace(AUTH_BEARER_HEADER_RE, '$1[REDACTED]')
    .replace(QUERY_KEY_PARAM_RE, '$1[REDACTED]')
    .replace(GOOGLE_API_KEY_RE, '[REDACTED_API_KEY]')
    .replace(GOOGLE_AUTH_KEY_RE, '[REDACTED_API_KEY]')

  try {
    const storedKey = (
      window.localStorage.getItem('purin_gemini_api_key_v1') ?? ''
    ).trim()
    if (storedKey.length >= 8 && scrubbed.includes(storedKey)) {
      scrubbed = scrubbed.split(storedKey).join('[REDACTED_API_KEY]')
    }
  } catch {
    // Ignore restricted storage access during fatal startup recovery
  }

  return scrubbed
}

function formatStartupError(err: unknown): string {
  if (err instanceof Error) {
    return redactStartupSecrets(err.message || err.name || 'Unexpected startup error.')
  }
  if (typeof err === 'string' && err.trim()) {
    return redactStartupSecrets(err.trim())
  }
  try {
    const serialized = JSON.stringify(err)
    if (serialized && serialized !== '{}') return redactStartupSecrets(serialized)
  } catch {
    // Ignore circular JSON serialization errors
  }
  return redactStartupSecrets(String(err ?? 'Unexpected startup error.'))
}

function toStartupError(err: unknown): Error {
  if (err instanceof Error) return err
  return new Error(formatStartupError(err))
}

async function clearCachesAndReload(): Promise<void> {
  try {
    if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
      const keys = await caches.keys()
      await Promise.all(
        keys.map((key) => caches.delete(key).catch(() => false)),
      )
    }
  } catch {
    // Ignore Cache Storage restrictions
  }

  try {
    if (
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      navigator.serviceWorker &&
      typeof navigator.serviceWorker.getRegistrations === 'function'
    ) {
      const registrations = await navigator.serviceWorker.getRegistrations()
      await Promise.all(
        registrations.map((reg) => reg.unregister().catch(() => false)),
      )
    }
  } catch {
    // Ignore Service Worker API restrictions
  }

  try {
    window.location.reload()
  } catch {
    // Ignore reload restrictions
  }
}

// Capture uncaught window errors / promise rejections occurring before React mounts
let appMounted = false
let preMountStartupError: Error | null = null
let notifyPreMountError: ((error: Error) => void) | null = null

function recordPreMountError(err: unknown): void {
  if (appMounted || preMountStartupError) return
  const normalized = toStartupError(err)
  if (/ResizeObserver loop/i.test(normalized.message)) return
  preMountStartupError = normalized
  notifyPreMountError?.(normalized)
}

function handlePreMountWindowError(event: ErrorEvent): void {
  const err = event.error ?? (event.message ? new Error(event.message) : null)
  if (err) {
    recordPreMountError(err)
  }
}

function handlePreMountRejection(event: PromiseRejectionEvent): void {
  recordPreMountError(event.reason)
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('error', handlePreMountWindowError)
  window.addEventListener('unhandledrejection', handlePreMountRejection)
}

function detachPreMountListeners(): void {
  appMounted = true
  notifyPreMountError = null
  if (
    typeof window !== 'undefined' &&
    typeof window.removeEventListener === 'function'
  ) {
    window.removeEventListener('error', handlePreMountWindowError)
    window.removeEventListener('unhandledrejection', handlePreMountRejection)
  }
}

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
  clearingCache: boolean
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    error: preMountStartupError,
    clearingCache: false,
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[PurinStudy] Uncaught application error:', error, info)
  }

  componentDidMount(): void {
    if (preMountStartupError && !this.state.error) {
      this.setState({ error: preMountStartupError })
    }
    detachPreMountListeners()
  }

  componentWillUnmount(): void {
    if (notifyPreMountError === this.handlePreMountNotification) {
      notifyPreMountError = null
    }
  }

  private handlePreMountNotification = (error: Error): void => {
    this.setState((prev) => (prev.error ? null : { error }))
  }

  private handleReload = (): void => {
    window.location.reload()
  }

  private handleClearCacheAndReload = (): void => {
    if (this.state.clearingCache) return
    this.setState({ clearingCache: true })
    void clearCachesAndReload()
  }

  constructor(props: ErrorBoundaryProps) {
    super(props)
    if (!appMounted) {
      notifyPreMountError = this.handlePreMountNotification
    }
  }

  render(): ReactNode {
    const { error, clearingCache } = this.state
    if (!error) {
      return this.props.children
    }

    const message = formatStartupError(error)

    return (
      <div
        role="alert"
        style={{
          minHeight: '100dvh',
          backgroundColor: 'var(--bg-canvas, #FFF9E6)',
          color: 'var(--ink-primary, #5C3A21)',
          fontFamily:
            'var(--font-body, "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px 16px',
          boxSizing: 'border-box',
        }}
      >
        <section
          style={{
            width: '100%',
            maxWidth: '480px',
            backgroundColor: 'var(--surface-card, #FFFDF7)',
            border: '2px solid var(--border-ink-color, #5C3A21)',
            borderRadius: '20px',
            boxShadow: '0 6px 0 var(--accent-chestnut, #7B4B2A)',
            padding: '24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              aria-hidden="true"
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '14px',
                backgroundColor: 'var(--accent-purin, #F6C445)',
                border: '2px solid var(--border-ink-color, #5C3A21)',
                boxShadow: '0 2px 0 var(--accent-chestnut, #7B4B2A)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#5C3A21"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="9" />
                <line x1="12" y1="8" x2="12" y2="12.5" />
                <circle cx="12" cy="16" r="0.6" fill="#5C3A21" />
              </svg>
            </div>
            <div>
              <h1
                style={{
                  margin: 0,
                  fontFamily:
                    'var(--font-display, "Nunito", ui-rounded, system-ui, sans-serif)',
                  fontWeight: 900,
                  fontSize: '1.25rem',
                  lineHeight: 1.2,
                  color: 'var(--ink-primary, #5C3A21)',
                }}
              >
                Purin hit a startup bump
              </h1>
              <p
                style={{
                  margin: '4px 0 0',
                  fontSize: '0.875rem',
                  color: 'var(--ink-secondary, #825D41)',
                }}
              >
                Your saved decks are still safe in local storage.
              </p>
            </div>
          </div>

          <pre
            style={{
              margin: 0,
              padding: '12px 14px',
              borderRadius: '12px',
              backgroundColor: 'var(--surface-code, #F5EDD6)',
              border: '1.5px solid var(--border-subtle, #E6CFA8)',
              fontFamily:
                'var(--font-mono, "JetBrains Mono", ui-monospace, monospace)',
              fontSize: '0.8rem',
              lineHeight: 1.5,
              color: 'var(--ink-primary, #5C3A21)',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              maxHeight: '180px',
              overflowY: 'auto',
            }}
          >
            {message}
          </pre>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <button
              type="button"
              onClick={this.handleReload}
              disabled={clearingCache}
              style={{
                flex: '1 1 150px',
                minHeight: '46px',
                padding: '0 18px',
                borderRadius: '999px',
                border: '2px solid var(--border-ink-color, #5C3A21)',
                backgroundColor: 'var(--accent-purin, #F6C445)',
                color: 'var(--ink-on-accent, #5C3A21)',
                boxShadow: '0 4px 0 var(--accent-chestnut, #7B4B2A)',
                fontFamily:
                  'var(--font-display, "Nunito", ui-rounded, system-ui, sans-serif)',
                fontWeight: 800,
                fontSize: '0.95rem',
                cursor: clearingCache ? 'wait' : 'pointer',
              }}
            >
              Reload App
            </button>

            <button
              type="button"
              onClick={this.handleClearCacheAndReload}
              disabled={clearingCache}
              style={{
                flex: '1 1 180px',
                minHeight: '46px',
                padding: '0 18px',
                borderRadius: '999px',
                border: '2px solid var(--border-ink-color, #5C3A21)',
                backgroundColor: 'var(--surface-elevated, #FFF3D1)',
                color: 'var(--ink-primary, #5C3A21)',
                boxShadow: '0 4px 0 var(--accent-chestnut, #7B4B2A)',
                fontFamily:
                  'var(--font-display, "Nunito", ui-rounded, system-ui, sans-serif)',
                fontWeight: 800,
                fontSize: '0.95rem',
                cursor: clearingCache ? 'wait' : 'pointer',
              }}
            >
              {clearingCache ? 'Clearing Cache...' : 'Clear Cache & Reload'}
            </button>
          </div>
        </section>
      </div>
    )
  }
}

function renderFallbackDomError(rootEl: HTMLElement, error: unknown): void {
  const message = formatStartupError(error)
  rootEl.textContent = ''

  const wrapper = document.createElement('div')
  wrapper.setAttribute('role', 'alert')
  wrapper.style.cssText =
    'min-height:100dvh;background:#FFF9E6;color:#5C3A21;font-family:-apple-system,BlinkMacSystemFont,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px 16px;box-sizing:border-box;'

  const card = document.createElement('section')
  card.style.cssText =
    'width:100%;max-width:480px;background:#FFFDF7;border:2px solid #5C3A21;border-radius:20px;box-shadow:0 6px 0 #7B4B2A;padding:24px;display:flex;flex-direction:column;gap:14px;'

  const title = document.createElement('h1')
  title.textContent = 'Purin hit a startup bump'
  title.style.cssText = 'margin:0;font-size:1.25rem;font-weight:900;'

  const pre = document.createElement('pre')
  pre.textContent = message
  pre.style.cssText =
    'margin:0;padding:12px 14px;border-radius:12px;background:#F5EDD6;border:1.5px solid #E6CFA8;font-family:ui-monospace,monospace;font-size:0.8rem;white-space:pre-wrap;word-break:break-word;'

  const actions = document.createElement('div')
  actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;'

  const reloadBtn = document.createElement('button')
  reloadBtn.type = 'button'
  reloadBtn.textContent = 'Reload App'
  reloadBtn.style.cssText =
    'flex:1 1 140px;min-height:46px;padding:0 18px;border-radius:999px;border:2px solid #5C3A21;background:#F6C445;color:#5C3A21;box-shadow:0 4px 0 #7B4B2A;font-weight:800;cursor:pointer;'
  reloadBtn.addEventListener('click', () => window.location.reload())

  const clearBtn = document.createElement('button')
  clearBtn.type = 'button'
  clearBtn.textContent = 'Clear Cache & Reload'
  clearBtn.style.cssText =
    'flex:1 1 180px;min-height:46px;padding:0 18px;border-radius:999px;border:2px solid #5C3A21;background:#FFF3D1;color:#5C3A21;box-shadow:0 4px 0 #7B4B2A;font-weight:800;cursor:pointer;'
  clearBtn.addEventListener('click', () => {
    clearBtn.disabled = true
    clearBtn.textContent = 'Clearing Cache...'
    void clearCachesAndReload()
  })

  actions.append(reloadBtn, clearBtn)
  card.append(title, pre, actions)
  wrapper.append(card)
  rootEl.append(wrapper)
}

function setupFastServiceWorkerUpdates(): void {
  if (
    import.meta.env.DEV ||
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !navigator.serviceWorker
  ) {
    return
  }

  let hadController = Boolean(navigator.serviceWorker.controller)
  let reloading = false
  let lastUpdateCheckAt = 0

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) {
      hadController = true
      return
    }
    if (reloading) return
    reloading = true
    window.location.reload()
  })

  const checkForUpdate = () => {
    const now = Date.now()
    if (now - lastUpdateCheckAt < 30_000) return
    lastUpdateCheckAt = now
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => {
        for (const registration of registrations) {
          void registration.update().catch(() => undefined)
        }
      })
      .catch(() => undefined)
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkForUpdate()
    }
  })

  // Also trigger a quick post-boot update check so newly deployed bundles activate promptly
  window.setTimeout(checkForUpdate, 2500)
}

setupFastServiceWorkerUpdates()

const rootEl = document.getElementById('root')
if (rootEl) {
  try {
    createRoot(rootEl).render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>,
    )
  } catch (err) {
    console.error('[PurinStudy] Fatal mount error:', err)
    renderFallbackDomError(rootEl, err)
  }
}
