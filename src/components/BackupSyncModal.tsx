import { useEffect, useRef, useState } from 'react'
import {
  clearLastRedirectAuthError,
  clearPastedFirebaseConfig,
  downloadFullLibraryBackup,
  formatFirebaseSyncError,
  getActiveFirebaseConfigInfo,
  getLastRedirectAuthError,
  getLastSyncTimestamp,
  importLibraryFromJson,
  importSharedDeckByCode,
  isNativeCapacitorApp,
  normalizeShareCode,
  readStoredFirebaseConfig,
  savePastedFirebaseConfig,
  signInWithGoogle,
  signOutFromFirebase,
  subscribeFirebaseAuth,
  subscribeRedirectAuthError,
  syncLibraryWithFirestore,
  type CloudSyncSummary,
  type CloudUserSummary,
  type FirebaseConfigSummary,
} from '../platform'
import {
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  CloudSyncIcon,
  DownloadIcon,
  LinkIcon,
  ResetIcon,
  TrashIcon,
  UploadIcon,
} from '../assets/purin'

interface BackupSyncModalProps {
  deckCount: number
  conceptCount: number
  onClose: () => void
  onSyncStatusChange?: (signedIn: boolean) => void
  onOpenImportedDeck?: (deckId: string) => void
}

function formatSyncTime(ts: number | null): string {
  if (!ts) return 'Never synced'
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
  } catch {
    return 'Recently'
  }
}

export function BackupSyncModal({
  deckCount,
  conceptCount,
  onClose,
  onSyncStatusChange,
  onOpenImportedDeck,
}: BackupSyncModalProps) {
  const [configInfo, setConfigInfo] = useState<FirebaseConfigSummary>(() =>
    getActiveFirebaseConfigInfo(),
  )
  const [cloudUser, setCloudUser] = useState<CloudUserSummary | null>(null)
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(() =>
    getLastSyncTimestamp(),
  )

  // Shared Deck Code Import state
  const [shareCodeInput, setShareCodeInput] = useState('')
  const [cloningCode, setCloningCode] = useState(false)
  const [shareBanner, setShareBanner] = useState<{
    tone: 'matcha' | 'apricot' | 'sky'
    message: string
    importedDeckId?: string
  } | null>(null)

  // Local JSON Backup state
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [localBanner, setLocalBanner] = useState<{
    tone: 'matcha' | 'apricot' | 'sky'
    message: string
  } | null>(null)

  // Firebase Config & Sync state (manual JSON stays collapsed by default)
  const [showConfigEditor, setShowConfigEditor] = useState(false)
  const [configDraft, setConfigDraft] = useState<string>(() => {
    const existing = readStoredFirebaseConfig()
    return existing ? JSON.stringify(existing, null, 2) : ''
  })
  const [authBusy, setAuthBusy] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [cloudBanner, setCloudBanner] = useState<{
    tone: 'matcha' | 'apricot' | 'sky'
    message: string
  } | null>(() => {
    const redirectErr = getLastRedirectAuthError()
    return redirectErr ? { tone: 'apricot', message: redirectErr } : null
  })

  const fileInputRef = useRef<HTMLInputElement | null>(null)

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
    return subscribeRedirectAuthError((errorMessage) => {
      if (errorMessage) {
        setCloudBanner({ tone: 'apricot', message: errorMessage })
      }
    })
  }, [])

  useEffect(() => {
    if (!configInfo.configured) {
      return
    }
    const unsubscribe = subscribeFirebaseAuth((user) => {
      setCloudUser(user)
      if (user) {
        clearLastRedirectAuthError()
      }
      onSyncStatusChange?.(Boolean(user))
    })
    return () => unsubscribe()
  }, [
    configInfo.configured,
    configInfo.projectId,
    configInfo.source,
    onSyncStatusChange,
  ])

  const activeCloudUser = configInfo.configured ? cloudUser : null

  const handleCloneSharedCode = async () => {
    if (cloningCode) return
    const normalized = normalizeShareCode(shareCodeInput)
    if (!normalized) {
      setShareBanner({
        tone: 'apricot',
        message: 'Enter a 6-character share code or paste a Purin Study share link.',
      })
      return
    }

    setCloningCode(true)
    setShareBanner(null)
    try {
      const result = await importSharedDeckByCode(normalized)
      setShareCodeInput('')
      setShareBanner({
        tone: 'matcha',
        message: `Cloned "${result.deck.title}" (${result.importedConcepts} ${result.importedConcepts === 1 ? 'card' : 'cards'}) with fresh study progress.`,
        importedDeckId: result.deck.id,
      })
    } catch (err) {
      setShareBanner({
        tone: 'apricot',
        message: formatFirebaseSyncError(err),
      })
    } finally {
      setCloningCode(false)
    }
  }

  const handleExportLibrary = async () => {
    if (exporting) return
    setExporting(true)
    setLocalBanner(null)
    try {
      const res = await downloadFullLibraryBackup()
      setLocalBanner({
        tone: 'matcha',
        message: `Downloaded ${res.filename} (${res.deckCount} ${res.deckCount === 1 ? 'deck' : 'decks'}, ${res.conceptCount} ${res.conceptCount === 1 ? 'card' : 'cards'}).`,
      })
    } catch (err) {
      setLocalBanner({
        tone: 'apricot',
        message:
          err instanceof Error ? err.message : 'Could not export backup file.',
      })
    } finally {
      setExporting(false)
    }
  }

  const handleImportFile = async (file: File | null) => {
    if (!file || importing) return
    setImporting(true)
    setLocalBanner(null)
    try {
      const text = await file.text()
      const res = await importLibraryFromJson(text)
      setLocalBanner({
        tone: 'matcha',
        message: `Imported ${res.importedDecks} ${res.importedDecks === 1 ? 'deck' : 'decks'} and ${res.importedConcepts} ${res.importedConcepts === 1 ? 'card' : 'cards'} with safe new IDs.`,
      })
    } catch (err) {
      setLocalBanner({
        tone: 'apricot',
        message:
          err instanceof Error ? err.message : 'Could not import JSON backup.',
      })
    } finally {
      setImporting(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleSaveFirebaseConfig = async () => {
    setCloudBanner(null)
    try {
      const next = await savePastedFirebaseConfig(configDraft)
      setConfigInfo(next)
      setShowConfigEditor(false)
      setCloudBanner({
        tone: 'matcha',
        message: `Custom Firebase project "${next.projectId}" saved on this device. Sign in with Google to start syncing.`,
      })
    } catch (err) {
      setCloudBanner({
        tone: 'apricot',
        message:
          err instanceof Error ? err.message : 'Invalid Firebase config JSON.',
      })
    }
  }

  const handleClearFirebaseConfig = async () => {
    setCloudBanner(null)
    try {
      if (cloudUser) {
        await signOutFromFirebase()
      }
      const next = await clearPastedFirebaseConfig()
      setConfigInfo(next)
      setConfigDraft('')
      setCloudUser(null)
      onSyncStatusChange?.(false)
      setCloudBanner({
        tone: 'sky',
        message: next.hasEnvDefault
          ? 'Removed custom override and restored default cloud configuration.'
          : 'Removed custom Firebase config from this device.',
      })
    } catch (err) {
      setCloudBanner({
        tone: 'apricot',
        message: formatFirebaseSyncError(err),
      })
    }
  }

  const runSync = async (uid?: string) => {
    setSyncing(true)
    setCloudBanner(null)
    try {
      const summary: CloudSyncSummary = await syncLibraryWithFirestore(uid)
      setLastSyncAt(summary.syncedAt)
      const totalChanges =
        summary.pushedDecks +
        summary.pulledDecks +
        summary.pushedConcepts +
        summary.pulledConcepts
      const imageNote =
        summary.omittedLargeImages > 0
          ? ` (${summary.omittedLargeImages} image${summary.omittedLargeImages === 1 ? '' : 's'} >500 KB kept local-only.)`
          : ''
      setCloudBanner({
        tone: 'matcha',
        message:
          totalChanges === 0
            ? `Everything is already up to date with Firestore.${imageNote}`
            : `Synced! Pushed ${summary.pushedDecks} deck(s) / ${summary.pushedConcepts} card(s), pulled ${summary.pulledDecks} deck(s) / ${summary.pulledConcepts} card(s).${imageNote}`,
      })
    } catch (err) {
      setCloudBanner({
        tone: 'apricot',
        message: formatFirebaseSyncError(err),
      })
    } finally {
      setSyncing(false)
    }
  }

  const handleGoogleSignIn = () => {
    if (authBusy) return
    // Invoke signInWithGoogle() immediately on the synchronous click tick before
    // updating React state so iOS Safari preserves user-gesture popup activation.
    const signInPromise = signInWithGoogle()
    setAuthBusy(true)
    setCloudBanner(null)
    void signInPromise
      .then((outcome) => {
        if (outcome.status === 'cancelled') {
          return
        }
        if (outcome.status === 'redirecting') {
          setCloudBanner({
            tone: outcome.fallbackReason === 'popup-blocked' ? 'apricot' : 'sky',
            message:
              outcome.fallbackReason === 'popup-blocked'
                ? 'Popup was blocked (auth/popup-blocked) — redirecting to Google sign-in. Tip: tap "Allow" if Safari prompts to open a popup.'
                : 'Redirecting to Google sign-in...',
          })
          return
        }
        setCloudUser(outcome.user)
        onSyncStatusChange?.(true)
        // Trigger non-blocking initial background sync right after sign-in
        void runSync(outcome.user.uid)
      })
      .catch((err) => {
        setCloudBanner({
          tone: 'apricot',
          message: formatFirebaseSyncError(err),
        })
      })
      .finally(() => {
        setAuthBusy(false)
      })
  }

  const handleSignOut = async () => {
    if (authBusy) return
    setAuthBusy(true)
    setCloudBanner(null)
    try {
      await signOutFromFirebase()
      setCloudUser(null)
      onSyncStatusChange?.(false)
      setCloudBanner({
        tone: 'sky',
        message: 'Signed out. Your local decks remain saved in IndexedDB.',
      })
    } catch (err) {
      setCloudBanner({
        tone: 'apricot',
        message: formatFirebaseSyncError(err),
      })
    } finally {
      setAuthBusy(false)
    }
  }

  return (
    <div
      className="modal-backdrop quiz-settings-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-sync-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="card-stationery feynman-modal-sheet anim-pop-in"
        style={{ maxWidth: '560px' }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-2)',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
            <span className="pill-caramel" style={{ padding: '6px 9px' }}>
              <CloudSyncIcon size={17} />
            </span>
            <div>
              <h2
                id="backup-sync-title"
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 900,
                  fontSize: 'var(--text-xl)',
                  lineHeight: 1.2,
                }}
              >
                Backup, Share &amp; Sync
              </h2>
              <p
                style={{
                  margin: '2px 0 0',
                  fontSize: 'var(--text-xs)',
                  color: 'var(--ink-secondary)',
                }}
              >
                Clone shared deck codes, export JSON, or sync with Google
              </p>
            </div>
          </div>

          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="Close Backup & Sync"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Section 1: Import Shared Deck Code (Usable Signed-In or Signed-Out) */}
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
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 'var(--space-2)',
            }}
          >
            <h3
              style={{
                margin: 0,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-base)',
              }}
            >
              <LinkIcon size={16} />
              <span>Import Shared Deck Code</span>
            </h3>
            <span className="pill-caramel">6-char code</span>
          </div>

          <p
            style={{
              margin: 0,
              fontSize: 'var(--text-xs)',
              color: 'var(--ink-secondary)',
              lineHeight: 'var(--leading-relaxed)',
            }}
          >
            Paste a friend&apos;s 6-character deck code (or full share link) to
            clone a fresh copy into your desk with reset study scheduling.
          </p>

          <form
            onSubmit={(event) => {
              event.preventDefault()
              void handleCloneSharedCode()
            }}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'stretch',
              gap: 'var(--space-2)',
            }}
          >
            <input
              type="text"
              className="input-stationery share-code-input"
              style={{ flex: '1 1 200px', minHeight: '44px' }}
              value={shareCodeInput}
              onChange={(e) => setShareCodeInput(e.target.value)}
              placeholder="e.g. PUR74K or paste share link"
              aria-label="Shared deck code"
              autoComplete="off"
              spellCheck={false}
              disabled={cloningCode}
            />
            <button
              type="submit"
              className="btn-pudding"
              style={{ minHeight: '44px', padding: '0 var(--space-4)' }}
              disabled={cloningCode || !shareCodeInput.trim()}
            >
              <DownloadIcon size={16} />
              <span>{cloningCode ? 'Cloning...' : 'Clone Deck'}</span>
            </button>
          </form>

          {!configInfo.configured && (
            <p
              style={{
                margin: 0,
                fontSize: '0.72rem',
                color: 'var(--ink-muted)',
              }}
            >
              Requires Firebase configuration (set <code>VITE_FIREBASE_*</code>{' '}
              or expand Advanced settings below).
            </p>
          )}

          {shareBanner && (
            <div
              className={
                shareBanner.tone === 'matcha'
                  ? 'pill-matcha'
                  : shareBanner.tone === 'apricot'
                    ? 'pill-apricot'
                    : 'pill-sky'
              }
              role="status"
              style={{
                whiteSpace: 'normal',
                borderRadius: 'var(--radius-md)',
                padding: 'var(--space-2) var(--space-3)',
                fontFamily: 'var(--font-body)',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 'var(--space-2)',
              }}
            >
              <span>{shareBanner.message}</span>
              {shareBanner.importedDeckId && onOpenImportedDeck && (
                <button
                  type="button"
                  className="btn-stationery"
                  style={{ minHeight: '32px', padding: '0 var(--space-3)', fontSize: 'var(--text-xs)' }}
                  onClick={() => onOpenImportedDeck(shareBanner.importedDeckId!)}
                >
                  Open Deck
                </button>
              )}
            </div>
          )}
        </section>

        {/* Section 2: 100% Offline JSON Deck & Library Export / Import */}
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
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 'var(--space-2)',
            }}
          >
            <h3
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-base)',
              }}
            >
              Local JSON Backup
            </h3>
            <span className="pill-caramel">
              {deckCount} {deckCount === 1 ? 'deck' : 'decks'} · {conceptCount}{' '}
              {conceptCount === 1 ? 'card' : 'cards'}
            </span>
          </div>

          <p
            style={{
              margin: 0,
              fontSize: 'var(--text-xs)',
              color: 'var(--ink-secondary)',
              lineHeight: 'var(--leading-relaxed)',
            }}
          >
            Export your entire library with card formats, distractors, images,
            and FSRS memory states into a portable <code>.json</code> file.
            Imports remap IDs safely so existing decks are never overwritten.
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 'var(--space-2)',
            }}
          >
            <button
              type="button"
              className="btn-pudding"
              style={{ minHeight: '44px' }}
              disabled={exporting || deckCount === 0}
              onClick={() => void handleExportLibrary()}
            >
              <DownloadIcon size={17} />
              <span>{exporting ? 'Exporting...' : 'Export Library (.json)'}</span>
            </button>

            <button
              type="button"
              className="btn-stationery"
              style={{ minHeight: '44px' }}
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
            >
              <UploadIcon size={17} />
              <span>{importing ? 'Importing...' : 'Import Backup (.json)'}</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={(e) => void handleImportFile(e.target.files?.[0] ?? null)}
            />
          </div>

          {localBanner && (
            <div
              className={
                localBanner.tone === 'matcha'
                  ? 'pill-matcha'
                  : localBanner.tone === 'apricot'
                    ? 'pill-apricot'
                    : 'pill-sky'
              }
              role="status"
              style={{
                whiteSpace: 'normal',
                borderRadius: 'var(--radius-md)',
                padding: 'var(--space-2) var(--space-3)',
                fontFamily: 'var(--font-body)',
                fontWeight: 600,
              }}
            >
              {localBanner.message}
            </div>
          )}
        </section>

        {/* Section 3: Zero-Config Google Cloud Sync + Collapsible Advanced Config */}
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
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 'var(--space-2)',
            }}
          >
            <h3
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-base)',
              }}
            >
              Cloud Sync
            </h3>
            <span
              className={
                activeCloudUser
                  ? 'pill-matcha'
                  : configInfo.configured
                    ? 'pill-sky'
                    : 'pill-caramel'
              }
            >
              {activeCloudUser
                ? 'Signed In'
                : configInfo.configured
                  ? configInfo.source === 'env'
                    ? 'Ready'
                    : `Custom (${configInfo.projectId})`
                  : 'Local Only'}
            </span>
          </div>

          {!configInfo.configured ? (
            <p
              style={{
                margin: 0,
                fontSize: 'var(--text-xs)',
                color: 'var(--ink-secondary)',
                lineHeight: 'var(--leading-relaxed)',
              }}
            >
              Cloud sync is optional—Purin Study runs 100% locally in IndexedDB
              without an account. To enable Google sign-in and deck sharing on a
              self-hosted build, set <code>VITE_FIREBASE_*</code> variables or
              expand <strong>Advanced: Custom Firebase Config</strong> below.
            </p>
          ) : activeCloudUser ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-3)',
              }}
            >
              <div
                style={{
                  padding: 'var(--space-3)',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--surface-elevated)',
                  border: '1.5px solid var(--border-caramel)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 'var(--space-2)',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontWeight: 900,
                      fontSize: 'var(--text-sm)',
                    }}
                  >
                    {activeCloudUser.displayName || 'Google Account'}
                  </div>
                  <div
                    style={{
                      fontSize: 'var(--text-xs)',
                      color: 'var(--ink-secondary)',
                      fontFamily: 'var(--font-mono)',
                    }}
                  >
                    {activeCloudUser.email || activeCloudUser.uid}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  Last sync: {formatSyncTime(lastSyncAt)}
                </span>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 'var(--space-2)',
                }}
              >
                <button
                  type="button"
                  className="btn-stationery"
                  style={{ minHeight: '42px', padding: '0 var(--space-3)' }}
                  disabled={authBusy || syncing}
                  onClick={() => void handleSignOut()}
                >
                  <span>Sign Out</span>
                </button>

                <button
                  type="button"
                  className="btn-pudding"
                  style={{ flex: '1 1 180px', minHeight: '42px' }}
                  disabled={syncing || authBusy}
                  onClick={() => void runSync(activeCloudUser.uid)}
                >
                  <ResetIcon size={16} />
                  <span>{syncing ? 'Syncing with Firestore...' : 'Sync Now'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-2)',
              }}
            >
              <p
                style={{
                  margin: 0,
                  fontSize: 'var(--text-xs)',
                  color: 'var(--ink-secondary)',
                  lineHeight: 'var(--leading-relaxed)',
                }}
              >
                {isNativeCapacitorApp()
                  ? 'Unsigned native builds may block Google OAuth popups inside the WebView. If sign-in is blocked, use a 6-character Share Code or Local .json Backup above.'
                  : 'Sign in with Google to sync your decks across devices and create 6-character share codes for friends. If Safari prompts to open a popup, tap '}
                {!isNativeCapacitorApp() && <strong>Allow</strong>}
                {!isNativeCapacitorApp() && '.'}
              </p>
              <button
                type="button"
                className="btn-pudding"
                style={{ width: '100%' }}
                disabled={authBusy}
                onClick={handleGoogleSignIn}
              >
                <CloudSyncIcon size={17} />
                <span>{authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>
            </div>
          )}

          {cloudBanner && (
            <div
              className={
                cloudBanner.tone === 'matcha'
                  ? 'pill-matcha'
                  : cloudBanner.tone === 'apricot'
                    ? 'pill-apricot'
                    : 'pill-sky'
              }
              role="status"
              style={{
                whiteSpace: 'normal',
                borderRadius: 'var(--radius-md)',
                padding: 'var(--space-2) var(--space-3)',
                fontFamily: 'var(--font-body)',
                fontWeight: 600,
              }}
            >
              {cloudBanner.message}
            </div>
          )}

          {/* Collapsed Advanced: Custom Firebase Config Toggle */}
          <button
            type="button"
            className="btn-advanced-toggle"
            aria-expanded={showConfigEditor}
            onClick={() => setShowConfigEditor((v) => !v)}
          >
            <span>Advanced: Custom Firebase Config</span>
            <ChevronDownIcon size={16} />
          </button>

          {showConfigEditor && (
            <div
              className="anim-pop-in"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-2)',
              }}
            >
              <p
                style={{
                  margin: 0,
                  fontSize: '0.72rem',
                  color: 'var(--ink-secondary)',
                  lineHeight: 'var(--leading-snug)',
                }}
              >
                {configInfo.source === 'env'
                  ? `Using built-in environment config (${configInfo.projectId}). Paste JSON below only if you want to override it with your own Firebase project.`
                  : configInfo.source === 'localStorage'
                    ? `Using custom Firebase config (${configInfo.projectId}) saved on this device.`
                    : 'Paste your Firebase Web App JSON config to connect your own Firestore project.'}
              </p>
              <textarea
                className="textarea-stationery"
                style={{
                  minHeight: '112px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 'var(--text-xs)',
                }}
                value={configDraft}
                onChange={(e) => setConfigDraft(e.target.value)}
                spellCheck={false}
                placeholder={`{\n  "apiKey": "...",\n  "authDomain": "your-app.firebaseapp.com",\n  "projectId": "your-app",\n  "appId": "1:...:web:..."\n}`}
                aria-label="Custom Firebase Web Config JSON"
              />
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 'var(--space-2)',
                }}
              >
                <button
                  type="button"
                  className="btn-stationery"
                  style={{ minHeight: '38px', padding: '0 var(--space-3)' }}
                  disabled={configInfo.source !== 'localStorage' && !configDraft}
                  onClick={() => void handleClearFirebaseConfig()}
                >
                  <TrashIcon size={14} />
                  <span>
                    {configInfo.hasEnvDefault
                      ? 'Use Default Config'
                      : 'Clear Saved Config'}
                  </span>
                </button>
                <button
                  type="button"
                  className="btn-pudding"
                  style={{ minHeight: '38px', padding: '0 var(--space-4)' }}
                  disabled={!configDraft.trim()}
                  onClick={() => void handleSaveFirebaseConfig()}
                >
                  <CheckIcon size={15} />
                  <span>Save Config</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
