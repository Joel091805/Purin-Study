export type StudyFormat =
  | 'smart_mix'
  | 'typing'
  | 'mcq'
  | 'flashcards'
  | 'fill_blanks'
  | 'match_pairs'
  | 'true_false'
  | 'order_items'
  | 'image_question'

export type CardScope = 'due' | 'all' | 'shuffle_all'

export interface QuizSettings {
  studyFormat: StudyFormat
  cardScope: CardScope
}

export interface StudyFormatMeta {
  id: StudyFormat
  label: string
  shortLabel: string
  description: string
}

export const STUDY_FORMATS: ReadonlyArray<StudyFormatMeta> = [
  {
    id: 'smart_mix',
    label: 'Smart Mix',
    shortLabel: 'Smart Mix',
    description: 'Adapts to each card’s authored format for natural recall',
  },
  {
    id: 'typing',
    label: 'Type Answers',
    shortLabel: 'Typing',
    description: 'Typed active recall with progressive word-slot grading',
  },
  {
    id: 'mcq',
    label: 'Multiple Choice',
    shortLabel: 'MCQ',
    description: '4 options built from distractors and your decks',
  },
  {
    id: 'flashcards',
    label: 'Flip Flashcards',
    shortLabel: 'Flashcards',
    description: 'Classic 3D flip cards with Still Learning / Got It!',
  },
  {
    id: 'fill_blanks',
    label: 'Fill the Blanks',
    shortLabel: 'Fill Blanks',
    description: 'Auto-masked key words from the answer',
  },
  {
    id: 'match_pairs',
    label: 'Match Pairs',
    shortLabel: 'Match',
    description: 'Pair 4–5 questions and answers on one board',
  },
  {
    id: 'true_false',
    label: 'True or False',
    shortLabel: 'True/False',
    description: 'Decide if the displayed answer matches or is swapped',
  },
  {
    id: 'order_items',
    label: 'Order Items',
    shortLabel: 'Order',
    description: 'Tap chips to arrange answer steps in sequence',
  },
  {
    id: 'image_question',
    label: 'Image Question',
    shortLabel: 'Image',
    description: 'Study cards that include an attached image',
  },
] as const

export const DEFAULT_QUIZ_SETTINGS: QuizSettings = {
  studyFormat: 'smart_mix',
  cardScope: 'due',
}

const QUIZ_SETTINGS_STORAGE_KEY = 'purin_quiz_settings_v1'

const VALID_STUDY_FORMATS: ReadonlySet<string> = new Set<StudyFormat>([
  'smart_mix',
  'typing',
  'mcq',
  'flashcards',
  'fill_blanks',
  'match_pairs',
  'true_false',
  'order_items',
  'image_question',
])

const VALID_SCOPES: ReadonlySet<string> = new Set<CardScope>([
  'due',
  'all',
  'shuffle_all',
])

const LEGACY_STYLE_MIGRATION: Readonly<Record<string, StudyFormat>> = {
  mixed: 'smart_mix',
  mcq_only: 'mcq',
  typing_preferred: 'typing',
  flashcards_only: 'flashcards',
}

export function isValidStudyFormat(value: unknown): value is StudyFormat {
  return typeof value === 'string' && VALID_STUDY_FORMATS.has(value)
}

export function sanitizeStudyFormat(
  value: unknown,
  fallback: StudyFormat = DEFAULT_QUIZ_SETTINGS.studyFormat,
): StudyFormat {
  if (isValidStudyFormat(value)) {
    return value
  }
  if (typeof value === 'string' && value in LEGACY_STYLE_MIGRATION) {
    return LEGACY_STYLE_MIGRATION[value]
  }
  return fallback
}

export function sanitizeCardScope(
  value: unknown,
  fallback: CardScope = DEFAULT_QUIZ_SETTINGS.cardScope,
): CardScope {
  return typeof value === 'string' && VALID_SCOPES.has(value)
    ? (value as CardScope)
    : fallback
}

export function getStudyFormatMeta(format: StudyFormat): StudyFormatMeta {
  return STUDY_FORMATS.find((item) => item.id === format) ?? STUDY_FORMATS[0]
}

export function loadQuizSettings(): QuizSettings {
  try {
    const raw = window.localStorage.getItem(QUIZ_SETTINGS_STORAGE_KEY)
    if (!raw) return DEFAULT_QUIZ_SETTINGS
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return DEFAULT_QUIZ_SETTINGS
    const candidate = parsed as Record<string, unknown>

    let studyFormat = DEFAULT_QUIZ_SETTINGS.studyFormat
    if (isValidStudyFormat(candidate.studyFormat)) {
      studyFormat = candidate.studyFormat
    } else if (typeof candidate.questionStyle === 'string') {
      studyFormat = sanitizeStudyFormat(
        candidate.questionStyle,
        DEFAULT_QUIZ_SETTINGS.studyFormat,
      )
    }

    const cardScope = sanitizeCardScope(
      candidate.cardScope,
      DEFAULT_QUIZ_SETTINGS.cardScope,
    )

    return { studyFormat, cardScope }
  } catch {
    return DEFAULT_QUIZ_SETTINGS
  }
}

export function saveQuizSettings(settings: QuizSettings): void {
  try {
    window.localStorage.setItem(
      QUIZ_SETTINGS_STORAGE_KEY,
      JSON.stringify(settings),
    )
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
