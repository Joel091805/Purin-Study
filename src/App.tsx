import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, seedSampleDeckIfEmpty } from './db/dexie'
import {
  applyTheme,
  getInitialTheme,
  isAudioMuted,
  requestPersistentStorage,
  toggleAudioMuted,
  type ThemeMode,
} from './platform'
import { ActiveRecallStage } from './components/ActiveRecallStage'
import { ManualDeckStudio } from './components/ManualDeckStudio'
import { StudyHub } from './components/StudyHub'
import { StatsView } from './components/StatsView'
import {
  DecksIcon,
  MoonIcon,
  StatsIcon,
  StudioIcon,
  StudyIcon,
  SunIcon,
  VolumeOffIcon,
  VolumeOnIcon,
} from './assets/purin'

type ActiveTab = 'study' | 'decks' | 'studio' | 'stats'

const NAV_ITEMS: ReadonlyArray<{
  id: ActiveTab
  label: string
}> = [
  { id: 'study', label: 'Study' },
  { id: 'decks', label: 'Decks' },
  { id: 'studio', label: 'Studio' },
  { id: 'stats', label: 'Stats' },
]

function renderTabIcon(tab: ActiveTab, size = 18) {
  switch (tab) {
    case 'study':
      return <StudyIcon size={size} />
    case 'decks':
      return <DecksIcon size={size} />
    case 'studio':
      return <StudioIcon size={size} />
    case 'stats':
      return <StatsIcon size={size} />
  }
}

function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme())
  const [muted, setMuted] = useState<boolean>(() => isAudioMuted())
  const [activeTab, setActiveTab] = useState<ActiveTab>('decks')
  const [activeDeckId, setActiveDeckId] = useState<string | null>(null)
  const [seedReady, setSeedReady] = useState(false)
  const [sessionKey, setSessionKey] = useState(0)

  // Sync theme to <html data-theme>, <meta name="theme-color">, and localStorage
  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  // Request durable IndexedDB storage and seed sample deck on boot
  useEffect(() => {
    let mounted = true
    void requestPersistentStorage()
    void seedSampleDeckIfEmpty().then((deckId) => {
      if (!mounted) return
      setActiveDeckId((prev) => prev ?? deckId)
      setSeedReady(true)
    })
    return () => {
      mounted = false
    }
  }, [])

  const decks = useLiveQuery(
    () => db.decks.orderBy('updatedAt').reverse().toArray(),
    [],
  )

  const allConcepts = useLiveQuery(() => db.concepts.toArray(), [])

  const reviewLogs = useLiveQuery(
    () => db.reviewLogs.orderBy('reviewedAt').reverse().toArray(),
    [],
  )

  const resolvedDeck =
    decks?.find((d) => d.id === activeDeckId) ?? decks?.[0] ?? null

  const activeDeckConcepts = useMemo(() => {
    if (!resolvedDeck || !allConcepts) return []
    return allConcepts.filter((c) => c.deckId === resolvedDeck.id)
  }, [allConcepts, resolvedDeck])

  const handleOpenStudyForDeck = (deckId?: string) => {
    if (deckId) {
      setActiveDeckId(deckId)
    }
    setSessionKey((k) => k + 1)
    setActiveTab('study')
  }

  const handleOpenStudioForDeck = (deckId?: string) => {
    if (deckId) {
      setActiveDeckId(deckId)
    }
    setActiveTab('studio')
  }

  const handleToggleMute = () => {
    setMuted(toggleAudioMuted())
  }

  const handleSelectTab = (tab: ActiveTab) => {
    if (tab === 'study') {
      setSessionKey((k) => k + 1)
    }
    setActiveTab(tab)
  }

  const isLoading = !seedReady || !decks || !allConcepts || !reviewLogs

  return (
    <div className="bg-paper-grain purin-shell">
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

        {/* Desktop 4-Tab Navigation */}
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

        {/* Right Controls: Persistent Audio Mute + Day/Night Theme */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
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

      {/* Main Content */}
      {isLoading ? (
        <main
          className="purin-stage"
          style={{ justifyContent: 'center', alignItems: 'center' }}
        >
          <div className="pill-caramel">Preparing your study desk...</div>
        </main>
      ) : activeTab === 'decks' ? (
        <StudyHub
          decks={decks}
          allConcepts={allConcepts}
          reviewLogs={reviewLogs}
          activeDeckId={resolvedDeck?.id ?? null}
          onStudyDeck={(deckId) => handleOpenStudyForDeck(deckId)}
          onEditDeck={(deckId) => handleOpenStudioForDeck(deckId)}
          onOpenStudio={() => setActiveTab('studio')}
        />
      ) : activeTab === 'study' && resolvedDeck ? (
        <ActiveRecallStage
          key={`${resolvedDeck.id}_${sessionKey}`}
          deck={resolvedDeck}
          concepts={activeDeckConcepts}
          onOpenStudio={() => setActiveTab('studio')}
          onOpenDecks={() => setActiveTab('decks')}
        />
      ) : activeTab === 'studio' && resolvedDeck ? (
        <ManualDeckStudio
          decks={decks}
          activeDeck={resolvedDeck}
          concepts={activeDeckConcepts}
          onSelectDeck={(deckId) => {
            setActiveDeckId(deckId)
            setSessionKey((k) => k + 1)
          }}
          onStartStudy={() => handleOpenStudyForDeck()}
        />
      ) : (
        <StatsView
          decks={decks}
          allConcepts={allConcepts}
          reviewLogs={reviewLogs}
          onOpenStudy={() => handleOpenStudyForDeck()}
        />
      )}

      {/* Mobile 4-Tab Bottom Navigation Bar */}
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
    </div>
  )
}

export default App
