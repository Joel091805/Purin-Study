import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  clearApiKey,
  formatGeminiError,
  FREE_TIER_MODELS,
  getDailyRpdUsage,
  getStoredApiKey,
  saveApiKey,
  validateGeminiApiKey,
  type DailyRpdUsage,
} from '../ai'
import {
  clearLastRedirectAuthError,
  clearPastedFirebaseConfig,
  downloadFullLibraryBackup,
  formatFirebaseSyncError,
  getActiveFirebaseConfigInfo,
  getCurrentCloudUser,
  getLastRedirectAuthError,
  getLastSyncState,
  getStoragePersistenceStatus,
  importLibraryFromJson,
  importSharedDeckByCode,
  isNativeCapacitorApp,
  normalizeShareCode,
  readStoredFirebaseConfig,
  requestPersistentStorage,
  savePastedFirebaseConfig,
  signInWithGoogle,
  signOutCloudUser,
  subscribeFirebaseAuth,
  subscribeRedirectAuthError,
  subscribeSyncStatus,
  syncLibraryWithFirestore,
  triggerHaptic,
  useSheetDragDismiss,
  type CloudSyncSummary,
  type CloudUserSummary,
  type FirebaseConfigSummary,
  type StoragePersistenceInfo,
  type ThemeMode,
} from '../platform'
import {
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  CloudSyncIcon,
  DownloadIcon,
  LinkIcon,
  MoonIcon,
  ResetIcon,
  SettingsIcon,
  SparklesIcon,
  SunIcon,
  TrashIcon,
  UploadIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from '../assets/purin'
import { Portal } from './Portal'

export type SettingsDrawerTab = 'share' | 'cloud' | 'ai'

interface SettingsDrawerModalProps {
  initialTab?: SettingsDrawerTab
  deckCount: number
  conceptCount: number
  theme: ThemeMode
  muted: boolean
  onToggleTheme: () => void
  onToggleMute: () => void
  onClose: () => void
  onSyncStatusChange?: (signedIn: boolean) => void
  onKeyStatusChange?: (hasKey: boolean) => void
  onOpenImportedDeck?: (deckId: string) => void
}

const DRAWER_TABS: ReadonlyArray<{ id: SettingsDrawerTab; label: string }> = [
  { id: 'share', label: 'Share & Backup' },
  { id: 'cloud', label: 'Cloud Sync' },
  { id: 'ai', label: 'AI Key' },
]

function formatSyncTime(ts: number | null | undefined): string {
  if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) {
    return 'Never synced'
  }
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

function getCloudAccountInitial(user: CloudUserSummary): string {
  const source = user.displayName?.trim() || user.email?.trim() || 'P'
  return source.charAt(0).toUpperCase()
}

function isSameCloudUser(
  a: CloudUserSummary | null,
  b: CloudUserSummary | null,
): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return (
    a.uid === b.uid &&
    a.displayName === b.displayName &&
    a.email === b.email &&
    a.photoURL === b.photoURL
  )
}

export function SettingsDrawerModal({
  initialTab = 'share',
  deckCount,
  conceptCount,
  theme,
  muted,
  onToggleTheme,
  onToggleMute,
  onClose,
  onSyncStatusChange,
  onKeyStatusChange,
  onOpenImportedDeck,
}: SettingsDrawerModalProps) {
  const { sheetRef, backdropRef, grabZoneProps } = useSheetDragDismiss({
    isOpen: true,
    onClose,
  })
  const [tabOverride, setTabOverride] = useState<{
    forInitialTab: SettingsDrawerTab
    tab: SettingsDrawerTab
  } | null>(null)
  const activeTab: SettingsDrawerTab =
    tabOverride && tabOverride.forInitialTab === initialTab
      ? tabOverride.tab
      : initialTab

  // Firebase Config & Auth state
  const [configInfo, setConfigInfo] = useState<FirebaseConfigSummary>(() =>
    getActiveFirebaseConfigInfo(),
  )
  const [cloudUser, setCloudUser] = useState<CloudUserSummary | null>(() =>
    getActiveFirebaseConfigInfo().configured ? getCurrentCloudUser() : null,
  )
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null)
  const syncState = useSyncExternalStore(
    subscribeSyncStatus,
    getLastSyncState,
    getLastSyncState,
  )
  const lastSyncAt = syncState.lastSyncedAt

  // Share & Backup state
  const [shareCodeInput, setShareCodeInput] = useState('')
  const [cloningCode, setCloningCode] = useState(false)
  const [shareBanner, setShareBanner] = useState<{
    tone: 'matcha' | 'apricot' | 'sky'
    message: string
    importedDeckId?: string
  } | null>(null)
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [localBanner, setLocalBanner] = useState<{
    tone: 'matcha' | 'apricot' | 'sky'
    message: string
  } | null>(null)
  const [storageHealth, setStorageHealth] =
    useState<StoragePersistenceInfo | null>(null)
  const [pinningStorage, setPinningStorage] = useState(false)

  // Cloud Sync state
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

  // AI Key state
  const [apiKeyInput, setApiKeyInput] = useState<string>(() => getStoredApiKey())
  const [showKey, setShowKey] = useState(false)
  const [validating, setValidating] = useState(false)
  const [aiBanner, setAiBanner] = useState<{
    tone: 'matcha' | 'apricot' | 'sky'
    message: string
  } | null>(null)
  const [rpdUsage, setRpdUsage] = useState<DailyRpdUsage>(() =>
    getDailyRpdUsage(),
  )

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const onCloseRef = useRef(onClose)
  const onSyncStatusChangeRef = useRef(onSyncStatusChange)
  const savedKeyPresent = getStoredApiKey().length > 0

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    onSyncStatusChangeRef.current = onSyncStatusChange
  }, [onSyncStatusChange])

  useEffect(() => {
    let cancelled = false
    void getStoragePersistenceStatus().then((info) => {
      if (!cancelled) {
        setStorageHealth(info)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    return subscribeRedirectAuthError((errorMessage) => {
      if (errorMessage) {
        setCloudBanner({ tone: 'apricot', message: errorMessage })
      }
    })
  }, [])

  useEffect(() => {
    if (!configInfo.configured) return
    const unsubscribe = subscribeFirebaseAuth((user) => {
      setCloudUser((prev) => (isSameCloudUser(prev, user) ? prev : user))
      if (user) {
        clearLastRedirectAuthError()
      }
      onSyncStatusChangeRef.current?.(Boolean(user))
    })
    return () => unsubscribe()
  }, [configInfo.configured, configInfo.projectId, configInfo.source])

  const activeCloudUser = configInfo.configured ? cloudUser : null
  const isSyncing = syncing || syncState.status === 'syncing'

  const handleSelectTab = (tab: SettingsDrawerTab) => {
    triggerHaptic('light')
    setTabOverride({ forInitialTab: initialTab, tab })
    if (tab === 'ai') {
      setRpdUsage(getDailyRpdUsage())
    }
  }

  // --- Share & Backup handlers ---
  const handleCloneSharedCode = async () => {
    if (cloningCode) return
    const normalized = normalizeShareCode(shareCodeInput)
    if (!normalized) {
      setShareBanner({
        tone: 'apricot',
        message: 'Enter a 6-character code or paste a Purin Study share link.',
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
        message: `Cloned "${result.deck.title}" (${result.importedConcepts} ${result.importedConcepts === 1 ? 'card' : 'cards'}).`,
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
        message: `Imported ${res.importedDecks} ${res.importedDecks === 1 ? 'deck' : 'decks'} and ${res.importedConcepts} ${res.importedConcepts === 1 ? 'card' : 'cards'}.`,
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

  const handlePinStorage = async () => {
    if (pinningStorage) return
    setPinningStorage(true)
    try {
      await requestPersistentStorage()
      const refreshed = await getStoragePersistenceStatus()
      setStorageHealth(refreshed)
    } finally {
      setPinningStorage(false)
    }
  }

  // --- Cloud Sync handlers ---
  const handleSaveFirebaseConfig = async () => {
    setCloudBanner(null)
    try {
      const next = await savePastedFirebaseConfig(configDraft)
      setConfigInfo(next)
      setShowConfigEditor(false)
      setCloudBanner({
        tone: 'matcha',
        message: `Custom Firebase project "${next.projectId}" saved. Sign in with Google to sync.`,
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
        await signOutCloudUser()
      }
      const next = await clearPastedFirebaseConfig()
      setConfigInfo(next)
      setConfigDraft('')
      setCloudUser(null)
      onSyncStatusChange?.(false)
      setCloudBanner({
        tone: 'sky',
        message: next.hasEnvDefault
          ? 'Restored default cloud configuration.'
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
      const totalChanges =
        summary.pushedDecks +
        summary.pulledDecks +
        summary.pushedConcepts +
        summary.pulledConcepts
      const imageNote =
        summary.omittedLargeImages > 0
          ? ` (${summary.omittedLargeImages} large image${summary.omittedLargeImages === 1 ? '' : 's'} kept local.)`
          : ''
      setCloudBanner({
        tone: 'matcha',
        message:
          totalChanges === 0
            ? `Everything is up to date.${imageNote}`
            : `Synced ${summary.pushedDecks + summary.pulledDecks} deck(s) and ${summary.pushedConcepts + summary.pulledConcepts} card(s).${imageNote}`,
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
    // Invoke synchronously on click tick so iOS Safari preserves popup gesture
    const signInPromise = signInWithGoogle()
    setAuthBusy(true)
    setCloudBanner(null)
    void signInPromise
      .then((outcome) => {
        if (outcome.status === 'cancelled') return
        if (outcome.status === 'redirecting') {
          setCloudBanner({
            tone: outcome.fallbackReason === 'popup-blocked' ? 'apricot' : 'sky',
            message:
              outcome.fallbackReason === 'popup-blocked'
                ? 'Popup blocked — redirecting to Google sign-in. Tap "Allow" if Safari prompts.'
                : 'Redirecting to Google sign-in...',
          })
          return
        }
        setCloudUser(outcome.user)
        onSyncStatusChange?.(true)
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
      await signOutCloudUser()
      setCloudUser(null)
      onSyncStatusChange?.(false)
      setCloudBanner({
        tone: 'sky',
        message: 'Signed out. Your decks stay saved on this device.',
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

  // --- AI Key handlers ---
  const handleValidateAndSaveKey = async () => {
    const trimmed = apiKeyInput.trim()
    if (!trimmed) {
      setAiBanner({
        tone: 'apricot',
        message: 'Paste your Google AI Studio API key first.',
      })
      return
    }

    setValidating(true)
    setAiBanner(null)
    try {
      const result = await validateGeminiApiKey(trimmed)
      setRpdUsage(getDailyRpdUsage())
      if (result.ok) {
        saveApiKey(trimmed)
        onKeyStatusChange?.(true)
        setAiBanner({
          tone: 'matcha',
          message: 'Key verified and saved!',
        })
      } else if (result.offline) {
        saveApiKey(trimmed)
        onKeyStatusChange?.(true)
        setAiBanner({
          tone: 'sky',
          message: result.message,
        })
      } else {
        setAiBanner({
          tone: 'apricot',
          message: formatGeminiError(result.message),
        })
      }
    } catch (err) {
      setAiBanner({
        tone: 'apricot',
        message: formatGeminiError(err),
      })
    } finally {
      setValidating(false)
    }
  }

  const handleClearKey = () => {
    clearApiKey()
    setApiKeyInput('')
    onKeyStatusChange?.(false)
    setAiBanner({
      tone: 'sky',
      message: 'API key removed from this device.',
    })
  }

  return (
    <Portal>
      <div
        ref={backdropRef}
        className="modal-backdrop quiz-settings-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-drawer-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose()
        }}
      >
      <div
        ref={sheetRef}
        className="card-stationery stationery-modal stationery-modal--sheet anim-pop-in"
        style={{ maxWidth: '560px' }}
      >
        {/* Fixed Header */}
        <div className="modal-header modal-sheet-grab-zone" {...grabZoneProps}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
            <span className="pill-caramel" style={{ padding: '6px 9px' }}>
              <SettingsIcon size={17} />
            </span>
            <h2
              id="settings-drawer-title"
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-xl)',
                lineHeight: 1.2,
              }}
            >
              Settings &amp; Account
            </h2>
          </div>

          <button
            type="button"
            className="btn-icon--ghost"
            onClick={() => onClose()}
            aria-label="Close settings"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="modal-body">
          {/* Quick Preferences Row: Balanced 2-Line Theme & Sound Lockups */}
          <div className="settings-quick-prefs" role="group" aria-label="Quick preferences">
            <button
              type="button"
              className="settings-pref-tile"
              onClick={() => {
                triggerHaptic('light')
                onToggleTheme()
              }}
              aria-label={`Switch to ${theme === 'light' ? 'Night Desk' : 'Day Custard'} theme`}
            >
              <span className="settings-pref-leading">
                <span className="settings-pref-icon">
                  {theme === 'light' ? <SunIcon size={18} /> : <MoonIcon size={18} />}
                </span>
                <span className="settings-pref-text">
                  <span className="settings-pref-label">Theme</span>
                  <span className="settings-pref-value">
                    {theme === 'light' ? 'Day Custard' : 'Night Desk'}
                  </span>
                </span>
              </span>
            </button>

            <button
              type="button"
              className="settings-pref-tile"
              aria-pressed={!muted}
              onClick={() => onToggleMute()}
              aria-label={muted ? 'Turn on sound effects' : 'Mute sound effects'}
            >
              <span className="settings-pref-leading">
                <span className="settings-pref-icon">
                  {muted ? <VolumeOffIcon size={18} /> : <VolumeOnIcon size={18} />}
                </span>
                <span className="settings-pref-text">
                  <span className="settings-pref-label">Sound</span>
                  <span className="settings-pref-value">
                    {muted ? 'Muted' : 'Chimes On'}
                  </span>
                </span>
              </span>
            </button>
          </div>

          {/* Segmented Drawer Tabs */}
          <div
            className="folder-tabs settings-drawer-tabs"
            role="tablist"
            aria-label="Settings sections"
          >
            {DRAWER_TABS.map((tab) => {
              const isActive = activeTab === tab.id
              const showConnectedDot =
                (tab.id === 'cloud' && Boolean(activeCloudUser)) ||
                (tab.id === 'ai' && savedKeyPresent)
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className="tab-folder settings-drawer-tab"
                  data-active={isActive ? 'true' : 'false'}
                  onClick={() => handleSelectTab(tab.id)}
                >
                  <span>{tab.label}</span>
                  {showConnectedDot && (
                    <span
                      className="settings-tab-dot"
                      aria-hidden="true"
                    />
                  )}
                </button>
              )
            })}
          </div>

          {/* Tab 1: Share & Backup */}
          {activeTab === 'share' && (
            <div className="settings-tab-panel anim-pop-in">
              {/* Import Shared Deck Code */}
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
                    style={{ flex: '1 1 190px', minHeight: '44px' }}
                    value={shareCodeInput}
                    onChange={(e) => setShareCodeInput(e.target.value)}
                    placeholder="Paste code or share link"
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
                        style={{
                          minHeight: '32px',
                          padding: '0 var(--space-3)',
                          fontSize: 'var(--text-xs)',
                        }}
                        onClick={() => onOpenImportedDeck(shareBanner.importedDeckId!)}
                      >
                        Open Deck
                      </button>
                    )}
                  </div>
                )}
              </section>

              {/* Local JSON Backup */}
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

                <div className="backup-action-row">
                  <button
                    type="button"
                    className="btn-stationery"
                    disabled={exporting || deckCount === 0}
                    onClick={() => void handleExportLibrary()}
                  >
                    <DownloadIcon size={16} />
                    <span>{exporting ? 'Exporting...' : 'Export (.json)'}</span>
                  </button>

                  <button
                    type="button"
                    className="btn-stationery"
                    disabled={importing}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <UploadIcon size={16} />
                    <span>{importing ? 'Importing...' : 'Import (.json)'}</span>
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    style={{ display: 'none' }}
                    onChange={(e) =>
                      void handleImportFile(e.target.files?.[0] ?? null)
                    }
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

              {/* Offline Storage Protection Indicator */}
              {storageHealth && (
                <section
                  className="surface-panel storage-health-row"
                  aria-label="Offline storage status"
                >
                  {storageHealth.persisted || storageHealth.isStandalonePwa ? (
                    <>
                      <div className="storage-health-header">
                        <div className="storage-health-title-group">
                          <span className="storage-health-label">
                            Offline Storage
                          </span>
                          <span className="pill-matcha">Protected</span>
                        </div>
                      </div>
                      <p className="storage-health-caption">
                        Decks are pinned on this device.
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="storage-health-header">
                        <div className="storage-health-title-group">
                          <span className="storage-health-label">
                            Offline Storage
                          </span>
                          <span className="pill-caramel">Standard</span>
                        </div>
                        <button
                          type="button"
                          className="btn-ghost storage-health-pin-btn"
                          disabled={pinningStorage}
                          onClick={() => void handlePinStorage()}
                        >
                          {pinningStorage ? 'Pinning...' : 'Pin Storage'}
                        </button>
                      </div>
                      {storageHealth.isIosSafariTab && (
                        <p className="storage-health-caption">
                          Add to Home Screen in Safari to protect offline decks.
                        </p>
                      )}
                    </>
                  )}
                </section>
              )}
            </div>
          )}

          {/* Tab 2: Cloud Sync */}
          {activeTab === 'cloud' && (
            <div className="settings-tab-panel anim-pop-in">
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
                    <CloudSyncIcon size={17} />
                    <span>Google Cloud Sync</span>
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

                {configInfo.source === 'localStorage' && (
                  <div
                    className="pill-apricot"
                    role="status"
                    style={{
                      whiteSpace: 'normal',
                      borderRadius: 'var(--radius-md)',
                      padding: 'var(--space-2) var(--space-3)',
                      fontFamily: 'var(--font-body)',
                      fontSize: 'var(--text-xs)',
                      fontWeight: 600,
                    }}
                  >
                    Custom Firebase config override is active ({configInfo.projectId}). Clear it in Advanced settings below to use the default project.
                  </div>
                )}

                {!configInfo.configured ? (
                  <p
                    style={{
                      margin: 0,
                      fontSize: 'var(--text-xs)',
                      color: 'var(--ink-secondary)',
                      lineHeight: 'var(--leading-relaxed)',
                    }}
                  >
                    Add a custom Firebase config below to sync across devices.
                  </p>
                ) : activeCloudUser ? (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 'var(--space-3)',
                    }}
                  >
                    <div className="settings-account-card">
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 'var(--space-2)',
                          minWidth: 0,
                          flex: '1 1 180px',
                        }}
                      >
                        {activeCloudUser.photoURL?.trim() &&
                        failedAvatarUrl !== activeCloudUser.photoURL ? (
                          <img
                            className="account-avatar-img"
                            src={activeCloudUser.photoURL}
                            alt=""
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedAvatarUrl(activeCloudUser.photoURL ?? null)
                            }
                          />
                        ) : (
                          <span
                            className="account-avatar-fallback"
                            aria-hidden="true"
                          >
                            {getCloudAccountInitial(activeCloudUser)}
                          </span>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontFamily: 'var(--font-display)',
                              fontWeight: 900,
                              fontSize: 'var(--text-sm)',
                              color: 'var(--ink-primary)',
                              overflowWrap: 'anywhere',
                            }}
                          >
                            {activeCloudUser.displayName?.trim() || 'Google Account'}
                          </div>
                          <div
                            style={{
                              fontSize: 'var(--text-xs)',
                              color: 'var(--ink-secondary)',
                              fontFamily: 'var(--font-mono)',
                              overflowWrap: 'anywhere',
                            }}
                          >
                            {activeCloudUser.email?.trim() ||
                              activeCloudUser.uid ||
                              'Signed-in account'}
                          </div>
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontFamily: 'var(--font-mono)',
                          color: 'var(--ink-secondary)',
                          flexShrink: 0,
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
                        style={{ minHeight: '44px', padding: '0 var(--space-3)' }}
                        disabled={authBusy || isSyncing}
                        onClick={() => void handleSignOut()}
                      >
                        <span>Sign Out</span>
                      </button>

                      <button
                        type="button"
                        className="btn-pudding"
                        style={{ flex: '1 1 180px', minHeight: '44px' }}
                        disabled={isSyncing || authBusy}
                        onClick={() => void runSync(activeCloudUser.uid || undefined)}
                      >
                        <ResetIcon size={16} />
                        <span>{isSyncing ? 'Syncing...' : 'Sync Now'}</span>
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
                    {isNativeCapacitorApp() && (
                      <p
                        style={{
                          margin: 0,
                          fontSize: 'var(--text-xs)',
                          color: 'var(--ink-secondary)',
                          lineHeight: 'var(--leading-relaxed)',
                        }}
                      >
                        Use Share Code or .json backup if sign-in is unavailable.
                      </p>
                    )}
                    <button
                      type="button"
                      className="btn-pudding"
                      style={{ width: '100%' }}
                      disabled={authBusy}
                      onClick={() => handleGoogleSignIn()}
                    >
                      <CloudSyncIcon size={17} />
                      <span>
                        {authBusy ? 'Signing in...' : 'Sign in with Google'}
                      </span>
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
                        disabled={
                          configInfo.source !== 'localStorage' && !configDraft
                        }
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
          )}

          {/* Tab 3: AI Key */}
          {activeTab === 'ai' && (
            <div className="settings-tab-panel anim-pop-in">
              <section
                className="surface-panel"
                style={{
                  padding: 'var(--space-4)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--space-3)',
                }}
              >
                <div className="field-label" style={{ marginBottom: 0 }}>
                  <label
                    htmlFor="drawer-gemini-key-input"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <SparklesIcon size={15} />
                    <span>Google AI Studio Key</span>
                  </label>
                  <span className={savedKeyPresent ? 'pill-matcha' : 'pill-caramel'}>
                    {savedKeyPresent ? 'Key Saved' : 'Not Configured'}
                  </span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    gap: 'var(--space-2)',
                    alignItems: 'center',
                  }}
                >
                  <input
                    id="drawer-gemini-key-input"
                    type={showKey ? 'text' : 'password'}
                    className="input-stationery"
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 'var(--text-sm)',
                    }}
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder="AIzaSy..."
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <button
                    type="button"
                    className="btn-stationery"
                    style={{
                      minHeight: '44px',
                      padding: '0 var(--space-3)',
                      flexShrink: 0,
                    }}
                    onClick={() => setShowKey((prev) => !prev)}
                  >
                    {showKey ? 'Hide' : 'Show'}
                  </button>
                </div>

                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="ai-studio-link"
                >
                  Get a free key from Google AI Studio ↗
                </a>

                <p
                  style={{
                    margin: 0,
                    fontSize: 'var(--text-xs)',
                    color: 'var(--ink-secondary)',
                    lineHeight: 'var(--leading-relaxed)',
                  }}
                >
                  Tip: Restrict your key to HTTP referrer{' '}
                  <code style={{ fontFamily: 'var(--font-mono)' }}>
                    purin-study.vercel.app/*
                  </code>{' '}
                  in Google Cloud for extra protection.
                </p>

                {aiBanner && (
                  <div
                    className={
                      aiBanner.tone === 'matcha'
                        ? 'pill-matcha'
                        : aiBanner.tone === 'apricot'
                          ? 'pill-apricot'
                          : 'pill-sky'
                    }
                    style={{
                      whiteSpace: 'normal',
                      borderRadius: 'var(--radius-md)',
                      padding: 'var(--space-2) var(--space-3)',
                      fontFamily: 'var(--font-body)',
                      fontWeight: 600,
                    }}
                    role="status"
                  >
                    {aiBanner.message}
                  </div>
                )}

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
                    disabled={!savedKeyPresent && !apiKeyInput}
                    onClick={() => handleClearKey()}
                  >
                    <TrashIcon size={15} />
                    <span>Clear</span>
                  </button>

                  <button
                    type="button"
                    className="btn-pudding"
                    style={{ minHeight: '42px', padding: '0 var(--space-4)' }}
                    disabled={validating || !apiKeyInput.trim()}
                    onClick={() => void handleValidateAndSaveKey()}
                  >
                    <CheckIcon size={16} />
                    <span>{validating ? 'Validating...' : 'Validate & Save'}</span>
                  </button>
                </div>
              </section>

              {/* Daily Usage RPD Meters */}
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
                    gap: 'var(--space-2)',
                  }}
                >
                  <span
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontWeight: 900,
                      fontSize: 'var(--text-sm)',
                    }}
                  >
                    Daily Usage
                  </span>
                  <span
                    className="pill-caramel"
                    style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem' }}
                  >
                    {rpdUsage.date}
                  </span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 'var(--space-3)',
                  }}
                >
                  {FREE_TIER_MODELS.map((model) => {
                    const used = rpdUsage.counts[model.id] ?? 0
                    const pct = Math.min(
                      100,
                      Math.round((used / model.dailyFreeLimit) * 100),
                    )
                    return (
                      <div key={model.id} className="rpd-meter-row">
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'baseline',
                            justifyContent: 'space-between',
                            gap: 'var(--space-2)',
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontWeight: 600,
                                fontSize: 'var(--text-xs)',
                                color: 'var(--ink-primary)',
                              }}
                            >
                              {model.id}
                            </div>
                            <div
                              style={{
                                fontSize: '0.72rem',
                                color: 'var(--ink-secondary)',
                              }}
                            >
                              {model.role}
                            </div>
                          </div>
                          <span
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontWeight: 600,
                              fontSize: 'var(--text-xs)',
                              color:
                                pct >= 85
                                  ? 'var(--state-apricot)'
                                  : 'var(--ink-secondary)',
                              flexShrink: 0,
                            }}
                          >
                            {used} / {model.dailyFreeLimit}
                          </span>
                        </div>
                        <div
                          className="rpd-track"
                          role="progressbar"
                          aria-valuenow={used}
                          aria-valuemin={0}
                          aria-valuemax={model.dailyFreeLimit}
                          aria-label={`${model.id} daily requests`}
                        >
                          <div
                            className="rpd-fill"
                            data-warn={pct >= 85 ? 'true' : 'false'}
                            style={{ width: `${used > 0 ? Math.max(4, pct) : 0}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
      </div>
    </Portal>
  )
}
