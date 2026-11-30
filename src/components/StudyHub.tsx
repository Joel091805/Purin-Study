import { useEffect, useMemo, useState } from 'react'
import type { Concept, Deck, ReviewLog } from '../db/schema'
import { deleteDeckCascade, SAMPLE_DECK_ID } from '../db/dexie'
import { computeDeckMasteryStats } from '../engine/testModes'
import { isNativeCapacitorApp, triggerHaptic } from '../platform'
import {
  CloseIcon,
  CloudSyncIcon,
  PlusIcon,
  PuddingMeterTrack,
  PurinPawBadge,
  PurinSticker,
  SleepingPurinMuffin,
  StudyIcon,
  TrashIcon,
} from '../assets/purin'
import { Portal } from './Portal'

const SYNC_NUDGE_DISMISSED_KEY = 'purin_sync_nudge_dismissed_v1'

function isSyncNudgeDismissed(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false
    return window.localStorage.getItem(SYNC_NUDGE_DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

interface StudyHubProps {
  decks: Deck[]
  allConcepts: Concept[]
  reviewLogs: ReviewLog[]
  isCloudSignedIn: boolean
  onOpenCloudSync: () => void
  onOpenDeck: (deckId: string) => void
  onReviewDueCards: (subjectFilter?: string) => void
  onOpenNewDeck: () => void
}

interface DeckStats {
  totalCount: number
  dueCount: number
  masteredCount: number
  masteryPct: number
  isDeckMastered: boolean
}

function getStartOfTodayMs(): number {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

function getLocalDayKey(timestampMs: number): string {
  const d = new Date(timestampMs)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function computeDailyStreak(logs: ReviewLog[]): number {
  if (logs.length === 0) return 0
  const days = new Set(logs.map((l) => getLocalDayKey(l.reviewedAt)))
  const cursor = new Date()
  cursor.setHours(0, 0, 0, 0)

  if (!days.has(getLocalDayKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1)
    if (!days.has(getLocalDayKey(cursor.getTime()))) {
      return 0
    }
  }

  let streak = 0
  while (days.has(getLocalDayKey(cursor.getTime()))) {
    streak++
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

export function StudyHub({
  decks,
  allConcepts,
  reviewLogs,
  isCloudSignedIn,
  onOpenCloudSync,
  onOpenDeck,
  onReviewDueCards,
  onOpenNewDeck,
}: StudyHubProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null)
  const [deckToDelete, setDeckToDelete] = useState<Deck | null>(null)
  const [deletingDeck, setDeletingDeck] = useState(false)
  const [nudgeDismissed, setNudgeDismissed] = useState<boolean>(() =>
    isSyncNudgeDismissed(),
  )

  const handleDismissSyncNudge = () => {
    triggerHaptic('light')
    setNudgeDismissed(true)
    try {
      window.localStorage.setItem(SYNC_NUDGE_DISMISSED_KEY, '1')
    } catch {
      // Ignore storage quota or privacy restrictions
    }
  }

  const hasRealDeck = useMemo(
    () => decks.some((d) => d.id !== SAMPLE_DECK_ID),
    [decks],
  )
  const showSyncNudge =
    !isCloudSignedIn &&
    !isNativeCapacitorApp() &&
    hasRealDeck &&
    !nudgeDismissed

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now())
    }, 60_000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (!deckToDelete) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deletingDeck) {
        setDeckToDelete(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [deckToDelete, deletingDeck])

  const handleConfirmDeleteDeck = async () => {
    if (!deckToDelete || deletingDeck) return
    setDeletingDeck(true)
    try {
      await deleteDeckCascade(deckToDelete.id)
      setDeckToDelete(null)
    } finally {
      setDeletingDeck(false)
    }
  }

  const {
    deckStatsMap,
    totalDue,
    todayReviews,
    dailyProgressPct,
    dailyStreak,
  } = useMemo(() => {
    const now = nowMs
    const startOfToday = getStartOfTodayMs()
    const map = new Map<string, DeckStats>()
    const byDeck = new Map<string, Concept[]>()

    for (const concept of allConcepts) {
      const list = byDeck.get(concept.deckId) ?? []
      list.push(concept)
      byDeck.set(concept.deckId, list)
    }

    let dueSum = 0

    for (const deck of decks) {
      const list = byDeck.get(deck.id) ?? []
      const mastery = computeDeckMasteryStats(list)
      let dueCount = 0

      for (const c of list) {
        if (c.due <= now) dueCount++
      }

      dueSum += dueCount

      map.set(deck.id, {
        totalCount: mastery.total,
        dueCount,
        masteredCount: mastery.masteredCount,
        masteryPct: mastery.masteryPct,
        isDeckMastered: mastery.isDeckMastered,
      })
    }

    const reviewedTodayCount = reviewLogs.filter(
      (log) => log.reviewedAt >= startOfToday,
    ).length

    const totalDailyGoal = reviewedTodayCount + dueSum
    const pct =
      totalDailyGoal === 0
        ? allConcepts.length > 0
          ? 100
          : 0
        : Math.min(
            100,
            Math.round((reviewedTodayCount / totalDailyGoal) * 100),
          )

    return {
      deckStatsMap: map,
      totalDue: dueSum,
      todayReviews: reviewedTodayCount,
      dailyProgressPct: pct,
      dailyStreak: computeDailyStreak(reviewLogs),
    }
  }, [allConcepts, decks, nowMs, reviewLogs])

  const distinctSubjects = useMemo(() => {
    const set = new Set<string>()
    for (const deck of decks) {
      const tag = deck.subjectTag.trim()
      if (tag) set.add(tag)
    }
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }),
    )
  }, [decks])

  const showSubjectFilters = distinctSubjects.length >= 2
  const activeSubject =
    showSubjectFilters &&
    selectedSubject !== null &&
    distinctSubjects.includes(selectedSubject)
      ? selectedSubject
      : null

  const visibleDecks = useMemo(() => {
    if (!activeSubject) return decks
    return decks.filter((d) => d.subjectTag.trim() === activeSubject)
  }, [activeSubject, decks])

  const { scopedDue, scopedProgressPct } = useMemo(() => {
    if (!activeSubject) {
      return { scopedDue: totalDue, scopedProgressPct: dailyProgressPct }
    }
    const visibleDeckIds = new Set(visibleDecks.map((d) => d.id))
    let dueCount = 0
    let totalCount = 0
    for (const deck of visibleDecks) {
      const s = deckStatsMap.get(deck.id)
      if (s) {
        dueCount += s.dueCount
        totalCount += s.totalCount
      }
    }
    const startOfToday = getStartOfTodayMs()
    const reviewedTodayScoped = reviewLogs.filter(
      (log) => log.reviewedAt >= startOfToday && visibleDeckIds.has(log.deckId),
    ).length
    const goal = reviewedTodayScoped + dueCount
    const pct =
      goal === 0
        ? totalCount > 0
          ? 100
          : 0
        : Math.min(100, Math.round((reviewedTodayScoped / goal) * 100))
    return { scopedDue: dueCount, scopedProgressPct: pct }
  }, [
    activeSubject,
    dailyProgressPct,
    deckStatsMap,
    reviewLogs,
    totalDue,
    visibleDecks,
  ])

  const caughtUpLabel = activeSubject
    ? `All caught up in ${activeSubject}!`
    : 'All caught up!'

  return (
    <main
      className="purin-stage purin-stage--wide"
      style={{ gap: 'var(--space-4)' }}
    >
      {/* Compact Daily Companion Strip with Sticker Mascots (subject-synced) */}
      <div
        className={`daily-strip-shell${scopedDue > 0 ? ' daily-strip-shell--with-perch' : ''}`}
      >
        {scopedDue > 0 && (
          <div className="daily-strip-megaphone-perch" aria-hidden="true">
            <PurinSticker
              name="quiz-loading"
              size={64}
              animation="megaphone"
              decorative
            />
          </div>
        )}

        <section
          className="surface-panel daily-companion-strip anim-pop-in"
          aria-label="Daily study summary"
        >
          {scopedDue === 0 ? (
            <div className="daily-strip-relax-row">
              <PurinSticker
                name="relaxing"
                size={76}
                animation="relax"
                alt="Pompompurin relaxing with headphones"
              />

              <div className="daily-strip-main">
                <div className="daily-strip-badges">
                  <div className="daily-strip-badges-left">
                    <span className="pill-caramel">
                      <PurinPawBadge size={15} />
                      <span>{dailyStreak}d streak</span>
                    </span>
                    <span className="pill-matcha">{caughtUpLabel}</span>
                  </div>
                  <span className="daily-strip-meta">
                    <span className="daily-strip-meta-desktop">
                      {todayReviews} studied today
                    </span>
                    <span className="daily-strip-meta-mobile">
                      {todayReviews} today
                    </span>
                  </span>
                </div>

                <PuddingMeterTrack
                  progressPct={scopedProgressPct}
                  wobbleKey={todayReviews}
                  size={26}
                  compact
                  className="daily-strip-meter"
                  ariaLabel={
                    activeSubject
                      ? `${activeSubject} study progress ${scopedProgressPct}%`
                      : `Daily study progress ${scopedProgressPct}%`
                  }
                />
              </div>
            </div>
          ) : (
            <div className="daily-strip-main">
              <div className="daily-strip-badges">
                <div className="daily-strip-badges-left">
                  <span className="pill-caramel">
                    <PurinPawBadge size={15} />
                    <span>{dailyStreak}d streak</span>
                  </span>
                  <span className="pill-apricot daily-strip-due-pill-mobile">
                    {scopedDue} due
                  </span>
                </div>
                <span className="daily-strip-meta">
                  <span className="daily-strip-meta-desktop">
                    {todayReviews} studied today
                  </span>
                  <span className="daily-strip-meta-mobile">
                    {todayReviews} today
                  </span>
                </span>
              </div>

              <PuddingMeterTrack
                progressPct={scopedProgressPct}
                wobbleKey={todayReviews}
                size={26}
                compact
                className="daily-strip-meter"
                ariaLabel={
                  activeSubject
                    ? `${activeSubject} study progress ${scopedProgressPct}%`
                    : `Daily study progress ${scopedProgressPct}%`
                }
              />
            </div>
          )}

          {scopedDue > 0 && (
            <button
              type="button"
              className="btn-pudding daily-review-cta"
              title={
                activeSubject
                  ? `Review due cards in ${activeSubject}`
                  : 'Review due cards'
              }
              onClick={() => onReviewDueCards(activeSubject ?? undefined)}
            >
              <StudyIcon size={17} />
              <span>
                {activeSubject
                  ? `Review ${activeSubject} (${scopedDue})`
                  : `Review Due (${scopedDue})`}
              </span>
            </button>
          )}
        </section>
      </div>

      {/* Contextual Post-Value Sync Nudge (only when signed out on web + >= 1 real deck + undismissed) */}
      {showSyncNudge && (
        <aside
          className="surface-panel sync-nudge-banner anim-pop-in"
          aria-label="Cloud backup suggestion"
        >
          <div className="sync-nudge-body">
            <span className="sync-nudge-icon" aria-hidden="true">
              <CloudSyncIcon size={17} />
            </span>
            <p className="sync-nudge-copy">
              Keep your decks safe across devices — connect Google to sync
              automatically.
            </p>
          </div>
          <div className="sync-nudge-actions">
            <button
              type="button"
              className="btn-stationery sync-nudge-cta"
              onClick={() => {
                triggerHaptic('light')
                onOpenCloudSync()
              }}
            >
              <CloudSyncIcon size={15} />
              <span>Sign in to Sync</span>
            </button>
            <button
              type="button"
              className="btn-icon--ghost sync-nudge-dismiss"
              aria-label="Dismiss cloud sync suggestion"
              title="Dismiss"
              onClick={handleDismissSyncNudge}
            >
              <CloseIcon size={16} />
            </button>
          </div>
        </aside>
      )}

      {/* Your Decks — Immediately Above the Fold */}
      <section
        aria-label="Your study decks"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-3)',
        }}
      >
        <div className="hub-section-header">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <h1 className="hub-section-title">Your Decks</h1>
            {decks.length > 0 && (
              <span className="pill-caramel">{visibleDecks.length}</span>
            )}
          </div>

          <button
            type="button"
            className="btn-stationery btn-compact-action"
            onClick={() => {
              triggerHaptic('light')
              onOpenNewDeck()
            }}
          >
            <PlusIcon size={16} />
            <span>New Deck</span>
          </button>
        </div>

        {/* Home Subject Filter Pills (shown strictly when >= 2 distinct subjects exist) */}
        {showSubjectFilters && (
          <div
            className="filter-pill-row filter-pill-row--scroll"
            role="tablist"
            aria-label="Filter decks by subject"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeSubject === null}
              className="filter-pill"
              data-active={activeSubject === null ? 'true' : 'false'}
              onClick={() => {
                triggerHaptic('light')
                setSelectedSubject(null)
              }}
            >
              <span>All</span>
            </button>
            {distinctSubjects.map((subject) => {
              const isSelected = activeSubject === subject
              return (
                <button
                  key={subject}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className="filter-pill"
                  data-active={isSelected ? 'true' : 'false'}
                  onClick={() => {
                    triggerHaptic('light')
                    setSelectedSubject(isSelected ? null : subject)
                  }}
                >
                  <span>{subject}</span>
                </button>
              )
            })}
          </div>
        )}

        {decks.length === 0 ? (
          <div
            className="surface-panel anim-pop-in"
            style={{
              padding: 'var(--space-7) var(--space-5)',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 'var(--space-3)',
            }}
          >
            <SleepingPurinMuffin width={180} />
            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-xl)',
              }}
            >
              Your Study Desk is Ready
            </h2>
            <p
              style={{
                margin: 0,
                maxWidth: '34ch',
                fontSize: 'var(--text-sm)',
                color: 'var(--ink-secondary)',
                lineHeight: 'var(--leading-relaxed)',
              }}
            >
              Purin &amp; Muffin are waiting! Create your first deck to start
              studying.
            </p>
            <button
              type="button"
              className="btn-pudding"
              onClick={() => onOpenNewDeck()}
            >
              <PlusIcon size={18} />
              <span>Create Your First Deck</span>
            </button>
          </div>
        ) : (
          <div className="deck-folder-grid">
            {visibleDecks.map((deck) => {
              const stats = deckStatsMap.get(deck.id) ?? {
                totalCount: 0,
                dueCount: 0,
                masteredCount: 0,
                masteryPct: 0,
                isDeckMastered: false,
              }
              const isDeckMastered = stats.isDeckMastered

              return (
                <article
                  key={deck.id}
                  className="deck-folder-wrapper anim-pop-in"
                >
                  {/* Custard Folder Tab */}
                  <div className="deck-folder-tab">
                    <span
                      className="deck-folder-dot"
                      style={{ backgroundColor: deck.colorAccent || '#F6C445' }}
                      aria-hidden="true"
                    />
                    <span>{deck.subjectTag}</span>
                  </div>

                  {/* Quick Delete Button (Tier 3 ghost icon, sibling to folder button) */}
                  <button
                    type="button"
                    className="btn-icon--ghost deck-folder-quick-delete"
                    aria-label={`Delete deck ${deck.title}`}
                    title="Delete deck"
                    onClick={() => setDeckToDelete(deck)}
                  >
                    <TrashIcon size={15} />
                  </button>

                  {/* Clickable Tactile Folder Body */}
                  <button
                    type="button"
                    className="deck-folder-card deck-folder-button"
                    onClick={() => {
                      triggerHaptic('light')
                      onOpenDeck(deck.id)
                    }}
                  >
                    <div className="deck-folder-header">
                      <h2 className="deck-folder-title">{deck.title}</h2>

                      <div className="deck-folder-meta-row">
                        {stats.totalCount > 0 &&
                          (stats.dueCount > 0 ? (
                            <span className="pill-apricot">
                              {stats.dueCount} due
                            </span>
                          ) : (
                            <span className="pill-matcha">All caught up</span>
                          ))}

                        <span className="pill-caramel">
                          {stats.totalCount}{' '}
                          {stats.totalCount === 1 ? 'card' : 'cards'}
                        </span>
                      </div>
                    </div>

                    {/* Clean Mastery % Bar */}
                    <div style={{ marginTop: 'var(--space-3)', width: '100%' }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: '5px',
                          fontSize: 'var(--text-xs)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        <span
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontWeight: 800,
                          }}
                        >
                          Mastery
                        </span>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontWeight: 600,
                          }}
                        >
                          {stats.masteryPct}%
                        </span>
                      </div>
                      <div className="stability-track">
                        <div
                          className="stability-fill"
                          data-mastered={isDeckMastered ? 'true' : 'false'}
                          style={{
                            width: `${stats.totalCount > 0 && stats.masteryPct > 0 ? Math.max(4, stats.masteryPct) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  </button>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* Quick Delete Deck Confirmation Dialog */}
      {deckToDelete && (
        <Portal>
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="hub-delete-deck-title"
            onClick={(event) => {
              if (event.target === event.currentTarget && !deletingDeck) {
                setDeckToDelete(null)
              }
            }}
          >
            <div
              className="card-stationery modal-sheet anim-pop-in"
              style={{ maxWidth: '440px' }}
            >
              <h2
                id="hub-delete-deck-title"
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 900,
                  fontSize: 'var(--text-xl)',
                }}
              >
                Delete this deck?
              </h2>
              <p
                style={{
                  margin: 'var(--space-3) 0 var(--space-5)',
                  fontSize: 'var(--text-sm)',
                  color: 'var(--ink-secondary)',
                  lineHeight: 'var(--leading-relaxed)',
                }}
              >
                This will permanently remove <strong>{deckToDelete.title}</strong>
                , all{' '}
                {(deckStatsMap.get(deckToDelete.id)?.totalCount ?? 0) === 1
                  ? '1 card'
                  : `${deckStatsMap.get(deckToDelete.id)?.totalCount ?? 0} cards`}
                , and its review history.
              </p>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: 'var(--space-2)',
                }}
              >
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={deletingDeck}
                  onClick={() => setDeckToDelete(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-apricot"
                  disabled={deletingDeck}
                  onClick={() => void handleConfirmDeleteDeck()}
                >
                  Delete Deck
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}
    </main>
  )
}
