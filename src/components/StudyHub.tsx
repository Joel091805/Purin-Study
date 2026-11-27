import { useEffect, useMemo, useState } from 'react'
import type { Concept, Deck, ReviewLog } from '../db/schema'
import { MASTERY_STABILITY_DAYS } from '../engine/recallLadder'
import {
  BeretStamp,
  PeekingPurinHead,
  PeekingPurinPaws,
  PlusIcon,
  PuddingMeter,
  SleepingPurinMuffin,
  StudioIcon,
  StudyIcon,
  type PurinExpression,
} from '../assets/purin'

interface StudyHubProps {
  decks: Deck[]
  allConcepts: Concept[]
  reviewLogs: ReviewLog[]
  activeDeckId: string | null
  onStudyDeck: (deckId: string) => void
  onEditDeck: (deckId: string) => void
  onOpenStudio: () => void
}

interface DeckStats {
  totalCount: number
  dueCount: number
  masteredCount: number
  avgStability: number
  stabilityPct: number
}

function getStartOfTodayMs(): number {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function StudyHub({
  decks,
  allConcepts,
  reviewLogs,
  activeDeckId,
  onStudyDeck,
  onEditDeck,
  onOpenStudio,
}: StudyHubProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now())
    }, 60_000)
    return () => window.clearInterval(id)
  }, [])

  const { deckStatsMap, totalDue, todayReviews, dailyProgressPct } =
    useMemo(() => {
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
        const totalCount = list.length
        let dueCount = 0
        let masteredCount = 0
        let stabilitySum = 0

        for (const c of list) {
          if (c.due <= now) dueCount++
          if (c.stability >= MASTERY_STABILITY_DAYS) masteredCount++
          stabilitySum += c.stability
        }

        dueSum += dueCount
        const avgStability = totalCount > 0 ? stabilitySum / totalCount : 0
        const stabilityPct = Math.min(
          100,
          Math.round((avgStability / MASTERY_STABILITY_DAYS) * 100),
        )

        map.set(deck.id, {
          totalCount,
          dueCount,
          masteredCount,
          avgStability,
          stabilityPct,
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
      }
    }, [allConcepts, decks, nowMs, reviewLogs])

  if (decks.length === 0) {
    return (
      <main className="purin-stage" style={{ justifyContent: 'center' }}>
        <section
          className="card-stationery anim-pop-in"
          style={{
            padding: 'var(--space-8) var(--space-6)',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 'var(--space-4)',
          }}
        >
          <SleepingPurinMuffin width={210} />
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
              maxWidth: '38ch',
              color: 'var(--ink-secondary)',
              lineHeight: 'var(--leading-relaxed)',
            }}
          >
            Purin &amp; Muffin are waiting! Drop your notes to cook up a study
            deck.
          </p>
          <button
            type="button"
            className="btn-pudding"
            onClick={onOpenStudio}
          >
            <PlusIcon size={18} />
            <span>Create Your First Deck</span>
          </button>
        </section>
      </main>
    )
  }

  const purinExpression: PurinExpression =
    allConcepts.length > 0 && totalDue === 0
      ? 'celebrate'
      : todayReviews >= 5
        ? 'streak'
        : 'focused'

  return (
    <main
      className="purin-stage purin-stage--wide"
      style={{ gap: 'var(--space-5)' }}
    >
      {/* Daily Stack Summary + Peeking Purin ("Paws Over the Border") + Wobbling PuddingMeter */}
      <div className="purin-peeking-card">
        <div className="peeking-purin-head-layer">
          <PeekingPurinHead expression={purinExpression} />
        </div>
        <div className="peeking-purin-paws-layer">
          <PeekingPurinPaws />
        </div>

        <section
          className="card-stationery anim-pop-in"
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
            <div>
              <h1
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 900,
                  fontSize: 'var(--text-xl)',
                  lineHeight: 'var(--leading-tight)',
                }}
              >
                Study Hub
              </h1>
              <p
                style={{
                  margin: '4px 0 0',
                  fontSize: 'var(--text-sm)',
                  color: 'var(--ink-secondary)',
                }}
              >
                {allConcepts.length === 0
                  ? 'Your desk is empty! Open Studio to add or import your first cards.'
                  : totalDue > 0
                    ? `${totalDue} ${totalDue === 1 ? 'card' : 'cards'} due across ${decks.length} ${decks.length === 1 ? 'deck' : 'decks'} today.`
                    : 'Nap time! You cleared today’s stack across all decks.'}
              </p>
            </div>

            <button
              type="button"
              className="btn-stationery"
              style={{ minHeight: '40px' }}
              onClick={onOpenStudio}
            >
              <PlusIcon size={16} />
              <span>New Deck</span>
            </button>
          </div>

          <div
            className="pudding-meter-bar"
            aria-label={`Daily study progress ${dailyProgressPct}%`}
          >
            <div className="pudding-track">
              <div
                className="pudding-fill"
                style={{ width: `${Math.max(4, dailyProgressPct)}%` }}
              />
            </div>
            <PuddingMeter wobbleKey={todayReviews} size={34} />
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontFamily: 'var(--font-mono)',
              fontSize: 'var(--text-xs)',
              color: 'var(--ink-secondary)',
            }}
          >
            <span>{todayReviews} reviewed today</span>
            <span>{totalDue} due now</span>
          </div>

          {totalDue === 0 && allConcepts.length > 0 && (
            <div
              style={{
                marginTop: 'var(--space-2)',
                padding: 'var(--space-3) var(--space-4)',
                backgroundColor: 'var(--state-matcha-bg)',
                border: '2px solid var(--state-matcha)',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--space-4)',
              }}
            >
              <SleepingPurinMuffin width={92} />
              <div>
                <div
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontWeight: 900,
                    fontSize: 'var(--text-sm)',
                    color: 'var(--state-matcha)',
                  }}
                >
                  All caught up!
                </div>
                <p
                  style={{
                    margin: '2px 0 0',
                    fontSize: 'var(--text-xs)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  Tap any folder below to practice ahead, or add new cards in
                  Studio.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Tabbed Custard Folder Deck Cards (2-column grid at 900px+) */}
      <section aria-label="Study decks" className="deck-folder-grid">
        {decks.map((deck) => {
          const stats = deckStatsMap.get(deck.id) ?? {
            totalCount: 0,
            dueCount: 0,
            masteredCount: 0,
            avgStability: 0,
            stabilityPct: 0,
          }
          const isSelected = deck.id === activeDeckId
          const isDeckMastered =
            stats.totalCount > 0 && stats.masteredCount === stats.totalCount

          return (
            <article key={deck.id} className="deck-folder-wrapper anim-pop-in">
              {/* Custard Folder Tab */}
              <div className="deck-folder-tab">
                <span
                  className="deck-folder-dot"
                  style={{ backgroundColor: deck.colorAccent || '#F6C445' }}
                  aria-hidden="true"
                />
                <span>{deck.subjectTag}</span>
              </div>

              {/* Folder Body */}
              <div
                className="deck-folder-card"
                data-selected={isSelected ? 'true' : 'false'}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 'var(--space-3)',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <h2
                      style={{
                        margin: 0,
                        fontFamily: 'var(--font-display)',
                        fontWeight: 900,
                        fontSize: 'var(--text-lg)',
                        lineHeight: 'var(--leading-tight)',
                      }}
                    >
                      {deck.title}
                    </h2>

                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: 'var(--space-2)',
                        marginTop: 'var(--space-2)',
                      }}
                    >
                      {stats.totalCount === 0 ? (
                        <span className="pill-caramel">Empty deck</span>
                      ) : stats.dueCount > 0 ? (
                        <span className="pill-apricot">
                          {stats.dueCount} due
                        </span>
                      ) : (
                        <span className="pill-matcha">All caught up</span>
                      )}

                      <span className="pill-caramel">
                        {stats.totalCount}{' '}
                        {stats.totalCount === 1 ? 'card' : 'cards'}
                      </span>

                      {stats.masteredCount > 0 && (
                        <span className="pill-matcha">
                          {stats.masteredCount} mastered
                        </span>
                      )}
                    </div>
                  </div>

                  {stats.masteredCount > 0 && (
                    <div
                      style={{ flexShrink: 0 }}
                      title={`${stats.masteredCount} mastered concepts (21d+ stability)`}
                    >
                      <BeretStamp size={46} />
                    </div>
                  )}
                </div>

                {/* Average FSRS Stability Bar */}
                <div style={{ marginTop: 'var(--space-4)' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '6px',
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
                      Avg FSRS Stability
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                      {stats.avgStability.toFixed(1)}d / {MASTERY_STABILITY_DAYS}d
                    </span>
                  </div>
                  <div
                    className="stability-track"
                    role="progressbar"
                    aria-valuenow={stats.stabilityPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`Average stability for ${deck.title}`}
                  >
                    <div
                      className="stability-fill"
                      data-mastered={
                        isDeckMastered || stats.avgStability >= MASTERY_STABILITY_DAYS
                          ? 'true'
                          : 'false'
                      }
                      style={{
                        width: `${stats.totalCount > 0 ? Math.max(4, stats.stabilityPct) : 0}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Folder Actions */}
                <div
                  style={{
                    marginTop: 'var(--space-4)',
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
                    style={{ minHeight: '42px' }}
                    onClick={() => onEditDeck(deck.id)}
                  >
                    <StudioIcon size={16} />
                    <span>Edit Cards</span>
                  </button>

                  <button
                    type="button"
                    className="btn-pudding"
                    style={{ minHeight: '42px' }}
                    onClick={() => onStudyDeck(deck.id)}
                  >
                    <StudyIcon size={17} />
                    <span>
                      {stats.dueCount > 0
                        ? `Study (${stats.dueCount} due)`
                        : 'Open Deck'}
                    </span>
                  </button>
                </div>
              </div>
            </article>
          )
        })}
      </section>
    </main>
  )
}
