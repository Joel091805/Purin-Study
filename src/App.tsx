import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  db,
  deduplicateSampleDeckIfNeeded,
  seedSampleDeckIfEmpty,
} from './db/dexie'
import type { Deck, TestMode } from './db/schema'
import { DEFAULT_TEST_MODE, sanitizeTestMode } from './engine/testModes'
import {
  applyTheme,
  cloneSharedDeckToDexie,
  completeFirebaseRedirectSignIn,
  fetchSharedDeckByCode,
  formatFirebaseSyncError,
  getActiveFirebaseConfigInfo,
  getCurrentCloudUser,
  getInitialTheme,
  getLastSyncState,
  isAudioMuted,
  isNativeCapacitorApp,
  loadQuizSettings,
  normalizeShareCode,
  requestPersistentStorage,
  saveQuizSettings,
  subscribeFirebaseAuth,
  subscribeSyncStatus,
  syncLibraryWithFirestore,
  toggleAudioMuted,
  triggerHaptic,
  type CloudUserSummary,
  type QuizSettings,
  type SharedDeckSnapshot,
  type ThemeMode,
} from './platform'
import { ActiveRecallStage } from './components/ActiveRecallStage'
import { AddCardsWorkspace, type AddCardTab } from './components/AddCardsWorkspace'
import { DailyReviewModal } from './components/DailyReviewModal'
import { DeckDetailView } from './components/DeckDetailView'
import { NewDeckModal } from './components/NewDeckModal'
import type { PolymorphicCardDraft } from './components/PolymorphicCardForm'
import { Portal } from './components/Portal'
import { PurinIntroSplash } from './components/PurinIntroSplash'
import {
  SettingsDrawerModal,
  type SettingsDrawerTab,
} from './components/SettingsDrawerModal'
import { StationeryBackdrop } from './components/StationeryBackdrop'
import { StudyHub } from './components/StudyHub'
import { StatsView } from './components/StatsView'
import { hasApiKey } from './ai'
import {
  CloseIcon,
  CloudSyncIcon,
  DecksIcon,
  DownloadIcon,
  MoonIcon,
  PlusIcon,
  PurinBrandMark,
  SettingsIcon,
  ShareIcon,
  StatsIcon,
  StudyIcon,
  SunIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from './assets/purin'

type ActiveTab = 'decks' | 'stats'

type DeepLinkImportState =
  | { status: 'loading'; code: string }
  | { status: 'ready'; code: string; snapshot: SharedDeckSnapshot; cloning?: boolean }
  | { status: 'error'; code: string; message: string }

type StudyOverlaySession =
  | {
      kind: 'deck'
      deckId: string
      testMode: TestMode
      focusConceptId?: string
      filterTag?: string
      sessionKey: number
    }
  | {
      kind: 'daily'
      conceptIds: string[]
      sessionTitle: string
      testMode: TestMode
      sessionKey: number
    }

const NAV_ITEMS: ReadonlyArray<{
  id: ActiveTab
  label: string
}> = [
  { id: 'decks', label: 'Decks' },
  { id: 'stats', label: 'Stats' },
]

function renderTabIcon(tab: ActiveTab, size = 18) {
  switch (tab) {
    case 'decks':
      return <DecksIcon size={size} />
    case 'stats':
      return <StatsIcon size={size} />
  }
}

function getAccountFirstName(user: CloudUserSummary): string {
  const trimmedName = user.displayName?.trim()
  if (trimmedName) {
    return trimmedName.split(/\s+/)[0]
  }
  const trimmedEmail = user.email?.trim()
  if (trimmedEmail) {
    return trimmedEmail.split('@')[0]
  }
  return 'Account'
}

function getAccountInitial(user: CloudUserSummary): string {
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

function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme())
  const [muted, setMuted] = useState<boolean>(() => isAudioMuted())
  const [quizSettings, setQuizSettings] = useState<QuizSettings>(() =>
    loadQuizSettings(),
  )
  const [activeTab, setActiveTab] = useState<ActiveTab>('decks')
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null)
  const [addCardsSession, setAddCardsSession] = useState<{
    deckId: string
    initialTab: AddCardTab
    initialDraft?: PolymorphicCardDraft
  } | null>(null)
  const [deckTestModes, setDeckTestModes] = useState<Record<string, TestMode>>(
    {},
  )
  const [studyOverlay, setStudyOverlay] = useState<StudyOverlaySession | null>(
    null,
  )
  const [seedReady, setSeedReady] = useState(false)
  const [settingsDrawerTab, setSettingsDrawerTab] =
    useState<SettingsDrawerTab | null>(null)
  const [aiKeySaved, setAiKeySaved] = useState<boolean>(() => hasApiKey())
  const [cloudUser, setCloudUser] = useState<CloudUserSummary | null>(() =>
    getCurrentCloudUser(),
  )
  const syncState = useSyncExternalStore(
    subscribeSyncStatus,
    getLastSyncState,
    getLastSyncState,
  )
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null)
  const cloudSignedIn = Boolean(cloudUser)
  const cloudUserUid = cloudUser?.uid ?? null
  const isNativeApp = isNativeCapacitorApp()
  const [dailyReviewPickerOpen, setDailyReviewPickerOpen] = useState(false)
  const [showNewDeckModal, setShowNewDeckModal] = useState(false)
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const [initialShareParam] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null
    try {
      return new URLSearchParams(window.location.search).get('deck')
    } catch {
      return null
    }
  })
  const [deepLinkImport, setDeepLinkImport] =
    useState<DeepLinkImportState | null>(() => {
      if (typeof window === 'undefined') return null
      try {
        const raw = new URLSearchParams(window.location.search).get('deck')
        if (!raw) return null
        const normalized = normalizeShareCode(raw)
        if (!normalized) {
          return {
            status: 'error',
            code: raw.trim().toUpperCase(),
            message:
              'That share link does not contain a valid 6-character deck code.',
          }
        }
        return { status: 'loading', code: normalized }
      } catch {
        return null
      }
    })

  // Sync theme to <html data-theme>, <meta name="theme-color">, and localStorage
  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  // Keep sidebar due counts fresh every minute
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now())
    }, 60_000)
    return () => window.clearInterval(id)
  }, [])

  // Tag document platform ('native' vs 'web') for Capacitor WebView styling/diagnostics
  useEffect(() => {
    try {
      document.documentElement.dataset.platform = isNativeCapacitorApp()
        ? 'native'
        : 'web'
    } catch {
      // Ignore read-only document errors
    }
  }, [])

  // Request durable IndexedDB storage, seed sample deck once, and clean up any duplicates on boot
  useEffect(() => {
    let mounted = true
    void requestPersistentStorage().catch(() => undefined)
    void seedSampleDeckIfEmpty()
      .then(() => deduplicateSampleDeckIfNeeded())
      .catch((err) => {
        console.warn('[PurinStudy] Sample deck boot init failed:', err)
      })
      .finally(() => {
        if (!mounted) return
        setSeedReady(true)
      })
    return () => {
      mounted = false
    }
  }, [])

  // Track online/offline connectivity
  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  // Optional non-blocking Firebase redirect completion + auth listener + boot sync
  useEffect(() => {
    let unsubscribe: (() => void) | undefined
    try {
      if (!getActiveFirebaseConfigInfo().configured) return
      if (!isNativeCapacitorApp()) {
        void completeFirebaseRedirectSignIn().catch(() => undefined)
      }
      let lastAutoSyncedUid: string | null = null
      unsubscribe = subscribeFirebaseAuth((user) => {
        setCloudUser((prev) => (isSameCloudUser(prev, user) ? prev : user))
        if (user && lastAutoSyncedUid !== user.uid) {
          lastAutoSyncedUid = user.uid
          if (typeof navigator === 'undefined' || navigator.onLine) {
            void syncLibraryWithFirestore(user.uid).catch(() => undefined)
          }
        } else if (!user) {
          lastAutoSyncedUid = null
        }
      })
    } catch (err) {
      console.warn('[PurinStudy] Cloud sync boot skipped:', err)
    }
    return () => {
      try {
        unsubscribe?.()
      } catch {
        // Ignore auth listener cleanup errors
      }
    }
  }, [])

  // Coalesced background sync on tab resume or returning online when signed in
  useEffect(() => {
    if (!cloudUserUid || isNativeApp) return
    const handleVisibilityResume = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncLibraryWithFirestore(cloudUserUid).catch(() => undefined)
      }
    }
    const handleReconnectSync = () => {
      void syncLibraryWithFirestore(cloudUserUid).catch(() => undefined)
    }
    document.addEventListener('visibilitychange', handleVisibilityResume)
    window.addEventListener('online', handleReconnectSync)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityResume)
      window.removeEventListener('online', handleReconnectSync)
    }
  }, [cloudUserUid, isNativeApp])

  // Detect ?deck=<CODE> deep-link on app load, clean URL via replaceState, and preview shared deck
  useEffect(() => {
    if (!initialShareParam) return
    try {
      const params = new URLSearchParams(window.location.search)
      if (params.has('deck')) {
        params.delete('deck')
        const remaining = params.toString()
        const cleanUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`
        window.history.replaceState(window.history.state, '', cleanUrl)
      }
    } catch {
      // Ignore history/URL API restrictions in standalone WebKit contexts
    }

    const code = normalizeShareCode(initialShareParam)
    if (!code) return

    let cancelled = false
    void fetchSharedDeckByCode(code)
      .then((snapshot) => {
        if (cancelled) return
        setDeepLinkImport({ status: 'ready', code: snapshot.code, snapshot })
      })
      .catch((err) => {
        if (cancelled) return
        setDeepLinkImport({
          status: 'error',
          code,
          message: formatFirebaseSyncError(err),
        })
      })

    return () => {
      cancelled = true
    }
  }, [initialShareParam])

  const decks = useLiveQuery(
    () => db.decks.orderBy('updatedAt').reverse().toArray(),
    [],
  )

  const allConcepts = useLiveQuery(() => db.concepts.toArray(), [])

  const reviewLogs = useLiveQuery(
    () => db.reviewLogs.orderBy('reviewedAt').reverse().toArray(),
    [],
  )

  const selectedDeck = useMemo(
    () => decks?.find((d) => d.id === selectedDeckId) ?? null,
    [decks, selectedDeckId],
  )

  const selectedDeckConcepts = useMemo(() => {
    if (!selectedDeck || !allConcepts) return []
    return allConcepts.filter((c) => c.deckId === selectedDeck.id)
  }, [allConcepts, selectedDeck])

  const { totalDue, dueByDeckId } = useMemo(() => {
    const map = new Map<string, number>()
    let dueSum = 0
    for (const c of allConcepts ?? []) {
      if (c.due <= nowMs) {
        dueSum++
        map.set(c.deckId, (map.get(c.deckId) ?? 0) + 1)
      }
    }
    return { totalDue: dueSum, dueByDeckId: map }
  }, [allConcepts, nowMs])

  const overlayTarget = useMemo<{
    key: string
    deck: Deck
    concepts: NonNullable<typeof allConcepts>
    testMode: TestMode
    focusConceptId?: string
  } | null>(() => {
    if (!studyOverlay || !decks || !allConcepts) return null

    if (studyOverlay.kind === 'deck') {
      const deck = decks.find((d) => d.id === studyOverlay.deckId)
      if (!deck) return null
      const deckConcepts = allConcepts.filter((c) => c.deckId === deck.id)
      const scopedConcepts = studyOverlay.filterTag
        ? deckConcepts.filter((c) =>
            (c.tags ?? []).some((t) => t.trim() === studyOverlay.filterTag),
          )
        : deckConcepts
      const sessionDeck: Deck = studyOverlay.filterTag
        ? { ...deck, title: `${deck.title} · ${studyOverlay.filterTag}` }
        : deck
      return {
        key: `deck_${deck.id}_${studyOverlay.filterTag ?? 'all'}_${studyOverlay.focusConceptId ?? 'none'}_${studyOverlay.sessionKey}`,
        deck: sessionDeck,
        concepts: scopedConcepts,
        testMode: studyOverlay.testMode,
        focusConceptId: studyOverlay.focusConceptId,
      }
    }

    // Scoped Daily Review across strictly selected due cards
    const conceptIdSet = new Set(studyOverlay.conceptIds)
    const dailyDeck: Deck = {
      id: 'deck_daily_review',
      title: studyOverlay.sessionTitle,
      subjectTag: 'Daily Review',
      colorAccent: '#F6C445',
      createdAt: 0,
      updatedAt: 0,
    }
    return {
      key: `daily_${studyOverlay.sessionKey}`,
      deck: dailyDeck,
      concepts: allConcepts.filter((c) => conceptIdSet.has(c.id)),
      testMode: studyOverlay.testMode,
    }
  }, [allConcepts, decks, studyOverlay])

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
  }, [])

  const handleToggleMute = useCallback(() => {
    triggerHaptic('light')
    setMuted(toggleAudioMuted())
  }, [])

  const handleCloseSettingsDrawer = useCallback(() => {
    setSettingsDrawerTab(null)
  }, [])

  const handleSyncStatusChange = useCallback((signedIn: boolean) => {
    const nextUser = signedIn ? getCurrentCloudUser() : null
    setCloudUser((prev) => (isSameCloudUser(prev, nextUser) ? prev : nextUser))
  }, [])

  const handleKeyStatusChange = useCallback((present: boolean) => {
    setAiKeySaved(present)
  }, [])

  const handleOpenImportedDeckFromOverlay = useCallback((deckId: string) => {
    setSettingsDrawerTab(null)
    setStudyOverlay(null)
    setActiveTab('decks')
    setSelectedDeckId(deckId)
  }, [])

  const handleOpenImportedDeckFromWorkspace = useCallback((deckId: string) => {
    setSettingsDrawerTab(null)
    setAddCardsSession(null)
    setActiveTab('decks')
    setSelectedDeckId(deckId)
  }, [])

  const handleUpdateQuizSettings = (next: QuizSettings) => {
    setQuizSettings(next)
    saveQuizSettings(next)
  }

  const handleSelectTab = (tab: ActiveTab) => {
    triggerHaptic('light')
    setAddCardsSession(null)
    setActiveTab(tab)
    if (tab === 'decks') {
      setSelectedDeckId(null)
    }
  }

  const handleLaunchDeckStudy = (
    deckId: string,
    testMode: TestMode = DEFAULT_TEST_MODE,
    focusConceptId?: string,
    filterTag?: string,
  ) => {
    triggerHaptic('medium')
    setStudyOverlay({
      kind: 'deck',
      deckId,
      testMode: sanitizeTestMode(testMode),
      focusConceptId,
      filterTag,
      sessionKey: Date.now(),
    })
  }

  const handleLaunchScopedDailyReview = (
    deckIds: string[],
    sessionTitle: string,
    testMode: TestMode = DEFAULT_TEST_MODE,
  ) => {
    const now = Date.now()
    const deckIdSet = new Set(deckIds)
    const dueConceptIds = (allConcepts ?? [])
      .filter((c) => deckIdSet.has(c.deckId) && c.due <= now)
      .map((c) => c.id)

    if (dueConceptIds.length === 0) return

    triggerHaptic('medium')
    setDailyReviewPickerOpen(false)
    setStudyOverlay({
      kind: 'daily',
      conceptIds: dueConceptIds,
      sessionTitle,
      testMode: sanitizeTestMode(testMode),
      sessionKey: now,
    })
  }

  const handleRequestDailyReview = (subjectFilter?: string) => {
    if (!decks || !allConcepts) return
    const now = Date.now()
    const freshDueMap = new Map<string, number>()
    for (const c of allConcepts) {
      if (c.due <= now) {
        freshDueMap.set(c.deckId, (freshDueMap.get(c.deckId) ?? 0) + 1)
      }
    }
    setNowMs(now)

    const dueDecks = decks.filter((d) => (freshDueMap.get(d.id) ?? 0) > 0)

    if (subjectFilter) {
      const subjectDueDecks = dueDecks.filter(
        (d) => d.subjectTag.trim() === subjectFilter,
      )
      if (subjectDueDecks.length > 0) {
        handleLaunchScopedDailyReview(
          subjectDueDecks.map((d) => d.id),
          `Daily Review · ${subjectFilter}`,
        )
      }
      return
    }

    if (dueDecks.length === 0) return

    if (dueDecks.length === 1) {
      const onlyDeck = dueDecks[0]
      handleLaunchScopedDailyReview([onlyDeck.id], onlyDeck.title)
      return
    }

    triggerHaptic('light')
    setDailyReviewPickerOpen(true)
  }

  const handleStatsStartStudy = () => {
    const now = Date.now()
    const hasDue = (allConcepts ?? []).some((c) => c.due <= now)
    if (hasDue) {
      handleRequestDailyReview()
      return
    }
    const firstNonEmptyDeck = decks?.find((d) =>
      (allConcepts ?? []).some((c) => c.deckId === d.id),
    )
    if (firstNonEmptyDeck) {
      handleLaunchDeckStudy(firstNonEmptyDeck.id)
      return
    }
    setActiveTab('decks')
    setSelectedDeckId(null)
  }

  const handleConfirmDeepLinkClone = async () => {
    if (
      !deepLinkImport ||
      deepLinkImport.status !== 'ready' ||
      deepLinkImport.cloning
    ) {
      return
    }
    const { snapshot, code } = deepLinkImport
    setDeepLinkImport({ status: 'ready', code, snapshot, cloning: true })
    try {
      const cloned = await cloneSharedDeckToDexie({
        title: snapshot.title,
        subjectTag: snapshot.subjectTag,
        colorAccent: snapshot.colorAccent,
        concepts: snapshot.concepts,
      })
      setDeepLinkImport(null)
      setAddCardsSession(null)
      setActiveTab('decks')
      setSelectedDeckId(cloned.deck.id)
    } catch (err) {
      setDeepLinkImport({
        status: 'error',
        code,
        message: formatFirebaseSyncError(err),
      })
    }
  }

  const isLoading = !seedReady || !decks || !allConcepts || !reviewLogs

  // Full-Screen Study Overlay (Single-Bar Distraction-Free Stage)
  if (overlayTarget) {
    return (
      <div className="bg-paper-grain purin-shell study-overlay-shell">
        <StationeryBackdrop />
        <ActiveRecallStage
          key={overlayTarget.key}
          deck={overlayTarget.deck}
          concepts={overlayTarget.concepts}
          allConcepts={allConcepts ?? undefined}
          initialTestMode={overlayTarget.testMode}
          focusConceptId={overlayTarget.focusConceptId}
          quizSettings={quizSettings}
          onUpdateQuizSettings={handleUpdateQuizSettings}
          onOpenAiSettings={() => setSettingsDrawerTab('ai')}
          muted={muted}
          onToggleMute={handleToggleMute}
          theme={theme}
          onToggleTheme={() =>
            setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
          }
          onClose={() => setStudyOverlay(null)}
        />
        {settingsDrawerTab && (
          <SettingsDrawerModal
            initialTab={settingsDrawerTab}
            deckCount={decks?.length ?? 0}
            conceptCount={allConcepts?.length ?? 0}
            theme={theme}
            muted={muted}
            onToggleTheme={handleToggleTheme}
            onToggleMute={handleToggleMute}
            onClose={handleCloseSettingsDrawer}
            onSyncStatusChange={handleSyncStatusChange}
            onKeyStatusChange={handleKeyStatusChange}
            onOpenImportedDeck={handleOpenImportedDeckFromOverlay}
          />
        )}
      </div>
    )
  }

  const renderAccountSyncPill = (placement: 'sidebar' | 'header') => {
    if (isNativeApp) {
      return (
        <button
          type="button"
          className={`btn-stationery account-sync-pill account-sync-pill--${placement}`}
          onClick={() => {
            triggerHaptic('light')
            setSettingsDrawerTab('share')
          }}
          aria-label="Open Backup & Share Codes"
          title="Backup & Share Codes"
        >
          <CloudSyncIcon size={16} />
          <span className="account-pill-text">Backup</span>
        </button>
      )
    }

    if (!cloudUser) {
      return (
        <button
          type="button"
          className={`btn-stationery account-sync-pill account-sync-pill--${placement}`}
          onClick={() => {
            triggerHaptic('light')
            setSettingsDrawerTab('cloud')
          }}
          aria-label="Sign in with Google to sync decks"
          title="Sign in with Google to sync across devices"
        >
          <CloudSyncIcon size={16} />
          {placement === 'header' ? (
            <>
              <span className="account-pill-label-full">Sign in</span>
              <span className="account-pill-label-compact">Sync</span>
            </>
          ) : (
            <span className="account-pill-text">Sign in</span>
          )}
        </button>
      )
    }

    const dotStatus: 'offline' | 'syncing' | 'synced' = !isOnline
      ? 'offline'
      : syncState.status === 'syncing'
        ? 'syncing'
        : 'synced'
    const statusLabel = !isOnline
      ? 'Offline'
      : syncState.status === 'syncing'
        ? 'Syncing'
        : 'Synced'
    const firstName = getAccountFirstName(cloudUser)
    const avatarInitial = getAccountInitial(cloudUser)
    const showAvatarImg =
      Boolean(cloudUser.photoURL) && failedAvatarUrl !== cloudUser.photoURL

    const avatarNode =
      showAvatarImg && cloudUser.photoURL ? (
        <img
          className="account-avatar-img"
          src={cloudUser.photoURL}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailedAvatarUrl(cloudUser.photoURL)}
        />
      ) : (
        <span className="account-avatar-fallback" aria-hidden="true">
          {avatarInitial}
        </span>
      )

    return (
      <button
        type="button"
        className={`btn-stationery account-sync-pill account-sync-pill--${placement} account-sync-pill--signed-in`}
        onClick={() => {
          triggerHaptic('light')
          setSettingsDrawerTab('cloud')
        }}
        aria-label={`Account: ${firstName} (${statusLabel}). Open Cloud Sync settings.`}
        title={`${cloudUser.displayName || cloudUser.email || 'Google Account'} · ${statusLabel}`}
      >
        {placement === 'sidebar' ? (
          <>
            <span className="account-pill-leading">
              {avatarNode}
              <span className="account-pill-name">{firstName}</span>
            </span>
            <span className="account-pill-status">
              <span className="account-pill-status-text">{statusLabel}</span>
              <span
                className="account-sync-dot"
                data-status={dotStatus}
                aria-hidden="true"
              />
            </span>
          </>
        ) : (
          <>
            {avatarNode}
            <span className="account-pill-status-text">{statusLabel}</span>
            <span
              className="account-sync-dot"
              data-status={dotStatus}
              aria-hidden="true"
            />
          </>
        )}
      </button>
    )
  }

  const hasAccountStatus = cloudSignedIn || aiKeySaved
  const settingsTooltip =
    cloudSignedIn && aiKeySaved
      ? 'Settings (Cloud Sync & AI Key active)'
      : cloudSignedIn
        ? 'Settings (Cloud Sync active)'
        : aiKeySaved
          ? 'Settings (AI Key configured)'
          : 'Settings, Backup & Account'

  return (
    <div className="bg-paper-grain purin-shell purin-shell--workspace">
      <StationeryBackdrop />

      {/* Desktop Persistent Left Sidebar (256px, visible >= 1024px) */}
      <aside className="purin-sidebar" aria-label="Workspace navigation">
        <div className="sidebar-brand-row">
          <button
            type="button"
            className="purin-brand-btn"
            onClick={() => handleSelectTab('decks')}
            aria-label="Purin Study home"
          >
            <PurinBrandMark size={34} />
            <span className="purin-brand-title">Purin Study</span>
          </button>
        </div>

        <nav className="sidebar-nav-group" aria-label="Primary navigation">
          <button
            type="button"
            className="sidebar-nav-item"
            data-active={activeTab === 'decks' && !selectedDeckId ? 'true' : 'false'}
            onClick={() => handleSelectTab('decks')}
          >
            <span className="sidebar-nav-item-label">
              <DecksIcon size={17} />
              <span>Home</span>
            </span>
          </button>

          <button
            type="button"
            className="sidebar-nav-item"
            disabled={totalDue === 0}
            title={
              totalDue === 0
                ? 'All caught up! No cards due right now.'
                : `Review ${totalDue} due ${totalDue === 1 ? 'card' : 'cards'}`
            }
            onClick={() => handleRequestDailyReview()}
          >
            <span className="sidebar-nav-item-label">
              <StudyIcon size={17} />
              <span>Daily Review</span>
            </span>
            {totalDue > 0 && (
              <span className="sidebar-due-pill">{totalDue}</span>
            )}
          </button>

          <button
            type="button"
            className="sidebar-nav-item"
            data-active={activeTab === 'stats' ? 'true' : 'false'}
            onClick={() => handleSelectTab('stats')}
          >
            <span className="sidebar-nav-item-label">
              <StatsIcon size={17} />
              <span>Stats</span>
            </span>
          </button>
        </nav>

        {/* Your Decks — 1-click switching per Fitts's Law */}
        <section className="sidebar-decks-section" aria-label="Your decks">
          <div className="sidebar-decks-header">
            <span className="sidebar-section-label">Decks</span>
            <button
              type="button"
              className="btn-icon--ghost"
              style={{ width: '28px', height: '28px', minWidth: '28px' }}
              aria-label="Create new deck"
              title="New Deck"
              onClick={() => {
                triggerHaptic('light')
                setShowNewDeckModal(true)
              }}
            >
              <PlusIcon size={15} />
            </button>
          </div>

          <div className="sidebar-decks-list">
            {decks && decks.length > 0 ? (
              decks.map((deck) => {
                const deckDue = dueByDeckId.get(deck.id) ?? 0
                const isSelected =
                  activeTab === 'decks' && selectedDeckId === deck.id
                return (
                  <button
                    key={deck.id}
                    type="button"
                    className="sidebar-deck-item"
                    data-active={isSelected ? 'true' : 'false'}
                    title={deck.title}
                    onClick={() => {
                      triggerHaptic('light')
                      setAddCardsSession(null)
                      setActiveTab('decks')
                      setSelectedDeckId(deck.id)
                    }}
                  >
                    <span className="sidebar-deck-leading">
                      <span
                        className="deck-folder-dot"
                        style={{ backgroundColor: deck.colorAccent || '#F6C445' }}
                        aria-hidden="true"
                      />
                      <span className="sidebar-deck-title">{deck.title}</span>
                    </span>
                    {deckDue > 0 && (
                      <span className="sidebar-due-pill sidebar-due-pill--subtle">
                        {deckDue}
                      </span>
                    )}
                  </button>
                )
              })
            ) : (
              <p className="sidebar-empty-hint">No decks yet</p>
            )}
          </div>
        </section>

        {/* Pinned Bottom Utility Rail */}
        <div className="sidebar-footer">
          {renderAccountSyncPill('sidebar')}

          <div className="sidebar-footer-utils">
            <button
              type="button"
              className="btn-icon--ghost"
              onClick={() => {
                triggerHaptic('light')
                setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
              }}
              aria-label={`Switch to ${theme === 'light' ? 'Night Roasted Caramel' : 'Day Custard'} theme`}
              title={theme === 'light' ? 'Switch to Night Caramel' : 'Switch to Day Custard'}
            >
              {theme === 'light' ? <MoonIcon size={17} /> : <SunIcon size={17} />}
            </button>

            <button
              type="button"
              className="btn-icon--ghost"
              onClick={() => handleToggleMute()}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              aria-pressed={!muted}
              title={muted ? 'Sound Muted' : 'Sound On'}
            >
              {muted ? <VolumeOffIcon size={17} /> : <VolumeOnIcon size={17} />}
            </button>

            <button
              type="button"
              className="btn-ghost sidebar-settings-btn"
              onClick={() => {
                triggerHaptic('light')
                setSettingsDrawerTab('share')
              }}
              aria-label="Open Settings and Account"
              title={settingsTooltip}
            >
              <SettingsIcon size={17} />
              <span>Settings</span>
              {hasAccountStatus && (
                <span className="sidebar-settings-dot" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile / Tablet Top Chrome (hidden on Desktop >= 1024px) */}
      <header className="purin-top-chrome purin-top-chrome--main">
        <div className="purin-header-left">
          <button
            type="button"
            className="purin-brand-btn"
            onClick={() => handleSelectTab('decks')}
            aria-label="Purin Study home"
          >
            <PurinBrandMark size={34} />
            <span className="purin-brand-title">Purin Study</span>
          </button>
        </div>

        {/* Center: Tablet 2-Tab Segmented Switcher (768px–1023px) */}
        <nav
          className="folder-tabs purin-desktop-nav purin-header-center"
          aria-label="Primary navigation"
        >
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="tab-folder"
              data-active={activeTab === item.id ? 'true' : 'false'}
              onClick={() => handleSelectTab(item.id)}
            >
              {renderTabIcon(item.id, 17)}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        {/* Right: Platform-Aware Account/Sync Pill + Ghost Settings Trigger */}
        <div className="purin-header-right">
          {renderAccountSyncPill('header')}

          <button
            type="button"
            className="settings-trigger-btn"
            onClick={() => {
              triggerHaptic('light')
              setSettingsDrawerTab('share')
            }}
            aria-label="Open Settings and Account"
            title={settingsTooltip}
          >
            <SettingsIcon size={18} />
            <span className="settings-trigger-label">Settings</span>
            {hasAccountStatus && (
              <span className="settings-status-dot" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Full-Bleed Fluid Main Canvas */}
      <div
        className={`purin-main-canvas${
          activeTab === 'decks' &&
          selectedDeck &&
          addCardsSession &&
          addCardsSession.deckId === selectedDeck.id
            ? ' purin-main-canvas--sheet-open'
            : ''
        }`}
      >
        {isLoading ? (
          <main
            className="purin-stage"
            style={{ justifyContent: 'center', alignItems: 'center' }}
          >
            <div className="pill-caramel">Preparing your study desk...</div>
          </main>
        ) : activeTab === 'decks' ? (
          selectedDeck ? (
            addCardsSession && addCardsSession.deckId === selectedDeck.id ? (
              <AddCardsWorkspace
                key={`${selectedDeck.id}_${addCardsSession.initialTab}`}
                deck={selectedDeck}
                concepts={selectedDeckConcepts}
                initialTab={addCardsSession.initialTab}
                initialDraft={addCardsSession.initialDraft}
                initialTestMode={
                  deckTestModes[selectedDeck.id] ?? DEFAULT_TEST_MODE
                }
                aiKeyConfigured={aiKeySaved}
                onOpenAiSettings={() => setSettingsDrawerTab('ai')}
                onSelectMode={(mode) =>
                  setDeckTestModes((prev) => ({
                    ...prev,
                    [selectedDeck.id]: mode,
                  }))
                }
                onClose={() => setAddCardsSession(null)}
              />
            ) : (
              <DeckDetailView
                key={selectedDeck.id}
                deck={selectedDeck}
                concepts={selectedDeckConcepts}
                selectedMode={
                  deckTestModes[selectedDeck.id] ?? DEFAULT_TEST_MODE
                }
                onSelectMode={(mode) =>
                  setDeckTestModes((prev) => ({
                    ...prev,
                    [selectedDeck.id]: mode,
                  }))
                }
                quizSettings={quizSettings}
                onUpdateQuizSettings={handleUpdateQuizSettings}
                onBack={() => {
                  setAddCardsSession(null)
                  setSelectedDeckId(null)
                }}
                onStudyNow={(mode, focusConceptId, filterTag) =>
                  handleLaunchDeckStudy(
                    selectedDeck.id,
                    mode,
                    focusConceptId,
                    filterTag,
                  )
                }
                onOpenAddCards={(tab = 'quick', initialDraft) =>
                  setAddCardsSession({
                    deckId: selectedDeck.id,
                    initialTab: tab,
                    initialDraft,
                  })
                }
                onOpenAiSettings={() => setSettingsDrawerTab('ai')}
                onOpenBackupSync={() => setSettingsDrawerTab('cloud')}
              />
            )
          ) : (
            <StudyHub
              decks={decks}
              allConcepts={allConcepts}
              reviewLogs={reviewLogs}
              isCloudSignedIn={cloudSignedIn}
              onOpenCloudSync={() => setSettingsDrawerTab('cloud')}
              onOpenDeck={(deckId) => {
                setAddCardsSession(null)
                setSelectedDeckId(deckId)
              }}
              onReviewDueCards={(subjectFilter) =>
                handleRequestDailyReview(subjectFilter)
              }
              onOpenNewDeck={() => setShowNewDeckModal(true)}
            />
          )
        ) : (
          <StatsView
            decks={decks}
            allConcepts={allConcepts}
            reviewLogs={reviewLogs}
            onOpenStudy={handleStatsStartStudy}
            onOpenDeck={(deckId) => {
              triggerHaptic('light')
              setAddCardsSession(null)
              setActiveTab('decks')
              setSelectedDeckId(deckId)
            }}
          />
        )}
      </div>

      {/* Mobile 2-Tab Bottom Navigation Bar (< 768px) */}
      <nav className="purin-mobile-nav" aria-label="Mobile primary navigation">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="nav-mobile-tab"
            data-active={activeTab === item.id ? 'true' : 'false'}
            onClick={() => handleSelectTab(item.id)}
          >
            {renderTabIcon(item.id, 20)}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {showNewDeckModal && (
        <NewDeckModal
          onClose={() => setShowNewDeckModal(false)}
          onCreated={(deckId) => {
            setShowNewDeckModal(false)
            setAddCardsSession(null)
            setActiveTab('decks')
            setSelectedDeckId(deckId)
          }}
        />
      )}

      {dailyReviewPickerOpen && decks && (
        <DailyReviewModal
          decks={decks}
          dueByDeckId={dueByDeckId}
          onStart={(selectedDeckIds, sessionTitle) =>
            handleLaunchScopedDailyReview(selectedDeckIds, sessionTitle)
          }
          onClose={() => setDailyReviewPickerOpen(false)}
        />
      )}

      {settingsDrawerTab && (
        <SettingsDrawerModal
          initialTab={settingsDrawerTab}
          deckCount={decks?.length ?? 0}
          conceptCount={allConcepts?.length ?? 0}
          theme={theme}
          muted={muted}
          onToggleTheme={handleToggleTheme}
          onToggleMute={handleToggleMute}
          onClose={handleCloseSettingsDrawer}
          onSyncStatusChange={handleSyncStatusChange}
          onKeyStatusChange={handleKeyStatusChange}
          onOpenImportedDeck={handleOpenImportedDeckFromWorkspace}
        />
      )}

      {/* Deep-Link Shared Deck Confirmation Modal (?deck=<CODE>) */}
      {deepLinkImport && (
        <Portal>
          <div
            className="modal-backdrop quiz-settings-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="deeplink-share-title"
            onClick={(event) => {
              if (
                event.target === event.currentTarget &&
                !(deepLinkImport.status === 'ready' && deepLinkImport.cloning)
              ) {
                setDeepLinkImport(null)
              }
            }}
          >
          <div
            className="card-stationery stationery-modal stationery-modal--sheet anim-pop-in"
            style={{ maxWidth: '480px' }}
          >
            <div className="modal-header">
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
                <span className="pill-caramel" style={{ padding: '6px 9px' }}>
                  <ShareIcon size={17} />
                </span>
                <div>
                  <h2
                    id="deeplink-share-title"
                    style={{
                      margin: 0,
                      fontFamily: 'var(--font-display)',
                      fontWeight: 900,
                      fontSize: 'var(--text-xl)',
                      lineHeight: 1.2,
                    }}
                  >
                    Shared Deck Link
                  </h2>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 'var(--text-xs)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    Code: {deepLinkImport.code}
                  </span>
                </div>
              </div>

              <button
                type="button"
                className="btn-icon--ghost"
                disabled={
                  deepLinkImport.status === 'ready' &&
                  Boolean(deepLinkImport.cloning)
                }
                onClick={() => setDeepLinkImport(null)}
                aria-label="Close shared deck dialog"
              >
                <CloseIcon />
              </button>
            </div>

            <div className="modal-body">

            {deepLinkImport.status === 'loading' ? (
              <section
                className="surface-panel"
                style={{
                  padding: 'var(--space-5)',
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 'var(--space-2)',
                }}
              >
                <span className="pill-sky">
                  Fetching shared deck {deepLinkImport.code}...
                </span>
              </section>
            ) : deepLinkImport.status === 'error' ? (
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
                  {deepLinkImport.message}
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
                    className="btn-ghost"
                    onClick={() => setDeepLinkImport(null)}
                  >
                    Dismiss
                  </button>
                  {!getActiveFirebaseConfigInfo().configured && (
                    <button
                      type="button"
                      className="btn-pudding"
                      onClick={() => {
                        setDeepLinkImport(null)
                        setSettingsDrawerTab('cloud')
                      }}
                    >
                      <CloudSyncIcon size={16} />
                      <span>Open Cloud Sync</span>
                    </button>
                  )}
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
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: 'var(--space-2)',
                  }}
                >
                  <span className="pill-caramel">
                    <span
                      className="deck-folder-dot"
                      style={{
                        backgroundColor:
                          deepLinkImport.snapshot.colorAccent || '#F6C445',
                      }}
                      aria-hidden="true"
                    />
                    <span>{deepLinkImport.snapshot.subjectTag}</span>
                  </span>
                  <span className="pill-matcha">
                    {deepLinkImport.snapshot.cardCount}{' '}
                    {deepLinkImport.snapshot.cardCount === 1 ? 'card' : 'cards'}
                  </span>
                </div>

                <h3
                  style={{
                    margin: 0,
                    fontFamily: 'var(--font-display)',
                    fontWeight: 900,
                    fontSize: 'var(--text-lg)',
                    lineHeight: 'var(--leading-snug)',
                  }}
                >
                  {deepLinkImport.snapshot.title}
                </h3>

                <p
                  style={{
                    margin: 0,
                    fontSize: 'var(--text-xs)',
                    color: 'var(--ink-secondary)',
                    lineHeight: 'var(--leading-relaxed)',
                  }}
                >
                  Save a fresh copy of this deck to your library.
                </p>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'flex-end',
                    gap: 'var(--space-2)',
                    marginTop: 'var(--space-1)',
                  }}
                >
                  <button
                    type="button"
                    className="btn-ghost"
                    disabled={Boolean(deepLinkImport.cloning)}
                    onClick={() => setDeepLinkImport(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn-pudding"
                    disabled={Boolean(deepLinkImport.cloning)}
                    onClick={() => void handleConfirmDeepLinkClone()}
                  >
                    <DownloadIcon size={17} />
                    <span>
                      {deepLinkImport.cloning ? 'Cloning Deck...' : 'Clone Deck'}
                    </span>
                  </button>
                </div>
              </section>
            )}
            </div>
          </div>
          </div>
        </Portal>
      )}

      <PurinIntroSplash />
    </div>
  )
}

export default App
