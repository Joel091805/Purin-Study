import { useMemo } from 'react'
import type { Concept, Deck, ReviewLog } from '../db/schema'
import {
  computeDeckMasteryStats,
  getConceptMasteryStatus,
} from '../engine/testModes'
import {
  BeretStamp,
  CheckIcon,
  PeekingPurinHead,
  PeekingPurinPaws,
  PuddingMeter,
  PurinCleanRecallBadge,
  PurinPawBadge,
  SleepingPurinMuffin,
  StudyIcon,
} from '../assets/purin'

interface StatsViewProps {
  decks: Deck[]
  allConcepts: Concept[]
  reviewLogs: ReviewLog[]
  onOpenStudy: () => void
  onOpenDeck?: (deckId: string) => void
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

  // If no review today yet, check if yesterday started an active streak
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

export function StatsView({
  decks,
  allConcepts,
  reviewLogs,
  onOpenStudy,
  onOpenDeck,
}: StatsViewProps) {
  const summary = useMemo(() => {
    const startOfToday = new Date()
    startOfToday.setHours(0, 0, 0, 0)
    const todayMs = startOfToday.getTime()

    const reviewedToday = reviewLogs.filter(
      (l) => l.reviewedAt >= todayMs,
    ).length
    const cleanReviews = reviewLogs.filter((l) => l.rating >= 2).length
    const accuracyPct =
      reviewLogs.length > 0
        ? Math.round((cleanReviews / reviewLogs.length) * 100)
        : 0
    const dailyStreak = computeDailyStreak(reviewLogs)

    let newCount = 0
    let learningCount = 0
    let mastered = 0
    let hasSyncedProgress = false

    for (const c of allConcepts) {
      if (
        c.reps > 0 ||
        c.stability > 0 ||
        (c.masteryStatus && c.masteryStatus !== 'new')
      ) {
        hasSyncedProgress = true
      }
      const status = getConceptMasteryStatus(c)
      if (status === 'mastered') {
        mastered++
      } else if (status === 'learning') {
        learningCount++
      } else {
        newCount++
      }
    }

    return {
      reviewedToday,
      accuracyPct,
      dailyStreak,
      newCount,
      learningCount,
      mastered,
      hasSyncedProgress,
    }
  }, [allConcepts, reviewLogs])

  const showEmptyOnboarding =
    reviewLogs.length === 0 && !summary.hasSyncedProgress

  return (
    <main
      className="purin-stage purin-stage--wide"
      style={{ gap: 'var(--space-5)' }}
    >
      <section className="stat-grid anim-pop-in" aria-label="Study metrics">
        <div className="surface-panel stat-kpi-card">
          <div className="stat-kpi-badge stat-kpi-badge--custard">
            <PuddingMeter wobbleKey={summary.reviewedToday} size={26} />
          </div>
          <div className="stat-kpi-content">
            <div className="stat-kpi-value">{summary.reviewedToday}</div>
            <div className="stat-kpi-label">Reviewed Today</div>
          </div>
        </div>

        <div className="surface-panel stat-kpi-card">
          <div className="stat-kpi-badge stat-kpi-badge--apricot">
            <PurinPawBadge size={24} />
          </div>
          <div className="stat-kpi-content">
            <div className="stat-kpi-value">{summary.dailyStreak}d</div>
            <div className="stat-kpi-label">Daily Streak</div>
          </div>
        </div>

        <div className="surface-panel stat-kpi-card">
          <div className="stat-kpi-badge stat-kpi-badge--matcha">
            <PurinCleanRecallBadge size={24} />
          </div>
          <div className="stat-kpi-content">
            <div className="stat-kpi-value stat-kpi-value--matcha">
              {reviewLogs.length > 0 ? `${summary.accuracyPct}%` : '—'}
            </div>
            <div className="stat-kpi-label">Clean Recall</div>
          </div>
        </div>

        <div className="surface-panel stat-kpi-card">
          <div
            className="stat-kpi-badge stat-kpi-badge--matcha"
            style={{ opacity: summary.mastered > 0 ? 1 : 0.65 }}
          >
            <BeretStamp size={28} animate={summary.mastered > 0} />
          </div>
          <div className="stat-kpi-content">
            <div className="stat-kpi-value stat-kpi-value--matcha">
              {summary.mastered}
            </div>
            <div className="stat-kpi-label">Mastered</div>
          </div>
        </div>
      </section>

      {/* Balanced 2-Column Wide Desktop Grid: Card Mastery Breakdown + Deck Mastery Overview */}
      <div className="stats-panels-grid">
        {/* Card Mastery Breakdown with Interactive Peeking Purin */}
        <div className="purin-peeking-card stats-peeking-panel">
          <div className="peeking-purin-head-layer">
            <PeekingPurinHead
              expression={
                summary.mastered > 0
                  ? 'celebrate'
                  : summary.reviewedToday > 0
                    ? 'streak'
                    : 'focused'
              }
              interactive
            />
          </div>
          <div className="peeking-purin-paws-layer">
            <PeekingPurinPaws />
          </div>

          <section className="surface-panel stats-section-card anim-pop-in">
            <div className="stats-section-header">
              <h2 className="stats-section-title">Card Mastery Breakdown</h2>
              <span className="pill-caramel">
                {allConcepts.length}{' '}
                {allConcepts.length === 1 ? 'card' : 'cards'}
              </span>
            </div>

            <div className="stats-breakdown-list">
              {(
                [
                  {
                    label: 'New',
                    count: summary.newCount,
                    tier: 'new',
                  },
                  {
                    label: 'Learning',
                    count: summary.learningCount,
                    tier: 'learning',
                  },
                  {
                    label: 'Mastered',
                    count: summary.mastered,
                    tier: 'mastered',
                  },
                ] as const
              ).map((row) => {
                const pct =
                  allConcepts.length > 0
                    ? Math.round((row.count / allConcepts.length) * 100)
                    : 0
                return (
                  <div key={row.label} className="stats-breakdown-row">
                    <div className="stats-breakdown-meta">
                      <span className="stats-tier-label">
                        <span
                          className="stats-tier-dot"
                          data-tier={row.tier}
                          aria-hidden="true"
                        />
                        <span>{row.label}</span>
                      </span>
                      <span className="stats-mono-metric">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="stability-track stability-track--stats">
                      <div
                        className="stability-fill"
                        data-tier={row.tier}
                        data-mastered={row.tier === 'mastered' ? 'true' : 'false'}
                        style={{
                          width: `${row.count > 0 ? Math.max(4, pct) : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        </div>

        {showEmptyOnboarding ? (
          <section
            className="surface-panel anim-pop-in"
            style={{
              padding: 'var(--space-6)',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 'var(--space-3)',
            }}
          >
            <SleepingPurinMuffin width={160} />
            <p
              style={{
                margin: 0,
                fontSize: 'var(--text-sm)',
                color: 'var(--ink-secondary)',
                maxWidth: '38ch',
              }}
            >
              Complete your first review session to start tracking progress and
              daily streaks!
            </p>
            <button
              type="button"
              className="btn-pudding"
              onClick={onOpenStudy}
            >
              <StudyIcon size={18} />
              <span>Start Studying</span>
            </button>
          </section>
        ) : (
          <section className="surface-panel stats-section-card anim-pop-in">
            <div className="stats-section-header">
              <h2 className="stats-section-title">Deck Mastery Overview</h2>
              {reviewLogs.length === 0 && (
                <button
                  type="button"
                  className="btn-stationery"
                  style={{ minHeight: '38px', padding: '0 var(--space-3)' }}
                  onClick={onOpenStudy}
                >
                  <StudyIcon size={16} />
                  <span>Start Studying</span>
                </button>
              )}
            </div>

            <div className="stats-deck-list">
              {decks.map((deck) => {
                const deckCards = allConcepts.filter((c) => c.deckId === deck.id)
                const deckStats = computeDeckMasteryStats(deckCards)
                const pct = deckStats.masteryPct
                const tier = deckStats.isDeckMastered
                  ? 'mastered'
                  : deckStats.masteredCount > 0 || deckStats.learningCount > 0
                    ? 'learning'
                    : 'new'

                const rowContent = (
                  <>
                    <div className="stats-deck-row-top">
                      <div className="stats-deck-title-group">
                        <span
                          className="deck-folder-dot"
                          style={{ backgroundColor: deck.colorAccent }}
                          aria-hidden="true"
                        />
                        <span className="stats-deck-name">{deck.title}</span>
                      </div>
                      <div className="stats-deck-meta-group">
                        <span className="stats-mono-metric">
                          {deckStats.total}{' '}
                          {deckStats.total === 1 ? 'card' : 'cards'} · {pct}%
                        </span>
                        {deckStats.isDeckMastered && (
                          <span
                            className="deck-mastered-check deck-mastered-check--sm"
                            title="Deck 100% mastered"
                            aria-label="Deck 100% mastered"
                          >
                            <CheckIcon size={13} />
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="stability-track stability-track--stats">
                      <div
                        className="stability-fill"
                        data-tier={tier}
                        data-mastered={deckStats.isDeckMastered ? 'true' : 'false'}
                        style={{
                          width: `${deckStats.total > 0 && pct > 0 ? Math.max(4, pct) : 0}%`,
                        }}
                      />
                    </div>
                  </>
                )

                if (onOpenDeck) {
                  return (
                    <button
                      key={deck.id}
                      type="button"
                      className="card-list-row stats-deck-row stats-deck-row--interactive"
                      onClick={() => onOpenDeck(deck.id)}
                    >
                      {rowContent}
                    </button>
                  )
                }

                return (
                  <div key={deck.id} className="card-list-row stats-deck-row">
                    {rowContent}
                  </div>
                )
              })}
            </div>
          </section>
        )}
      </div>
    </main>
  )
}
