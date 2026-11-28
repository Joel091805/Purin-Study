import type { Concept, ReviewRating } from '../db/schema'
import type { CardScope } from '../platform'

export interface QueueItem {
  /** Unique key per occurrence in the session queue */
  entryId: string
  conceptId: string
  sessionLapses: number
  needsCleanRecall: boolean
  isRemediationPass: boolean
}

export interface SessionState {
  deckId: string
  items: QueueItem[]
  currentIndex: number
  /** Distinct concept IDs that have achieved clean recall in this session */
  clearedConceptIds: string[]
  /** Distinct concept IDs originally queued in this session */
  initialConceptCount: number
  streak: number
  totalReviews: number
  puddingBreakActive: boolean
  lastMissedConceptId: string | null
  lastReinsertOffset: number | null
}

const REINSERT_SLOTS_AHEAD = 3

function shuffleArray<T>(items: readonly T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = result[i]
    result[i] = result[j]
    result[j] = tmp
  }
  return result
}

export function createSessionState(
  deckId: string,
  concepts: Concept[],
  now = Date.now(),
  includeAllIfNoneDue = false,
  scope?: CardScope,
): SessionState {
  let ordered: Concept[]

  if (scope === 'all') {
    ordered = [...concepts].sort((a, b) => a.createdAt - b.createdAt)
  } else if (scope === 'shuffle_all') {
    ordered = shuffleArray(concepts)
  } else if (scope === 'due') {
    ordered = concepts
      .filter((c) => c.due <= now)
      .sort((a, b) => {
        if (a.due !== b.due) return a.due - b.due
        if (a.lapses !== b.lapses) return b.lapses - a.lapses
        return a.createdAt - b.createdAt
      })
  } else {
    const dueConcepts = concepts.filter((c) => c.due <= now)
    const selected =
      dueConcepts.length > 0
        ? dueConcepts
        : includeAllIfNoneDue
          ? concepts
          : []

    // Sort: overdue/due earlier first, then higher lapses, then newest created
    ordered = [...selected].sort((a, b) => {
      if (a.due !== b.due) return a.due - b.due
      if (a.lapses !== b.lapses) return b.lapses - a.lapses
      return a.createdAt - b.createdAt
    })
  }

  const items: QueueItem[] = ordered.map((concept, idx) => ({
    entryId: `${concept.id}_init_${idx}`,
    conceptId: concept.id,
    sessionLapses: 0,
    needsCleanRecall: false,
    isRemediationPass: false,
  }))

  return {
    deckId,
    items,
    currentIndex: 0,
    clearedConceptIds: [],
    initialConceptCount: ordered.length,
    streak: 0,
    totalReviews: 0,
    puddingBreakActive: false,
    lastMissedConceptId: null,
    lastReinsertOffset: null,
  }
}

export function getCurrentQueueItem(state: SessionState): QueueItem | null {
  if (state.currentIndex < 0 || state.currentIndex >= state.items.length) {
    return null
  }
  return state.items[state.currentIndex]
}

export function isSessionComplete(state: SessionState): boolean {
  return (
    state.initialConceptCount > 0 &&
    state.currentIndex >= state.items.length
  )
}

export interface SessionReviewResult {
  nextState: SessionState
  enteredPuddingBreak: boolean
  reinsertOffset: number | null
}

/**
 * Unlimited-hearts "Pudding Break" remediation state machine:
 * - Rating 1 (Again): increments sessionLapses, re-inserts a remediation copy
 *   at currentIndex + 3 (clamped to end of queue, strictly after currentIndex),
 *   and requires one clean unassisted recall before session completion.
 * - Rating 2–4 (Hard/Good/Easy): marks the concept cleared for this session
 *   and advances the queue.
 */
export function applyReviewToSession(
  state: SessionState,
  rating: ReviewRating,
): SessionReviewResult {
  const current = getCurrentQueueItem(state)
  if (!current) {
    return { nextState: state, enteredPuddingBreak: false, reinsertOffset: null }
  }

  const nextItems = [...state.items]

  if (rating === 1) {
    const nextLapses = current.sessionLapses + 1
    // Insert at currentIndex + 3 (or at the tail if fewer than 3 cards remain)
    const desiredIndex = state.currentIndex + REINSERT_SLOTS_AHEAD
    const insertIndex = Math.min(desiredIndex, nextItems.length)
    const actualOffset = Math.max(1, insertIndex - state.currentIndex)

    const remediationItem: QueueItem = {
      entryId: `${current.conceptId}_rem_${nextLapses}_${state.totalReviews + 1}`,
      conceptId: current.conceptId,
      sessionLapses: nextLapses,
      needsCleanRecall: true,
      isRemediationPass: true,
    }

    nextItems.splice(insertIndex, 0, remediationItem)

    // Remove from clearedConceptIds if it somehow was there (must earn clean recall)
    const clearedConceptIds = state.clearedConceptIds.filter(
      (id) => id !== current.conceptId,
    )

    return {
      enteredPuddingBreak: true,
      reinsertOffset: actualOffset,
      nextState: {
        ...state,
        items: nextItems,
        clearedConceptIds,
        streak: 0,
        totalReviews: state.totalReviews + 1,
        puddingBreakActive: true,
        lastMissedConceptId: current.conceptId,
        lastReinsertOffset: actualOffset,
      },
    }
  }

  // Clean recall (Hard / Good / Easy)
  const clearedSet = new Set(state.clearedConceptIds)
  clearedSet.add(current.conceptId)

  return {
    enteredPuddingBreak: false,
    reinsertOffset: null,
    nextState: {
      ...state,
      items: nextItems,
      currentIndex: state.currentIndex + 1,
      clearedConceptIds: Array.from(clearedSet),
      streak: state.streak + 1,
      totalReviews: state.totalReviews + 1,
      puddingBreakActive: false,
      lastMissedConceptId: null,
      lastReinsertOffset: null,
    },
  }
}

/**
 * Advances past a card after the user finishes reading the inline Pudding Break drawer.
 */
export function dismissPuddingBreak(state: SessionState): SessionState {
  if (!state.puddingBreakActive) return state
  return {
    ...state,
    currentIndex: state.currentIndex + 1,
    puddingBreakActive: false,
  }
}
