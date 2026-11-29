import { useMemo } from 'react'
import type { Concept, Deck, ReviewLog } from '../db/schema'
import { MASTERY_STABILITY_DAYS } from '../engine/testModes'
import {
  BeretStamp,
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

    let learningCount = 0
    let familiarCount = 0
    let mastered = 0
    let hasSyncedProgress = false

    for (const c of allConcepts) {
      if (c.reps > 0 || c.stability > 0) {
        hasSyncedProgress = true
      }
      if (c.stability >= MASTERY_STABILITY_DAYS) {
        mastered++
      } else if (c.stability >= 2) {
        familiarCount++
      } else {
        learningCount++
      }
    }

    return {
      reviewedToday,
      accuracyPct,
      dailyStreak,
      learningCount,
      familiarCount,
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
      <section className="stat-grid anim-pop-in">
        <div
          className="surface-panel"
          style={{
            padding: 'var(--space-4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-2)',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 800,
                fontSize: 'var(--text-xs)',
                color: 'var(--ink-secondary)',
              }}
            >
              Reviewed Today
            </div>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-2xl)',
                marginTop: '4px',
              }}
            >
              {summary.reviewedToday}
            </div>
          </div>
          <div style={{ flexShrink: 0 }}>
            <PuddingMeter wobbleKey={summary.reviewedToday} size={36} />
          </div>
        </div>

        <div
          className="surface-panel"
          style={{
            padding: 'var(--space-4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-2)',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 800,
                fontSize: 'var(--text-xs)',
                color: 'var(--ink-secondary)',
              }}
            >
              Daily Streak
            </div>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-2xl)',
                marginTop: '4px',
              }}
            >
              {summary.dailyStreak}d
            </div>
          </div>
          <div style={{ flexShrink: 0 }}>
            <PurinPawBadge size={36} />
          </div>
        </div>

        <div
          className="surface-panel"
          style={{
            padding: 'var(--space-4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-2)',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 800,
                fontSize: 'var(--text-xs)',
                color: 'var(--ink-secondary)',
              }}
            >
              Clean Recall
            </div>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-2xl)',
                color: 'var(--state-matcha)',
                marginTop: '4px',
              }}
            >
              {reviewLogs.length > 0 ? `${summary.accuracyPct}%` : '—'}
            </div>
          </div>
          <div style={{ flexShrink: 0 }}>
            <PurinCleanRecallBadge size={36} />
          </div>
        </div>

        <div
          className="surface-panel"
          style={{
            padding: 'var(--space-4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-2)',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 800,
                fontSize: 'var(--text-xs)',
                color: 'var(--ink-secondary)',
              }}
            >
              Mastered (21d+)
            </div>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-2xl)',
                color: 'var(--state-matcha)',
                marginTop: '4px',
              }}
            >
              {summary.mastered}
            </div>
          </div>
          <div
            style={{
              flexShrink: 0,
              opacity: summary.mastered > 0 ? 1 : 0.45,
            }}
          >
            <BeretStamp size={40} animate={summary.mastered > 0} />
          </div>
        </div>
      </section>

      {/* Card Mastery Breakdown */}
      <section
        className="surface-panel anim-pop-in"
        style={{
          padding: 'var(--space-5)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-3)',
        }}
      >
        <h2
          style={{
            margin: 0,
            fontFamily: 'var(--font-display)',
            fontWeight: 900,
            fontSize: 'var(--text-lg)',
          }}
        >
          Card Mastery Breakdown
        </h2>

        {[
          {
            label: 'New & Learning',
            count: summary.learningCount,
            mastered: false,
          },
          {
            label: 'Familiar',
            count: summary.familiarCount,
            mastered: false,
          },
          {
            label: 'Mastered',
            count: summary.mastered,
            mastered: true,
          },
        ].map((row) => {
          const pct =
            allConcepts.length > 0
              ? Math.round((row.count / allConcepts.length) * 100)
              : 0
          return (
            <div key={row.label}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginBottom: '6px',
                  fontSize: 'var(--text-xs)',
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontWeight: 800,
                  }}
                >
                  {row.label}
                </span>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  {row.count} ({pct}%)
                </span>
              </div>
              <div className="stability-track">
                <div
                  className="stability-fill"
                  data-mastered={row.mastered ? 'true' : 'false'}
                  style={{ width: `${row.count > 0 ? Math.max(4, pct) : 0}%` }}
                />
              </div>
            </div>
          )
        })}
      </section>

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
        <section
          className="surface-panel anim-pop-in"
          style={{
            padding: 'var(--space-5)',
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
            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-lg)',
              }}
            >
              Deck Mastery Overview
            </h2>
            {reviewLogs.length === 0 && (
              <button
                type="button"
                className="btn-pudding"
                style={{ minHeight: '38px', padding: '0 var(--space-3)' }}
                onClick={onOpenStudy}
              >
                <StudyIcon size={16} />
                <span>Start Studying</span>
              </button>
            )}
          </div>
          {decks.map((deck) => {
            const deckCards = allConcepts.filter((c) => c.deckId === deck.id)
            const avg =
              deckCards.length > 0
                ? deckCards.reduce((sum, c) => sum + c.stability, 0) /
                  deckCards.length
                : 0
            const pct = Math.min(
              100,
              Math.round((avg / MASTERY_STABILITY_DAYS) * 100),
            )
            const masteredInDeck = deckCards.filter(
              (c) => c.stability >= MASTERY_STABILITY_DAYS,
            ).length

            return (
              <div
                key={deck.id}
                className="card-list-row"
                style={{
                  flexDirection: 'column',
                  gap: '6px',
                  alignItems: 'stretch',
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
                      fontWeight: 800,
                      fontSize: 'var(--text-sm)',
                    }}
                  >
                    {deck.title}
                  </span>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-2)',
                    }}
                  >
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 'var(--text-xs)',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      {pct}% mastery
                    </span>
                    {masteredInDeck > 0 && <BeretStamp size={28} />}
                  </div>
                </div>
                <div className="stability-track">
                  <div
                    className="stability-fill"
                    data-mastered={
                      pct >= 100 ? 'true' : 'false'
                    }
                    style={{
                      width: `${deckCards.length > 0 && pct > 0 ? Math.max(4, pct) : 0}%`,
                    }}
                  />
                </div>
              </div>
            )
          })}
        </section>
      )}
    </main>
  )
}
