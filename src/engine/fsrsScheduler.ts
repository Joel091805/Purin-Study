import { createEmptyCard, fsrs, generatorParameters, Rating, State } from 'ts-fsrs'
import type { Card, Grade } from 'ts-fsrs'
import type { Concept, ReviewRating } from '../db/schema'

const scheduler = fsrs(
  generatorParameters({
    request_retention: 0.9,
    enable_fuzz: false,
    enable_short_term: false,
  }),
)

export const RATING_META = {
  1: { key: 'again', label: 'Again', grade: Rating.Again as Grade, shortcut: '1' },
  2: { key: 'hard', label: 'Hard', grade: Rating.Hard as Grade, shortcut: '2' },
  3: { key: 'good', label: 'Good', grade: Rating.Good as Grade, shortcut: '3' },
  4: { key: 'easy', label: 'Easy', grade: Rating.Easy as Grade, shortcut: '4' },
} as const

export interface RatingPreview {
  rating: ReviewRating
  key: 'again' | 'hard' | 'good' | 'easy'
  label: 'Again' | 'Hard' | 'Good' | 'Easy'
  shortcut: '1' | '2' | '3' | '4'
  intervalLabel: string
  nextDue: number
}

export type ConceptSchedulingPatch = Pick<
  Concept,
  | 'due'
  | 'stability'
  | 'difficulty'
  | 'elapsed_days'
  | 'scheduled_days'
  | 'learning_steps'
  | 'reps'
  | 'lapses'
  | 'state'
  | 'last_review'
  | 'updatedAt'
>

const MS_PER_MINUTE = 60_000
const MS_PER_HOUR = 3_600_000
const MS_PER_DAY = 86_400_000

export function formatInterval(dueMs: number, nowMs: number): string {
  const diffMs = Math.max(0, dueMs - nowMs)
  if (diffMs < MS_PER_MINUTE) return '<1m'
  if (diffMs < MS_PER_HOUR) {
    return `${Math.max(1, Math.round(diffMs / MS_PER_MINUTE))}m`
  }
  if (diffMs < MS_PER_DAY) {
    return `${Math.max(1, Math.round(diffMs / MS_PER_HOUR))}h`
  }
  const days = diffMs / MS_PER_DAY
  if (days < 14) {
    return `${Math.max(1, Math.round(days))}d`
  }
  if (days < 45) {
    return `${Math.round(days / 7)}w`
  }
  if (days < 365) {
    return `${Math.round(days / 30)}mo`
  }
  return `${(days / 365).toFixed(1)}y`
}

export function conceptToFsrsCard(concept: Concept, now = new Date()): Card {
  if (concept.reps === 0 && concept.state === State.New) {
    return createEmptyCard(now)
  }

  return {
    due: new Date(concept.due),
    stability: concept.stability,
    difficulty: concept.difficulty,
    scheduled_days: concept.scheduled_days,
    learning_steps: concept.learning_steps ?? 0,
    reps: concept.reps,
    lapses: concept.lapses,
    state: concept.state,
    last_review: concept.last_review ? new Date(concept.last_review) : undefined,
  }
}

export function getRatingPreviews(
  concept: Concept,
  now = new Date(),
): RatingPreview[] {
  const card = conceptToFsrsCard(concept, now)
  const recordLog = scheduler.repeat(card, now)
  const nowMs = now.getTime()

  const ratings: ReviewRating[] = [1, 2, 3, 4]
  return ratings.map((rating) => {
    const meta = RATING_META[rating]
    const item = recordLog[meta.grade]
    const nextDue = rating === 1 ? nowMs : item.card.due.getTime()
    return {
      rating,
      key: meta.key,
      label: meta.label,
      shortcut: meta.shortcut,
      intervalLabel: formatInterval(nextDue, nowMs),
      nextDue,
    }
  })
}

export function scheduleConceptReview(
  concept: Concept,
  rating: ReviewRating,
  now = new Date(),
): ConceptSchedulingPatch {
  const card = conceptToFsrsCard(concept, now)
  const meta = RATING_META[rating]
  const result = scheduler.next(card, now, meta.grade)
  const nextCard = result.card
  const nowMs = now.getTime()
  const elapsedDays = concept.last_review
    ? Math.max(0, Math.floor((nowMs - concept.last_review) / MS_PER_DAY))
    : 0

  return {
    due: rating === 1 ? nowMs : nextCard.due.getTime(),
    stability: nextCard.stability,
    difficulty: nextCard.difficulty,
    elapsed_days: elapsedDays,
    scheduled_days: nextCard.scheduled_days,
    learning_steps: nextCard.learning_steps,
    reps: nextCard.reps,
    lapses: nextCard.lapses,
    state: nextCard.state,
    last_review: nextCard.last_review ? nextCard.last_review.getTime() : nowMs,
    updatedAt: nowMs,
  }
}
