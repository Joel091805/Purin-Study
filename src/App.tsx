import { useEffect, useMemo, useState } from 'react'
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
  getInitialTheme,
  isAudioMuted,
  isNativeCapacitorApp,
  loadQuizSettings,
  normalizeShareCode,
  requestPersistentStorage,
  saveQuizSettings,
  subscribeFirebaseAuth,
  syncLibraryWithFirestore,
  toggleAudioMuted,
  triggerHaptic,
  type QuizSettings,
  type SharedDeckSnapshot,
  type ThemeMode,
} from './platform'
import { ActiveRecallStage } from './components/ActiveRecallStage'
import { AiSettingsModal } from './components/AiSettingsModal'
import { BackupSyncModal } from './components/BackupSyncModal'
import { BossRoundStage } from './components/BossRoundStage'
import { DeckDetailView } from './components/DeckDetailView'
import { PurinIntroSplash } from './components/PurinIntroSplash'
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
  PurinBrandMark,
  ShareIcon,
  SparklesIcon,
  StatsIcon,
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
      sessionKey: number
    }
  | { kind: 'daily'; testMode: TestMode; sessionKey: number }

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

function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme())
  const [muted, setMuted] = useState<boolean>(() => isAudioMuted())
  const [quizSettings, setQuizSettings] = useState<QuizSettings>(() =>
    loadQuizSettings(),
  )
  const [activeTab, setActiveTab] = useState<ActiveTab>('decks')
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null)
  const [studyOverlay, setStudyOverlay] = useState<StudyOverlaySession | null>(
    null,
  )
  const [seedReady, setSeedReady] = useState(false)
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false)
  const [aiKeySaved, setAiKeySaved] = useState<boolean>(() => hasApiKey())
  const [backupSyncOpen, setBackupSyncOpen] = useState(false)
  const [cloudSignedIn, setCloudSignedIn] = useState(false)
  const [bossRoundOpen, setBossRoundOpen] = useState(false)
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

  // Optional non-blocking Firebase redirect completion + auth listener + boot sync
  useEffect(() => {
    let unsubscribe: (() => void) | undefined
    try {
      if (!getActiveFirebaseConfigInfo().configured) return
      if (!isNativeCapacitorApp()) {
        void completeFirebaseRedirectSignIn().catch(() => undefined)
      }
      let didAutoSync = false
      unsubscribe = subscribeFirebaseAuth((user) => {
        setCloudSignedIn(Boolean(user))
        if (user && !didAutoSync) {
          didAutoSync = true
          void syncLibraryWithFirestore(user.uid).catch(() => undefined)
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
      return {
        key: `deck_${deck.id}_${studyOverlay.focusConceptId ?? 'all'}_${studyOverlay.sessionKey}`,
        deck,
        concepts: allConcepts.filter((c) => c.deckId === deck.id),
        testMode: studyOverlay.testMode,
        focusConceptId: studyOverlay.focusConceptId,
      }
    }

    // Daily Review across all due cards
    const dailyDeck: Deck = {
      id: 'deck_daily_review',
      title: 'Daily Review',
      subjectTag: 'All Decks',
      colorAccent: '#F6C445',
      createdAt: 0,
      updatedAt: 0,
    }
    return {
      key: `daily_${studyOverlay.sessionKey}`,
      deck: dailyDeck,
      concepts: allConcepts,
      testMode: studyOverlay.testMode,
    }
  }, [allConcepts, decks, studyOverlay])

  const handleToggleMute = () => {
    triggerHaptic('light')
    setMuted(toggleAudioMuted())
  }

  const handleUpdateQuizSettings = (next: QuizSettings) => {
    setQuizSettings(next)
    saveQuizSettings(next)
  }

  const handleSelectTab = (tab: ActiveTab) => {
    triggerHaptic('light')
    setActiveTab(tab)
    if (tab === 'decks') {
      setSelectedDeckId(null)
    }
  }

  const handleLaunchDeckStudy = (
    deckId: string,
    testMode: TestMode = DEFAULT_TEST_MODE,
    focusConceptId?: string,
  ) => {
    triggerHaptic('medium')
    setStudyOverlay({
      kind: 'deck',
      deckId,
      testMode: sanitizeTestMode(testMode),
      focusConceptId,
      sessionKey: Date.now(),
    })
  }

  const handleLaunchDailyReview = (testMode: TestMode = DEFAULT_TEST_MODE) => {
    triggerHaptic('medium')
    setStudyOverlay({
      kind: 'daily',
      testMode: sanitizeTestMode(testMode),
      sessionKey: Date.now(),
    })
  }

  const handleStatsStartStudy = () => {
    const now = Date.now()
    const hasDue = (allConcepts ?? []).some((c) => c.due <= now)
    if (hasDue) {
      handleLaunchDailyReview()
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

  // Full-Screen Weekly Boss Round Overlay
  if (bossRoundOpen && decks && allConcepts) {
    return (
      <BossRoundStage
        decks={decks}
        allConcepts={allConcepts}
        muted={muted}
        onToggleMute={handleToggleMute}
        theme={theme}
        onToggleTheme={() =>
          setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
        }
        onClose={() => setBossRoundOpen(false)}
      />
    )
  }

  // Full-Screen Study Overlay (never an empty Study tab dead-end)
  if (overlayTarget) {
    return (
      <div className="bg-paper-grain purin-shell study-overlay-shell">
        <StationeryBackdrop />
        <header className="purin-top-chrome purin-top-chrome--study">
          <button
            type="button"
            className="btn-icon"
            onClick={() => setStudyOverlay(null)}
            aria-label="Exit study session"
            title="Exit study session"
          >
            <CloseIcon />
          </button>

          <span
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 900,
              fontSize: 'var(--text-base)',
              color: 'var(--ink-primary)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              minWidth: 0,
            }}
          >
            {overlayTarget.deck.title}
          </span>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-2)',
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              className="btn-icon"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute study chimes' : 'Mute study chimes'}
              aria-pressed={muted}
              title={muted ? 'Sound Muted' : 'Sound On'}
            >
              {muted ? <VolumeOffIcon /> : <VolumeOnIcon />}
            </button>

            <button
              type="button"
              className="btn-icon"
              onClick={() =>
                setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
              }
              aria-label={`Switch to ${theme === 'light' ? 'Night Roasted Caramel' : 'Day Custard'} theme`}
              title={
                theme === 'light' ? 'Night Roasted Caramel' : 'Day Custard'
              }
            >
              {theme === 'light' ? <MoonIcon /> : <SunIcon />}
            </button>
          </div>
        </header>

        <ActiveRecallStage
          key={overlayTarget.key}
          deck={overlayTarget.deck}
          concepts={overlayTarget.concepts}
          allConcepts={allConcepts ?? undefined}
          initialTestMode={overlayTarget.testMode}
          focusConceptId={overlayTarget.focusConceptId}
          quizSettings={quizSettings}
          onUpdateQuizSettings={handleUpdateQuizSettings}
          onOpenAiSettings={() => setAiSettingsOpen(true)}
          onClose={() => setStudyOverlay(null)}
        />
        {aiSettingsOpen && (
          <AiSettingsModal
            onClose={() => setAiSettingsOpen(false)}
            onKeyStatusChange={(present) => setAiKeySaved(present)}
          />
        )}
      </div>
    )
  }

  return (
    <div className="bg-paper-grain purin-shell">
      <StationeryBackdrop />

      {/* Fixed 56px Top Chrome (CLS = 0) */}
      <header className="purin-top-chrome">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            minWidth: 0,
          }}
        >
          <PurinBrandMark size={32} />
          <span
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 900,
              fontSize: 'var(--text-lg)',
              letterSpacing: '-0.01em',
              color: 'var(--ink-primary)',
              whiteSpace: 'nowrap',
            }}
          >
            Purin Study
          </span>
        </div>

        {/* Desktop 2-Tab Navigation: Decks | Stats */}
        <nav
          className="folder-tabs purin-desktop-nav"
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

        {/* Right Controls: Backup/Sync Pill + AI Key Pill + Audio Mute + Day/Night Theme */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
          }}
        >
          <button
            type="button"
            className="ai-key-pill sync-pill--header"
            data-connected={cloudSignedIn ? 'true' : 'false'}
            onClick={() => setBackupSyncOpen(true)}
            aria-label="Open Backup and Cloud Sync"
            title={
              cloudSignedIn
                ? 'Firebase Cloud Sync active'
                : 'Backup JSON or configure optional Firebase Sync'
            }
          >
            <CloudSyncIcon size={15} />
            <span>
              <span className="sync-pill-prefix">Backup / </span>Sync
            </span>
          </button>

          <button
            type="button"
            className="ai-key-pill ai-key-pill--header"
            data-connected={aiKeySaved ? 'true' : 'false'}
            onClick={() => setAiSettingsOpen(true)}
            aria-label="Open AI Key settings"
            title={
              aiKeySaved
                ? 'AI Key configured (Free Tier)'
                : 'Add your free Google AI Studio key'
            }
          >
            <SparklesIcon size={14} />
            <span>
              AI<span className="ai-key-pill-suffix"> Key</span>
            </span>
          </button>

          <button
            type="button"
            className="btn-icon"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute study chimes' : 'Mute study chimes'}
            aria-pressed={muted}
            title={muted ? 'Sound Muted' : 'Sound On'}
          >
            {muted ? <VolumeOffIcon /> : <VolumeOnIcon />}
          </button>

          <button
            type="button"
            className="btn-icon"
            onClick={() =>
              setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
            }
            aria-label={`Switch to ${theme === 'light' ? 'Night Roasted Caramel' : 'Day Custard'} theme`}
            title={
              theme === 'light' ? 'Night Roasted Caramel' : 'Day Custard'
            }
          >
            {theme === 'light' ? <MoonIcon /> : <SunIcon />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      {isLoading ? (
        <main
          className="purin-stage"
          style={{ justifyContent: 'center', alignItems: 'center' }}
        >
          <div className="pill-caramel">Preparing your study desk...</div>
        </main>
      ) : activeTab === 'decks' ? (
        selectedDeck ? (
          <DeckDetailView
            deck={selectedDeck}
            concepts={selectedDeckConcepts}
            quizSettings={quizSettings}
            onUpdateQuizSettings={handleUpdateQuizSettings}
            onBack={() => setSelectedDeckId(null)}
            onStudyNow={(mode, focusConceptId) =>
              handleLaunchDeckStudy(selectedDeck.id, mode, focusConceptId)
            }
            onOpenAiSettings={() => setAiSettingsOpen(true)}
            onOpenBackupSync={() => setBackupSyncOpen(true)}
          />
        ) : (
          <StudyHub
            decks={decks}
            allConcepts={allConcepts}
            reviewLogs={reviewLogs}
            onOpenDeck={(deckId) => setSelectedDeckId(deckId)}
            onReviewDueCards={() => handleLaunchDailyReview()}
            onStartBossRound={() => setBossRoundOpen(true)}
          />
        )
      ) : (
        <StatsView
          decks={decks}
          allConcepts={allConcepts}
          reviewLogs={reviewLogs}
          onOpenStudy={handleStatsStartStudy}
        />
      )}

      {/* Mobile 2-Tab Bottom Navigation Bar */}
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

      {aiSettingsOpen && (
        <AiSettingsModal
          onClose={() => setAiSettingsOpen(false)}
          onKeyStatusChange={(present) => setAiKeySaved(present)}
        />
      )}

      {backupSyncOpen && (
        <BackupSyncModal
          deckCount={decks?.length ?? 0}
          conceptCount={allConcepts?.length ?? 0}
          onClose={() => setBackupSyncOpen(false)}
          onSyncStatusChange={(signedIn) => setCloudSignedIn(signedIn)}
          onOpenImportedDeck={(deckId) => {
            setBackupSyncOpen(false)
            setActiveTab('decks')
            setSelectedDeckId(deckId)
          }}
        />
      )}

      {/* Deep-Link Shared Deck Confirmation Modal (?deck=<CODE>) */}
      {deepLinkImport && (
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
                className="btn-icon"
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
                    className="btn-stationery"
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
                        setBackupSyncOpen(true)
                      }}
                    >
                      <CloudSyncIcon size={16} />
                      <span>Open Backup / Sync</span>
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
                    className="btn-stationery"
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
      )}

      <PurinIntroSplash />
    </div>
  )
}

export default App
