export type QuestionStylePreference =
  | 'mixed'
  | 'mcq_only'
  | 'typing_preferred'
  | 'flashcards_only'

export type CardScope = 'all' | 'shuffle_all' | 'due'

export interface QuizSettings {
  questionStyle: QuestionStylePreference
  cardScope: CardScope
}

export const DEFAULT_QUIZ_SETTINGS: QuizSettings = {
  questionStyle: 'mixed',
  cardScope: 'all',
}

const QUIZ_SETTINGS_STORAGE_KEY = 'purin_quiz_settings_v1'

const VALID_STYLES: ReadonlySet<string> = new Set<QuestionStylePreference>([
  'mixed',
  'mcq_only',
  'typing_preferred',
  'flashcards_only',
])

const VALID_SCOPES: ReadonlySet<string> = new Set<CardScope>([
  'all',
  'shuffle_all',
  'due',
])

export function loadQuizSettings(): QuizSettings {
  try {
    const raw = window.localStorage.getItem(QUIZ_SETTINGS_STORAGE_KEY)
    if (!raw) return DEFAULT_QUIZ_SETTINGS
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return DEFAULT_QUIZ_SETTINGS
    const candidate = parsed as Record<string, unknown>
    const questionStyle =
      typeof candidate.questionStyle === 'string' &&
      VALID_STYLES.has(candidate.questionStyle)
        ? (candidate.questionStyle as QuestionStylePreference)
        : DEFAULT_QUIZ_SETTINGS.questionStyle
    const cardScope =
      typeof candidate.cardScope === 'string' &&
      VALID_SCOPES.has(candidate.cardScope)
        ? (candidate.cardScope as CardScope)
        : DEFAULT_QUIZ_SETTINGS.cardScope
    return { questionStyle, cardScope }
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
