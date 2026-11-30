import type { State as FSRSState } from 'ts-fsrs'

export type CognitiveLevel = 'recall' | 'application' | 'comparison'

export type ExtractionLens =
  | 'exam_prep'
  | 'deep_mechanism'
  | 'syntax_procedures'

export type ReviewRating = 1 | 2 | 3 | 4

export type MasteryStatus = 'new' | 'learning' | 'mastered'

export type TestMode =
  | 'qa'
  | 'mcq'
  | 'fill_blanks'
  | 'match_pairs'
  | 'true_false'
  | 'order_items'
  | 'image_question'

export type CardFormat =
  | 'qa'
  | 'mcq'
  | 'cloze'
  | 'order'
  | 'match'
  | 'true_false'
  | 'image'

export type RenderMode = TestMode | 'cloze' | 'typed'

export interface Deck {
  id: string
  title: string
  subjectTag: string
  colorAccent: string
  createdAt: number
  updatedAt: number
}

export interface Concept {
  id: string
  deckId: string
  sourceDocHash?: string // Links back to CachedDocument if AI-extracted

  // Atomic Learning Content
  coreTerm: string
  questionPrompt: string
  idealAnswer: string
  imageDataUrl?: string // Optional attached image for Image question mode
  cardFormat?: CardFormat // Optional native authoring format
  orderedItems?: string[] // Ordered sequence steps for 'order' format
  matchPairs?: Array<{ left: string; right: string }> // Term-definition pairs for 'match' format
  isTrueAnswer?: boolean // Truth value for 'true_false' statement cards
  clozeSentence: string // Optional {{c1::target}} sentence
  plausibleDistractors: string[] // 3 realistic misconceptions for MCQ
  remediationNote: string // 1-2 sentence hint shown on miss
  cognitiveLevel: CognitiveLevel
  tags: string[]

  // ts-fsrs Scheduling State
  due: number // Unix timestamp (ms)
  stability: number
  difficulty: number
  elapsed_days: number
  scheduled_days: number
  learning_steps?: number
  reps: number
  lapses: number
  state: FSRSState // 0: New, 1: Learning, 2: Review, 3: Relearning
  last_review?: number

  // Gizmo-Style Card Mastery State (Phase 6.18)
  masteryStatus?: MasteryStatus
  lastMissedAt?: number

  createdAt: number
  updatedAt: number
}

export interface ReviewLog {
  id: string
  conceptId: string
  deckId: string
  rating: ReviewRating // 1: Again, 2: Hard, 3: Good, 4: Easy
  renderMode: RenderMode
  responseTimeMs: number
  reviewedAt: number
}

export interface CachedDocument {
  sha256: string // Primary key from crypto.subtle.digest
  fileName: string
  mimeType: string
  extractedSections: Array<{
    sectionLabel: string
    text: string
  }>
  cachedAt: number
}
