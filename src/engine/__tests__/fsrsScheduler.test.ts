import { State } from 'ts-fsrs'
import { describe, expect, it } from 'vitest'
import type { Concept } from '../../db/schema'
import {
  formatInterval,
  getRatingPreviews,
  scheduleConceptReview,
} from '../fsrsScheduler'

const MS_PER_DAY = 86_400_000

function makeConcept(overrides: Partial<Concept> = {}): Concept {
  const now = new Date('2026-06-01T12:00:00.000Z').getTime()
  return {
    id: 'concept_1',
    deckId: 'deck_1',
    coreTerm: 'OSPF Area 0',
    questionPrompt: 'What is the backbone area in OSPF?',
    idealAnswer: 'Area 0',
    clozeSentence: '',
    plausibleDistractors: [],
    remediationNote: '',
    cognitiveLevel: 'recall',
    tags: [],
    due: now,
    stability: 0,
    difficulty: 0,
    elapsed_days: 0,
    scheduled_days: 0,
    learning_steps: 0,
    reps: 0,
    lapses: 0,
    state: State.New,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  }
}

describe('fsrsScheduler', () => {
  const now = new Date('2026-06-01T12:00:00.000Z')
  const nowMs = now.getTime()

  it('schedules a new concept rated Good (3) at least 1 day out with enable_short_term: false', () => {
    const concept = makeConcept({ due: nowMs })
    const patch = scheduleConceptReview(concept, 3, now)

    expect(patch.scheduled_days).toBeGreaterThanOrEqual(1)
    expect(patch.due).toBeGreaterThanOrEqual(nowMs + MS_PER_DAY)
    expect(patch.reps).toBe(1)
    expect(patch.lapses).toBe(0)
    expect(patch.state).toBe(State.Review)
    expect(patch.last_review).toBe(nowMs)
  })

  it('clamps due <= now when rated Again (1)', () => {
    const concept = makeConcept({ due: nowMs })
    const patch = scheduleConceptReview(concept, 1, now)

    expect(patch.due).toBeLessThanOrEqual(nowMs)
    expect(patch.reps).toBe(1)
  })

  it('increments reps and lapses accurately across review and lapse cycles', () => {
    const fresh = makeConcept({ due: nowMs })
    const firstPass = scheduleConceptReview(fresh, 3, now)

    expect(firstPass.reps).toBe(1)
    expect(firstPass.lapses).toBe(0)

    const reviewedConcept: Concept = {
      ...fresh,
      ...firstPass,
    }
    const later = new Date(firstPass.due + MS_PER_DAY)
    const lapsePatch = scheduleConceptReview(reviewedConcept, 1, later)

    expect(lapsePatch.reps).toBe(2)
    expect(lapsePatch.lapses).toBe(1)
    expect(lapsePatch.due).toBeLessThanOrEqual(later.getTime())
    expect(lapsePatch.elapsed_days).toBeGreaterThanOrEqual(1)
  })

  it('returns formatted rating previews for all 4 ratings', () => {
    const concept = makeConcept({ due: nowMs })
    const previews = getRatingPreviews(concept, now)

    expect(previews).toHaveLength(4)
    expect(previews.map((p) => p.rating)).toEqual([1, 2, 3, 4])
    expect(previews.map((p) => p.label)).toEqual([
      'Again',
      'Hard',
      'Good',
      'Easy',
    ])
    expect(previews.map((p) => p.shortcut)).toEqual(['1', '2', '3', '4'])

    const again = previews[0]
    const good = previews[2]
    expect(again.nextDue).toBeLessThanOrEqual(nowMs)
    expect(again.intervalLabel).toBe('<1m')
    expect(good.nextDue).toBeGreaterThanOrEqual(nowMs + MS_PER_DAY)
    expect(good.intervalLabel).toMatch(/^\d+(?:d|w|mo)$/)
  })

  it('formats intervals across minute, hour, day, week, month, and year ranges', () => {
    expect(formatInterval(nowMs, nowMs)).toBe('<1m')
    expect(formatInterval(nowMs + 10 * 60_000, nowMs)).toBe('10m')
    expect(formatInterval(nowMs + 3 * 3_600_000, nowMs)).toBe('3h')
    expect(formatInterval(nowMs + 4 * MS_PER_DAY, nowMs)).toBe('4d')
    expect(formatInterval(nowMs + 21 * MS_PER_DAY, nowMs)).toBe('3w')
    expect(formatInterval(nowMs + 90 * MS_PER_DAY, nowMs)).toBe('3mo')
    expect(formatInterval(nowMs + 400 * MS_PER_DAY, nowMs)).toBe('1.1y')
  })
})
