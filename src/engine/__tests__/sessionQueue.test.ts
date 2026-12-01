import { State } from 'ts-fsrs'
import { describe, expect, it } from 'vitest'
import type { Concept } from '../../db/schema'
import {
  applyReviewToSession,
  createSessionState,
  dismissPuddingBreak,
  getCurrentQueueItem,
} from '../sessionQueue'

const BASE_TIME = new Date('2026-06-01T12:00:00.000Z').getTime()
const MS_PER_DAY = 86_400_000

function makeConcept(id: string, overrides: Partial<Concept> = {}): Concept {
  return {
    id,
    deckId: 'deck_1',
    coreTerm: `Term ${id}`,
    questionPrompt: `Question for ${id}`,
    idealAnswer: `Answer for ${id}`,
    clozeSentence: '',
    plausibleDistractors: [],
    remediationNote: '',
    cognitiveLevel: 'recall',
    tags: [],
    due: BASE_TIME,
    stability: 0,
    difficulty: 0,
    elapsed_days: 0,
    scheduled_days: 0,
    learning_steps: 0,
    reps: 0,
    lapses: 0,
    state: State.New,
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
    ...overrides,
  }
}

describe('sessionQueue', () => {
  it('orders cards by learning (most recent lastMissedAt) -> new (oldest createdAt) -> mastered for both all and due scopes', () => {
    const concepts: Concept[] = [
      makeConcept('mastered_later', {
        masteryStatus: 'mastered',
        state: State.Review,
        reps: 4,
        due: BASE_TIME - 10_000,
        createdAt: BASE_TIME - 500_000,
      }),
      makeConcept('new_newer', {
        masteryStatus: 'new',
        due: BASE_TIME - 5_000,
        createdAt: BASE_TIME - 100_000,
      }),
      makeConcept('learning_older_miss', {
        masteryStatus: 'learning',
        lastMissedAt: BASE_TIME - 60_000,
        due: BASE_TIME - 20_000,
        lapses: 1,
      }),
      makeConcept('mastered_earlier', {
        masteryStatus: 'mastered',
        state: State.Review,
        reps: 3,
        due: BASE_TIME - 30_000,
        createdAt: BASE_TIME - 400_000,
      }),
      makeConcept('new_older', {
        masteryStatus: 'new',
        due: BASE_TIME - 2_000,
        createdAt: BASE_TIME - 300_000,
      }),
      makeConcept('learning_recent_miss', {
        masteryStatus: 'learning',
        lastMissedAt: BASE_TIME - 5_000,
        due: BASE_TIME - 1_000,
        lapses: 1,
      }),
    ]

    const expectedOrder = [
      'learning_recent_miss',
      'learning_older_miss',
      'new_older',
      'new_newer',
      'mastered_earlier',
      'mastered_later',
    ]

    const allSession = createSessionState(
      'deck_1',
      concepts,
      BASE_TIME,
      false,
      'all',
    )
    expect(allSession.items.map((item) => item.conceptId)).toEqual(
      expectedOrder,
    )
    expect(allSession.fellBackFromEmptyDue).toBe(false)

    const dueSession = createSessionState(
      'deck_1',
      concepts,
      BASE_TIME,
      true,
      'due',
    )
    expect(dueSession.items.map((item) => item.conceptId)).toEqual(
      expectedOrder,
    )
    expect(dueSession.fellBackFromEmptyDue).toBe(false)
  })

  it('falls back to all cards in learning-priority order when 0 cards are due and scope is unlocked', () => {
    const futureConcepts: Concept[] = [
      makeConcept('m1', {
        masteryStatus: 'mastered',
        due: BASE_TIME + 5 * MS_PER_DAY,
        createdAt: BASE_TIME - 200,
      }),
      makeConcept('l1', {
        masteryStatus: 'learning',
        lastMissedAt: BASE_TIME - 10_000,
        due: BASE_TIME + MS_PER_DAY,
        createdAt: BASE_TIME - 100,
      }),
      makeConcept('n1', {
        masteryStatus: 'new',
        due: BASE_TIME + 2 * MS_PER_DAY,
        createdAt: BASE_TIME - 300,
      }),
    ]

    // Unlocked scope (includeAllIfNoneDue = true)
    const fallbackSession = createSessionState(
      'deck_1',
      futureConcepts,
      BASE_TIME,
      true,
      'due',
    )
    expect(fallbackSession.fellBackFromEmptyDue).toBe(true)
    expect(fallbackSession.items.map((i) => i.conceptId)).toEqual([
      'l1',
      'n1',
      'm1',
    ])

    // Locked scope (includeAllIfNoneDue = false, matching lockScope: true)
    const strictSession = createSessionState(
      'deck_1',
      futureConcepts,
      BASE_TIME,
      false,
      'due',
    )
    expect(strictSession.fellBackFromEmptyDue).toBe(false)
    expect(strictSession.items).toHaveLength(0)
  })

  it('re-inserts missed cards at currentIndex + 3, opens Pudding Break, increments attemptCount, and records missedConceptIds', () => {
    const concepts = ['c1', 'c2', 'c3', 'c4', 'c5'].map((id, idx) =>
      makeConcept(id, { createdAt: BASE_TIME + idx }),
    )
    const session = createSessionState('deck_1', concepts, BASE_TIME, false, 'all')

    const review = applyReviewToSession(session, 1)
    expect(review.enteredPuddingBreak).toBe(true)
    expect(review.reinsertOffset).toBe(3)
    expect(review.nextState.puddingBreakActive).toBe(true)
    expect(review.nextState.missedConceptIds).toEqual(['c1'])
    expect(review.nextState.lastMissedConceptId).toBe('c1')
    expect(review.nextState.streak).toBe(0)
    expect(review.nextState.items).toHaveLength(6)

    // Re-inserted at currentIndex + 3 (index 3)
    const reinserted = review.nextState.items[3]
    expect(reinserted.conceptId).toBe('c1')
    expect(reinserted.attemptCount).toBe(2)
    expect(reinserted.sessionLapses).toBe(1)
    expect(reinserted.isRemediationPass).toBe(true)
    expect(reinserted.needsCleanRecall).toBe(true)

    const afterDismiss = dismissPuddingBreak(review.nextState)
    expect(afterDismiss.puddingBreakActive).toBe(false)
    expect(afterDismiss.currentIndex).toBe(1)
    expect(getCurrentQueueItem(afterDismiss)?.conceptId).toBe('c2')
  })

  it('clamps re-insertion to the queue tail when fewer than 3 cards remain', () => {
    const concepts = ['c1', 'c2'].map((id, idx) =>
      makeConcept(id, { createdAt: BASE_TIME + idx }),
    )
    const session = createSessionState('deck_1', concepts, BASE_TIME, false, 'all')

    const review = applyReviewToSession(session, 1)
    expect(review.nextState.items.map((item) => item.conceptId)).toEqual([
      'c1',
      'c2',
      'c1',
    ])
    expect(review.nextState.items[2].attemptCount).toBe(2)
    expect(review.reinsertOffset).toBe(2)
  })
})
