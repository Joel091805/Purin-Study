import { useEffect, useMemo, useState } from 'react'
import type { Concept, Deck, ReviewLog } from '../db/schema'
import { deleteDeckCascade } from '../db/dexie'
import { MASTERY_STABILITY_DAYS } from '../engine/testModes'
import { triggerHaptic } from '../platform'
import {
  BeretStamp,
  PlusIcon,
  PuddingMeterTrack,
  PurinPawBadge,
  PurinSticker,
  SleepingPurinMuffin,
  StudyIcon,
  TrashIcon,
} from '../assets/purin'

interface StudyHubProps {
  decks: Deck[]
  allConcepts: Concept[]
  reviewLogs: ReviewLog[]
  onOpenDeck: (deckId: string) => void
  onReviewDueCards: (subjectFilter?: string) => void
  onOpenNewDeck: () => void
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
  onOpenNewDeck,
}: StudyHubProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null)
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
          <div
            className={
              scopedDue === 0 ? 'daily-strip-relax-row' : 'daily-strip-main'
            }
          >
            {scopedDue === 0 && (
              <PurinSticker
                name="relaxing"
                size={76}
                animation="relax"
                alt="Pompompurin relaxing with headphones"
              />
            )}

            <div className="daily-strip-main">
              <div className="daily-strip-badges">
                <span className="pill-caramel">
                  <PurinPawBadge size={15} />
                  <span>{dailyStreak}d streak</span>
                </span>
                <span className={scopedDue > 0 ? 'pill-apricot' : 'pill-matcha'}>
                  {scopedDue > 0 ? `${scopedDue} due` : caughtUpLabel}
                </span>
                <span className="daily-strip-meta">
                  {todayReviews} today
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

                  {/* Clickable Tactile Folder Body */}
                  <button
                    type="button"
                    className="deck-folder-card deck-folder-button"
                    onClick={() => {
                      triggerHaptic('light')
                      onOpenDeck(deck.id)
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: 'var(--space-2)',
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
                            gap: '6px',
                            marginTop: 'var(--space-2)',
                          }}
                        >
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

                      {stats.masteredCount > 0 && (
                        <div
                          style={{ flexShrink: 0 }}
                          title={`${stats.masteredCount} mastered concepts`}
                        >
                          <BeretStamp size={40} />
                        </div>
                      )}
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
      )}
    </main>
  )
}
