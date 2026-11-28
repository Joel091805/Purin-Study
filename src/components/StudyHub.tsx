import { useEffect, useMemo, useState } from 'react'
import type { Concept, Deck, ReviewLog } from '../db/schema'
import { createDeck, deleteDeckCascade } from '../db/dexie'
import { MASTERY_STABILITY_DAYS } from '../engine/testModes'
import {
  BOSS_ROUND_MAX_QUESTIONS,
  BOSS_ROUND_MIN_LIBRARY_CARDS,
  countWeakSpotConcepts,
} from '../ai'
import {
  BeretStamp,
  CrownIcon,
  PeekingPurinHead,
  PeekingPurinPaws,
  PlusIcon,
  PuddingMeter,
  PurinPawBadge,
  SleepingPurinMuffin,
  StudyIcon,
  TrashIcon,
  type PurinExpression,
} from '../assets/purin'

interface StudyHubProps {
  decks: Deck[]
  allConcepts: Concept[]
  reviewLogs: ReviewLog[]
  onOpenDeck: (deckId: string) => void
  onReviewDueCards: () => void
  onStartBossRound: () => void
}

interface DeckStats {
  totalCount: number
  dueCount: number
  masteredCount: number
  masteryPct: number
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
  onOpenDeck,
  onReviewDueCards,
  onStartBossRound,
}: StudyHubProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const [showNewDeckForm, setShowNewDeckForm] = useState(false)
  const [newDeckTitle, setNewDeckTitle] = useState('')
  const [newDeckSubject, setNewDeckSubject] = useState('')
  const [creatingDeck, setCreatingDeck] = useState(false)
  const [deckToDelete, setDeckToDelete] = useState<Deck | null>(null)
  const [deletingDeck, setDeletingDeck] = useState(false)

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
      const masteryPct = Math.min(
        100,
        Math.round((avgStability / MASTERY_STABILITY_DAYS) * 100),
      )

      map.set(deck.id, {
        totalCount,
        dueCount,
        masteredCount,
        masteryPct,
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

  const handleCreateDeck = async () => {
    if (!newDeckTitle.trim() || creatingDeck) return
    setCreatingDeck(true)
    try {
      const created = await createDeck({
        title: newDeckTitle,
        subjectTag: newDeckSubject || 'Study',
      })
      setNewDeckTitle('')
      setNewDeckSubject('')
      setShowNewDeckForm(false)
      onOpenDeck(created.id)
    } finally {
      setCreatingDeck(false)
    }
  }

  const purinExpression: PurinExpression =
    allConcepts.length > 0 && totalDue === 0
      ? 'celebrate'
      : todayReviews >= 5
        ? 'streak'
        : 'focused'

  const bossRoundEligible = allConcepts.length >= BOSS_ROUND_MIN_LIBRARY_CARDS
  const weakSpotTotal = useMemo(
    () => countWeakSpotConcepts(allConcepts),
    [allConcepts],
  )
  const bossTargetCount = Math.min(allConcepts.length, BOSS_ROUND_MAX_QUESTIONS)
  const targetedWeakSpots = Math.min(weakSpotTotal, bossTargetCount)

  return (
    <main
      className="purin-stage purin-stage--wide"
      style={{ gap: 'var(--space-5)' }}
    >
      {/* Compact Daily Header Card with Peeking Purin ("Paws Over the Border") */}
      <div className="purin-peeking-card">
        <div className="peeking-purin-head-layer">
          <PeekingPurinHead expression={purinExpression} />
        </div>
        <div className="peeking-purin-paws-layer">
          <PeekingPurinPaws />
        </div>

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
              gap: 'var(--space-3)',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 'var(--space-2)',
                }}
              >
                <span className="pill-caramel">
                  <PurinPawBadge size={16} />
                  <span>{dailyStreak}d streak</span>
                </span>
                <span
                  className={totalDue > 0 ? 'pill-apricot' : 'pill-matcha'}
                >
                  {totalDue} due
                </span>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 'var(--text-xs)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  {todayReviews} reviewed today
                </span>
              </div>

              <p
                style={{
                  margin: 'var(--space-2) 0 0',
                  fontSize: 'var(--text-sm)',
                  color: 'var(--ink-secondary)',
                }}
              >
                {allConcepts.length === 0
                  ? 'Your desk is empty! Open a deck below to add your first cards.'
                  : totalDue > 0
                    ? `${totalDue} ${totalDue === 1 ? 'card' : 'cards'} ready for review across your decks.`
                    : 'Nap time! You cleared today’s stack across all decks.'}
              </p>
            </div>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 'var(--space-2)',
              }}
            >
              {totalDue > 0 && (
                <button
                  type="button"
                  className="btn-pudding"
                  onClick={onReviewDueCards}
                >
                  <StudyIcon size={18} />
                  <span>Review Due Cards</span>
                </button>
              )}

              <button
                type="button"
                className="btn-stationery"
                style={{ minHeight: '44px' }}
                onClick={() => setShowNewDeckForm((v) => !v)}
              >
                <PlusIcon size={16} />
                <span>New Deck</span>
              </button>
            </div>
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
            <PuddingMeter wobbleKey={todayReviews} size={32} />
          </div>

          {/* Inline New Deck Form */}
          {showNewDeckForm && (
            <form
              className="anim-pop-in"
              onSubmit={(e) => {
                e.preventDefault()
                void handleCreateDeck()
              }}
              style={{
                marginTop: 'var(--space-1)',
                paddingTop: 'var(--space-3)',
                borderTop: '1.5px solid var(--border-caramel)',
                display: 'flex',
                flexWrap: 'wrap',
                gap: 'var(--space-2)',
                alignItems: 'center',
              }}
            >
              <input
                type="text"
                className="input-stationery"
                style={{ flex: '2 1 200px' }}
                placeholder="Deck title (e.g., Operating Systems — Threads)"
                value={newDeckTitle}
                onChange={(e) => setNewDeckTitle(e.target.value)}
                aria-label="New deck title"
              />
              <input
                type="text"
                className="input-stationery"
                style={{ flex: '1 1 120px' }}
                placeholder="Subject tag"
                value={newDeckSubject}
                onChange={(e) => setNewDeckSubject(e.target.value)}
                aria-label="New deck subject tag"
              />
              <button
                type="submit"
                className="btn-pudding"
                disabled={!newDeckTitle.trim() || creatingDeck}
              >
                Create Deck
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Tactile Weekly Boss Round CTA (visible when user has >= 4 cards across decks) */}
      {bossRoundEligible && (
        <section
          className="card-stationery boss-round-banner anim-pop-in"
          aria-label="Weekly Boss Round"
        >
          <div className="boss-round-banner-body">
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)' }}>
              <span className="pill-caramel">
                <CrownIcon size={14} />
                <span>Weekly Boss Round</span>
              </span>
              {targetedWeakSpots > 0 ? (
                <span className="pill-apricot">
                  {targetedWeakSpots}{' '}
                  {targetedWeakSpots === 1 ? 'weak spot' : 'weak spots'} targeted
                </span>
              ) : (
                <span className="pill-matcha">
                  Top {bossTargetCount} lowest-stability cards
                </span>
              )}
            </div>
            <h2
              style={{
                margin: 'var(--space-2) 0 4px',
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-lg)',
                lineHeight: 'var(--leading-tight)',
              }}
            >
              Cross-Topic Scenario Challenge
            </h2>
            <p
              style={{
                margin: 0,
                fontSize: 'var(--text-sm)',
                color: 'var(--ink-secondary)',
                lineHeight: 'var(--leading-snug)',
              }}
            >
              {targetedWeakSpots > 0
                ? `Synthesizes up to ${bossTargetCount} scenario questions prioritizing your ${targetedWeakSpots} most-lapsed ${targetedWeakSpots === 1 ? 'concept' : 'concepts'} across all decks.`
                : `Test ${bossTargetCount} cards across your library with scenario multiple-choice questions (works online with AI or 100% offline).`}
            </p>
          </div>

          <button
            type="button"
            className="btn-pudding"
            style={{ flexShrink: 0 }}
            onClick={onStartBossRound}
          >
            <CrownIcon size={18} />
            <span>Start Boss Round</span>
          </button>
        </section>
      )}

      {/* Empty Decks State or Grid of Deck Folder Cards */}
      {decks.length === 0 ? (
        <section
          className="surface-panel anim-pop-in"
          style={{
            padding: 'var(--space-8) var(--space-6)',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 'var(--space-4)',
          }}
        >
          <SleepingPurinMuffin width={200} />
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
            Purin &amp; Muffin are waiting! Create your first deck to start
            studying.
          </p>
          <button
            type="button"
            className="btn-pudding"
            onClick={() => setShowNewDeckForm(true)}
          >
            <PlusIcon size={18} />
            <span>Create Your First Deck</span>
          </button>
        </section>
      ) : (
        <section aria-label="Study decks" className="deck-folder-grid">
          {decks.map((deck) => {
            const stats = deckStatsMap.get(deck.id) ?? {
              totalCount: 0,
              dueCount: 0,
              masteredCount: 0,
              masteryPct: 0,
            }
            const isDeckMastered =
              stats.totalCount > 0 && stats.masteryPct >= 100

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

                {/* Quick Delete Button (sibling to folder button, no nested buttons) */}
                <button
                  type="button"
                  className="deck-folder-quick-delete"
                  aria-label={`Delete deck ${deck.title}`}
                  title="Delete deck"
                  onClick={() => setDeckToDelete(deck)}
                >
                  <TrashIcon size={15} />
                </button>

                {/* Clickable Folder Body */}
                <button
                  type="button"
                  className="deck-folder-card deck-folder-button"
                  onClick={() => onOpenDeck(deck.id)}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      gap: 'var(--space-3)',
                      width: '100%',
                      paddingRight: '38px',
                    }}
                  >
                    <div style={{ minWidth: 0, textAlign: 'left' }}>
                      <h2
                        style={{
                          margin: 0,
                          fontFamily: 'var(--font-display)',
                          fontWeight: 900,
                          fontSize: 'var(--text-lg)',
                          lineHeight: 'var(--leading-tight)',
                          color: 'var(--ink-primary)',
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
                        title={`${stats.masteredCount} mastered concepts`}
                      >
                        <BeretStamp size={44} />
                      </div>
                    )}
                  </div>

                  {/* Clean Mastery % Bar */}
                  <div style={{ marginTop: 'var(--space-4)', width: '100%' }}>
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
        </section>
      )}

      {/* Quick Delete Deck Confirmation Dialog */}
      {deckToDelete && (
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
                className="btn-stationery"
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
      )}
    </main>
  )
}
