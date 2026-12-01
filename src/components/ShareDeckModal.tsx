import { useEffect, useState } from 'react'
import type { Deck } from '../db/schema'
import {
  formatFirebaseSyncError,
  getActiveFirebaseConfigInfo,
  getCurrentCloudUser,
  publishDeckShareCode,
  subscribeFirebaseAuth,
  useSheetDragDismiss,
  type CloudUserSummary,
  type PublishShareCodeResult,
} from '../platform'
import {
  CheckIcon,
  CloseIcon,
  CloudSyncIcon,
  LinkIcon,
  ResetIcon,
  ShareIcon,
} from '../assets/purin'
import { Portal } from './Portal'

interface ShareDeckModalProps {
  deck: Deck
  cardCount: number
  onClose: () => void
  onOpenBackupSync?: () => void
}

type PublishState =
  | { status: 'idle' }
  | { status: 'publishing' }
  | { status: 'ready'; result: PublishShareCodeResult }
  | { status: 'error'; message: string }

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to legacy textarea copy fallback
    }
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', 'true')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.focus()
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

export function ShareDeckModal({
  deck,
  cardCount,
  onClose,
  onOpenBackupSync,
}: ShareDeckModalProps) {
  const { sheetRef, backdropRef, grabZoneProps } = useSheetDragDismiss({
    isOpen: true,
    onClose,
  })
  const [configInfo] = useState(() => getActiveFirebaseConfigInfo())
  const [cloudUser, setCloudUser] = useState<CloudUserSummary | null>(() =>
    getCurrentCloudUser(),
  )
  const [publishAttempt, setPublishAttempt] = useState(0)
  const [publishState, setPublishState] = useState<PublishState>(() =>
    getCurrentCloudUser() ? { status: 'publishing' } : { status: 'idle' },
  )
  const [copiedTarget, setCopiedTarget] = useState<'code' | 'link' | null>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  useEffect(() => {
    if (!configInfo.configured) return
    const unsubscribe = subscribeFirebaseAuth((user) => {
      setCloudUser(user)
    })
    return () => unsubscribe()
  }, [configInfo.configured])

  const signedInUid = configInfo.configured ? (cloudUser?.uid ?? null) : null

  useEffect(() => {
    if (!signedInUid) return
    let cancelled = false
    void publishDeckShareCode(deck.id)
      .then((result) => {
        if (cancelled) return
        setPublishState({ status: 'ready', result })
      })
      .catch((err) => {
        if (cancelled) return
        setPublishState({
          status: 'error',
          message: formatFirebaseSyncError(err),
        })
      })
    return () => {
      cancelled = true
    }
  }, [deck.id, signedInUid, publishAttempt])

  const handleCopy = async (kind: 'code' | 'link', text: string) => {
    const ok = await copyTextToClipboard(text)
    if (!ok) return
    setCopiedTarget(kind)
    window.setTimeout(() => {
      setCopiedTarget((prev) => (prev === kind ? null : prev))
    }, 2400)
  }

  const handleRetry = () => {
    setPublishState({ status: 'publishing' })
    setPublishAttempt((n) => n + 1)
  }

  return (
    <Portal>
      <div
        ref={backdropRef}
        className="modal-backdrop quiz-settings-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-deck-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose()
        }}
      >
      <div
        ref={sheetRef}
        className="card-stationery stationery-modal stationery-modal--sheet anim-pop-in"
        style={{ maxWidth: '500px' }}
      >
        {/* Fixed Header */}
        <div className="modal-header modal-sheet-grab-zone" {...grabZoneProps}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <span className="pill-caramel" style={{ padding: '6px 9px', flexShrink: 0 }}>
              <ShareIcon size={17} />
            </span>
            <div style={{ minWidth: 0 }}>
              <h2
                id="share-deck-title"
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 900,
                  fontSize: 'var(--text-xl)',
                  lineHeight: 1.2,
                }}
              >
                Share Deck Code
              </h2>
              <p
                style={{
                  margin: '2px 0 0',
                  fontSize: 'var(--text-xs)',
                  color: 'var(--ink-secondary)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {deck.title} · {cardCount} {cardCount === 1 ? 'card' : 'cards'}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="btn-icon--ghost"
            onClick={onClose}
            aria-label="Close Share Deck Code"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="modal-body">
        {!signedInUid ? (
          <section
            className="surface-panel"
            style={{
              padding: 'var(--space-4)',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-3)',
            }}
          >
            <p
              style={{
                margin: 0,
                fontSize: 'var(--text-sm)',
                color: 'var(--ink-primary)',
                lineHeight: 'var(--leading-relaxed)',
              }}
            >
              Sign in with Google inside <strong>Backup / Sync</strong> to
              generate a 6-character share code and link for{' '}
              <strong>{deck.title}</strong>.
            </p>
            <p
              style={{
                margin: 0,
                fontSize: 'var(--text-xs)',
                color: 'var(--ink-secondary)',
                lineHeight: 'var(--leading-relaxed)',
              }}
            >
              Your friends can clone a fresh copy with their own spaced
              repetition progress—no edits to your original deck.
            </p>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'flex-end',
                gap: 'var(--space-2)',
              }}
            >
              <button
                type="button"
                className="btn-ghost"
                onClick={onClose}
              >
                Cancel
              </button>
              {onOpenBackupSync && (
                <button
                  type="button"
                  className="btn-pudding"
                  onClick={() => {
                    onClose()
                    onOpenBackupSync()
                  }}
                >
                  <CloudSyncIcon size={17} />
                  <span>Open Backup / Sync</span>
                </button>
              )}
            </div>
          </section>
        ) : publishState.status === 'publishing' || publishState.status === 'idle' ? (
          <section
            className="surface-panel"
            style={{
              padding: 'var(--space-6)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 'var(--space-3)',
              textAlign: 'center',
            }}
          >
            <span className="pill-sky">Minting 6-character share code...</span>
            <p
              style={{
                margin: 0,
                fontSize: 'var(--text-xs)',
                color: 'var(--ink-secondary)',
                maxWidth: '34ch',
              }}
            >
              Packaging {cardCount} {cardCount === 1 ? 'card' : 'cards'} into a
              shareable stationery snapshot.
            </p>
          </section>
        ) : publishState.status === 'error' ? (
          <section
            className="surface-panel"
            style={{
              padding: 'var(--space-4)',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-3)',
            }}
          >
            <div
              className="pill-apricot"
              role="alert"
              style={{
                whiteSpace: 'normal',
                borderRadius: 'var(--radius-md)',
                padding: 'var(--space-3)',
                fontFamily: 'var(--font-body)',
                fontWeight: 600,
              }}
            >
              {publishState.message}
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 'var(--space-2)',
              }}
            >
              <button
                type="button"
                className="btn-stationery"
                onClick={onClose}
              >
                Close
              </button>
              <button
                type="button"
                className="btn-pudding"
                onClick={handleRetry}
              >
                <ResetIcon size={16} />
                <span>Try Again</span>
              </button>
            </div>
          </section>
        ) : (
          <section
            className="surface-panel"
            style={{
              padding: 'var(--space-4)',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-3)',
            }}
          >
            <div className="share-code-stage">
              <span
                style={{
                  fontFamily: 'var(--font-display)',
                  fontWeight: 800,
                  fontSize: 'var(--text-xs)',
                  color: 'var(--ink-secondary)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                }}
              >
                Deck Share Code
              </span>
              <div
                className="share-code-display"
                aria-label={`Share code ${publishState.result.code}`}
              >
                {publishState.result.code}
              </div>
            </div>

            <div className="share-url-preview" title="Direct share link">
              {publishState.result.shareUrl}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                gap: 'var(--space-2)',
              }}
            >
              <button
                type="button"
                className="btn-stationery"
                style={{ minHeight: '44px' }}
                onClick={() => void handleCopy('code', publishState.result.code)}
              >
                {copiedTarget === 'code' ? (
                  <>
                    <CheckIcon size={16} />
                    <span>Copied Code!</span>
                  </>
                ) : (
                  <>
                    <ShareIcon size={16} />
                    <span>Copy Code</span>
                  </>
                )}
              </button>

              <button
                type="button"
                className="btn-pudding"
                style={{ minHeight: '44px' }}
                onClick={() =>
                  void handleCopy('link', publishState.result.shareUrl)
                }
              >
                {copiedTarget === 'link' ? (
                  <>
                    <CheckIcon size={16} />
                    <span>Copied Link!</span>
                  </>
                ) : (
                  <>
                    <LinkIcon size={16} />
                    <span>Copy Share Link</span>
                  </>
                )}
              </button>
            </div>

            {publishState.result.omittedImages > 0 && (
              <div
                className="pill-caramel"
                style={{
                  whiteSpace: 'normal',
                  borderRadius: 'var(--radius-md)',
                  padding: 'var(--space-2) var(--space-3)',
                  fontFamily: 'var(--font-body)',
                  fontWeight: 600,
                }}
              >
                {publishState.result.omittedImages}{' '}
                {publishState.result.omittedImages === 1 ? 'image' : 'images'}{' '}
                over 400 KB omitted from the cloud snapshot to keep sharing fast.
              </div>
            )}

            <p
              style={{
                margin: 0,
                fontSize: 'var(--text-xs)',
                color: 'var(--ink-secondary)',
                lineHeight: 'var(--leading-relaxed)',
                textAlign: 'center',
              }}
            >
              Anyone with this code or link can save their own copy.
            </p>
          </section>
        )}
        </div>
      </div>
      </div>
    </Portal>
  )
}
