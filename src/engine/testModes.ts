import type { CardFormat, Concept, TestMode } from '../db/schema'
import type { QuestionStylePreference } from '../platform'

export const MASTERY_STABILITY_DAYS = 21

export const DEFAULT_TEST_MODE: TestMode = 'qa'

/**
 * Returns true if a raw answer string is strictly the boolean literal "true" or "false"
 * (case-insensitive, trimmed).
 */
export function isBooleanAnswerText(value: string): boolean {
  const lower = value.trim().toLowerCase()
  return lower === 'true' || lower === 'false'
}

/**
 * Strict guard identifying native True/False concepts (either authored as `cardFormat: 'true_false'`
 * or having a strictly boolean `"True"` / `"False"` idealAnswer).
 * Used to keep boolean cards completely isolated from Q&A/MCQ/Match Pairs distractor pools.
 */
export function isBooleanConcept(concept: Concept): boolean {
  if (concept.cardFormat === 'true_false') return true
  return isBooleanAnswerText(concept.idealAnswer)
}

const EXAM_FORMAT_NOISE_TAG_RE =
  /^(?:(?:modified\s+)?true\s*(?:or|\/|&)\s*false|t\s*\/\s*f|identification|matching(?:\s+type)?|multiple\s+choice|mcq|enumeration|fill\s+in\s+the\s+blanks?|fill\s+blanks?|q\s*(?:&|and|\/)\s*a|essay|short\s+answer)$/i

/**
 * Returns true for generic exam-section formatting headers (e.g. "Identification",
 * "Matching Type", "True or False", "Multiple Choice", "Enumeration", "Q&A")
 * that should never pollute study topic tags or Deck Detail filter pills.
 */
export function isExamFormatNoiseTag(tag: string): boolean {
  const cleaned = tag.replace(/\s+/g, ' ').trim()
  if (!cleaned) return false
  return EXAM_FORMAT_NOISE_TAG_RE.test(cleaned)
}

/**
 * Strips empty, duplicate, and exam-format noise tags, preserving only clean study topic/chapter tags.
 */
export function filterCleanStudyTags(
  tags: readonly string[] | undefined,
): string[] {
  if (!tags || tags.length === 0) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of tags) {
    const trimmed = raw.replace(/\s+/g, ' ').trim()
    if (!trimmed || isExamFormatNoiseTag(trimmed)) continue
    const key = trimmed.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(trimmed)
  }
  return result
}

const VALID_TEST_MODE_SET: ReadonlySet<string> = new Set<TestMode>([
  'qa',
  'mcq',
  'fill_blanks',
  'match_pairs',
  'true_false',
  'order_items',
  'image_question',
])

export function isValidTestMode(value: unknown): value is TestMode {
  return typeof value === 'string' && VALID_TEST_MODE_SET.has(value)
}

export function sanitizeTestMode(
  value: unknown,
  fallback: TestMode = DEFAULT_TEST_MODE,
): TestMode {
  return isValidTestMode(value) ? value : fallback
}

export interface CardFormatMeta {
  id: CardFormat
  label: string
  shortLabel: string
  testMode: TestMode
}

export const CARD_FORMATS: ReadonlyArray<CardFormatMeta> = [
  { id: 'qa', label: 'Q&A (Default)', shortLabel: 'Q&A', testMode: 'qa' },
  {
    id: 'mcq',
    label: 'Multiple Choice',
    shortLabel: 'Multiple Choice',
    testMode: 'mcq',
  },
  {
    id: 'cloze',
    label: 'Fill the blanks',
    shortLabel: 'Fill Blanks',
    testMode: 'fill_blanks',
  },
  {
    id: 'order',
    label: 'Order items',
    shortLabel: 'Order Items',
    testMode: 'order_items',
  },
  {
    id: 'match',
    label: 'Match pairs',
    shortLabel: 'Match Pairs',
    testMode: 'match_pairs',
  },
  {
    id: 'true_false',
    label: 'True or False',
    shortLabel: 'True / False',
    testMode: 'true_false',
  },
  {
    id: 'image',
    label: 'Image question',
    shortLabel: 'Image Q&A',
    testMode: 'image_question',
  },
] as const

export function getCardFormatMeta(format?: CardFormat): CardFormatMeta {
  return CARD_FORMATS.find((f) => f.id === format) ?? CARD_FORMATS[0]
}

export function cardFormatToTestMode(format?: CardFormat): TestMode {
  return getCardFormatMeta(format).testMode
}

export function testModeToCardFormat(mode: TestMode): CardFormat {
  return CARD_FORMATS.find((f) => f.testMode === mode)?.id ?? 'qa'
}

const MIXED_GENERAL_MODES: ReadonlyArray<TestMode> = [
  'qa',
  'mcq',
  'fill_blanks',
  'true_false',
] as const

/**
 * Resolves the effective rendering mode for a card during study:
 * - Any non-default sessionMode ('mcq', 'fill_blanks', 'match_pairs', etc.) acts as an explicit override.
 * - In default 'qa' sessionMode, applies the user's preferred QuestionStylePreference:
 *   - 'flashcards_only': classic 3D flip cards ('qa' or 'image_question')
 *   - 'mcq_only': always 'mcq'
 *   - 'typing_preferred': typed 'qa' and 'fill_blanks'
 *   - 'mixed': uses each card's authored cardFormat, or blends qa/mcq/fill_blanks/true_false for general cards
 */
export function resolveEffectiveTestMode(
  concept: Concept,
  sessionMode: TestMode,
  questionStyle: QuestionStylePreference = 'mixed',
  entrySeed = '',
): TestMode {
  const safeSessionMode = sanitizeTestMode(sessionMode, DEFAULT_TEST_MODE)
  if (safeSessionMode !== 'qa') {
    return safeSessionMode
  }

  if (questionStyle === 'flashcards_only') {
    return concept.imageDataUrl ? 'image_question' : 'qa'
  }

  if (questionStyle === 'mcq_only') {
    return 'mcq'
  }

  if (questionStyle === 'typing_preferred') {
    if (concept.cardFormat === 'cloze') {
      return 'fill_blanks'
    }
    const pick = hashString(`typing_pref::${entrySeed}::${concept.id}`) % 2
    return pick === 0 ? 'qa' : 'fill_blanks'
  }

  // 'mixed': honor structured cardFormat if authored, else blend 4 core quiz types
  if (concept.cardFormat && concept.cardFormat !== 'qa') {
    if (
      concept.cardFormat === 'order' &&
      concept.orderedItems &&
      concept.orderedItems.length >= 2
    ) {
      return 'order_items'
    }
    if (
      concept.cardFormat === 'match' &&
      concept.matchPairs &&
      concept.matchPairs.length >= 2
    ) {
      return 'match_pairs'
    }
    if (isBooleanConcept(concept)) {
      return 'true_false'
    }
    if (concept.cardFormat === 'mcq') {
      return 'mcq'
    }
    if (concept.cardFormat === 'cloze') {
      return 'fill_blanks'
    }
    if (concept.cardFormat === 'image') {
      return 'image_question'
    }
  }

  if (isBooleanConcept(concept)) {
    return 'true_false'
  }

  const mixedIdx =
    hashString(`mixed_style::${entrySeed}::${concept.id}`) %
    MIXED_GENERAL_MODES.length
  return MIXED_GENERAL_MODES[mixedIdx] ?? 'qa'
}

export interface TestModeMeta {
  id: TestMode
  label: string
  shortLabel: string
  description: string
  isAutoGraded: boolean
}

export const TEST_MODES: ReadonlyArray<TestModeMeta> = [
  {
    id: 'qa',
    label: 'Q&A (Default)',
    shortLabel: 'Q&A',
    description: 'Typed active recall with instant grading (flip cards in settings)',
    isAutoGraded: true,
  },
  {
    id: 'mcq',
    label: 'Multiple Choice',
    shortLabel: 'Multiple Choice',
    description: '4 options built from distractors or deck cards',
    isAutoGraded: true,
  },
  {
    id: 'fill_blanks',
    label: 'Fill the blanks',
    shortLabel: 'Fill Blanks',
    description: 'Auto-masked key words from the answer',
    isAutoGraded: true,
  },
  {
    id: 'match_pairs',
    label: 'Match pairs',
    shortLabel: 'Match Pairs',
    description: 'Pair 4–5 questions and answers on one board',
    isAutoGraded: true,
  },
  {
    id: 'true_false',
    label: 'True or False',
    shortLabel: 'True / False',
    description: 'Decide if the displayed answer matches or is swapped',
    isAutoGraded: true,
  },
  {
    id: 'order_items',
    label: 'Order items',
    shortLabel: 'Order Items',
    description: 'Tap chips to arrange answer steps in sequence',
    isAutoGraded: true,
  },
  {
    id: 'image_question',
    label: 'Image question',
    shortLabel: 'Image Q&A',
    description: 'Study cards that include an attached image',
    isAutoGraded: false,
  },
] as const

export function getTestModeMeta(mode: TestMode): TestModeMeta {
  return TEST_MODES.find((m) => m.id === mode) ?? TEST_MODES[0]
}

export interface McqChoice {
  id: string
  text: string
  isCorrect: boolean
  shortcut: '1' | '2' | '3' | '4'
}

export type FillBlankSegment =
  | { kind: 'text'; value: string }
  | { kind: 'blank'; index: number; target: string }

export interface FillBlanksChallenge {
  segments: FillBlankSegment[]
  targets: string[]
  sourceText: string
}

export interface FillBlanksEvaluation {
  isCorrect: boolean
  blankResults: boolean[]
}

export interface MatchBoardItem {
  id: string
  conceptId: string
  text: string
}

export interface MatchPairsBoard {
  conceptIds: string[]
  leftItems: MatchBoardItem[]
  rightItems: MatchBoardItem[]
}

export interface TrueFalseChallenge {
  proposedAnswer: string | null
  expectedIsTrue: boolean
  actualAnswer: string
  isNativeStatement: boolean
}

export interface OrderChip {
  id: string
  correctIndex: number
  text: string
}

export interface OrderItemsChallenge {
  correctOrder: OrderChip[]
  shuffledChips: OrderChip[]
}

const CLOZE_MARKER_REGEX = /\{\{c\d+::([^}]+)\}\}/g

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'being',
  'of',
  'to',
  'in',
  'on',
  'for',
  'and',
  'or',
  'by',
  'with',
  'that',
  'this',
  'these',
  'those',
  'it',
  'its',
  'as',
  'at',
  'from',
  'into',
  'than',
  'then',
  'when',
  'which',
  'who',
  'will',
  'can',
  'must',
  'also',
  'each',
  'both',
  'only',
  'not',
  'all',
  'any',
  'has',
  'have',
  'had',
  'does',
  'do',
  'did',
  'so',
  'if',
  'but',
  'while',
  'until',
  'unless',
  'between',
  'across',
  'through',
  'without',
])

export function normalizeForComparison(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

function hashString(input: string): number {
  let hash = 2166136261
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function seededShuffle<T>(items: readonly T[], seedKey: string): T[] {
  const result = [...items]
  let state = hashString(seedKey) || 1
  for (let i = result.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const j = state % (i + 1)
    const tmp = result[i]
    result[i] = result[j]
    result[j] = tmp
  }
  return result
}

export function computeLevenshteinSimilarity(a: string, b: string): number {
  if (a === b) return 1
  if (!a.length || !b.length) return 0

  const m = a.length
  const n = b.length
  let prev = new Array<number>(n + 1)
  let curr = new Array<number>(n + 1)

  for (let j = 0; j <= n; j++) prev[j] = j

  for (let i = 1; i <= m; i++) {
    curr[0] = i
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
    }
    const swap = prev
    prev = curr
    curr = swap
  }

  const distance = prev[n]
  return Math.max(0, 1 - distance / Math.max(m, n))
}

const POLARITY_SWAPS: ReadonlyArray<readonly [string, string]> = [
  ['true', 'false'],
  ['increase', 'decrease'],
  ['increases', 'decreases'],
  ['increasing', 'decreasing'],
  ['higher', 'lower'],
  ['more', 'less'],
  ['always', 'never'],
  ['before', 'after'],
  ['input', 'output'],
  ['client', 'server'],
  ['public', 'private'],
  ['active', 'passive'],
  ['synchronous', 'asynchronous'],
  ['positive', 'negative'],
  ['internal', 'external'],
  ['static', 'dynamic'],
  ['local', 'global'],
  ['maximum', 'minimum'],
  ['ascending', 'descending'],
  ['encrypt', 'decrypt'],
  ['open', 'closed'],
  ['enable', 'disable'],
  ['enabled', 'disabled'],
  ['start', 'end'],
  ['first', 'last'],
] as const

const FALLBACK_STUDY_DISTRACTORS: ReadonlyArray<string> = [
  'None of the above',
  'All of the above',
  'Cannot be determined from this card',
  'Not applicable to this concept',
  'Both statements apply equally',
] as const

function applyCaseLike(source: string, replacement: string): string {
  if (source === source.toUpperCase() && source !== source.toLowerCase()) {
    return replacement.toUpperCase()
  }
  if (/^[A-Z]/.test(source)) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1)
  }
  return replacement
}

function generateStructuralDistractors(
  ideal: string,
  seedKey: string,
): string[] {
  const candidates: string[] = []

  // 1. Numeric / date / percentage perturbations
  const numMatch = ideal.match(/-?\d+(?:\.\d+)?/)
  if (numMatch && numMatch.index !== undefined) {
    const rawNum = numMatch[0]
    const parsed = Number(rawNum)
    if (Number.isFinite(parsed)) {
      const decimals = rawNum.includes('.')
        ? rawNum.split('.')[1]?.length ?? 0
        : 0
      const deltas =
        Math.abs(parsed) >= 1000
          ? [1, -1, 10, -10]
          : Math.abs(parsed) >= 100
            ? [10, -10, 5, -5]
            : Math.abs(parsed) >= 10
              ? [2, -2, 5, -1]
              : decimals > 0
                ? [0.5, -0.5, 1, -1]
                : [1, -1, 2, 3]

      for (const delta of deltas) {
        const nextVal = parsed + delta
        if (parsed >= 0 && nextVal < 0) continue
        const formatted =
          decimals > 0 ? nextVal.toFixed(decimals) : String(Math.round(nextVal))
        const perturbed =
          ideal.slice(0, numMatch.index) +
          formatted +
          ideal.slice(numMatch.index + rawNum.length)
        candidates.push(perturbed)
      }
    }
  }

  // 2. Polarity / antonym swaps
  for (const [wordA, wordB] of POLARITY_SWAPS) {
    const regexA = new RegExp(`\\b${wordA}\\b`, 'i')
    const regexB = new RegExp(`\\b${wordB}\\b`, 'i')
    if (regexA.test(ideal)) {
      candidates.push(
        ideal.replace(regexA, (m) => applyCaseLike(m, wordB)),
      )
    } else if (regexB.test(ideal)) {
      candidates.push(
        ideal.replace(regexB, (m) => applyCaseLike(m, wordA)),
      )
    }
  }

  // 3. Deterministic fallback study choices
  const shuffledFallbacks = seededShuffle(
    FALLBACK_STUDY_DISTRACTORS,
    `mcq_fallback::${seedKey}`,
  )
  candidates.push(...shuffledFallbacks)

  return candidates
}

/**
 * Multiple Choice builder (3-tier offline fallback):
 * - Native boolean concepts render cleanly as a 2-option True / False choice
 *   (never mixing entity names with "True"/"False").
 * - Non-boolean concepts strictly exclude boolean concepts and "True"/"False" literals
 *   from all distractor tiers, always producing 4 distinct non-boolean options:
 *   1. Saved concept.plausibleDistractors first.
 *   2. Other non-boolean concepts in the same deck, then across all decks in Dexie.
 *   3. Plausible offline structural distractors (perturbed numbers/dates, polarity swaps, fallback choices).
 */
export function buildMcqChoices(
  concept: Concept,
  deckConcepts: readonly Concept[],
  seedKey: string,
  allConcepts?: readonly Concept[],
): McqChoice[] {
  if (isBooleanConcept(concept)) {
    const expectedIsTrue =
      concept.isTrueAnswer ??
      (concept.idealAnswer.trim().toLowerCase() === 'true')
    return [
      {
        id: 'tf_true',
        text: 'True',
        isCorrect: expectedIsTrue,
        shortcut: '1',
      },
      {
        id: 'tf_false',
        text: 'False',
        isCorrect: !expectedIsTrue,
        shortcut: '2',
      },
    ]
  }

  const ideal = concept.idealAnswer.trim()
  if (!ideal) return []

  const seen = new Set<string>()
  const normIdeal = normalizeForComparison(ideal)
  if (normIdeal) seen.add(normIdeal)

  const distractors: string[] = []
  const tryAdd = (raw: string): boolean => {
    const trimmed = raw.trim()
    if (!trimmed || isBooleanAnswerText(trimmed)) return false
    const norm = normalizeForComparison(trimmed)
    if (!norm || seen.has(norm)) return false
    seen.add(norm)
    distractors.push(trimmed)
    return distractors.length === 3
  }

  // Tier 1: Saved plausibleDistractors (excluding boolean literals)
  for (const raw of concept.plausibleDistractors) {
    if (tryAdd(raw)) break
  }

  // Tier 2a: Other non-boolean concepts in the same deck
  if (distractors.length < 3) {
    const sameDeckOthers = seededShuffle(
      deckConcepts.filter((c) => c.id !== concept.id && !isBooleanConcept(c)),
      `mcq_pool::${seedKey}::${concept.id}`,
    )
    for (const other of sameDeckOthers) {
      if (tryAdd(other.idealAnswer)) break
    }
  }

  // Tier 2b: Other non-boolean concepts across all decks in Dexie
  if (distractors.length < 3 && allConcepts && allConcepts.length > 0) {
    const crossDeckOthers = seededShuffle(
      allConcepts.filter(
        (c) =>
          c.id !== concept.id &&
          c.deckId !== concept.deckId &&
          !isBooleanConcept(c),
      ),
      `mcq_global_pool::${seedKey}::${concept.id}`,
    )
    for (const other of crossDeckOthers) {
      if (tryAdd(other.idealAnswer)) break
    }
  }

  // Tier 3: Offline structural distractors so MCQ always renders 4 distinct non-boolean options
  if (distractors.length < 3) {
    const structural = generateStructuralDistractors(
      ideal,
      `${seedKey}::${concept.id}`,
    )
    for (const candidate of structural) {
      if (tryAdd(candidate)) break
    }
  }

  const rawItems = [
    { id: 'ideal', text: ideal, isCorrect: true },
    ...distractors.map((text, idx) => ({
      id: `dist_${idx}`,
      text,
      isCorrect: false,
    })),
  ]

  const shuffled = seededShuffle(rawItems, `mcq_order::${seedKey}::${concept.id}`)
  const shortcuts: ReadonlyArray<'1' | '2' | '3' | '4'> = ['1', '2', '3', '4']

  return shuffled.map((item, idx) => ({
    ...item,
    shortcut: shortcuts[idx] ?? '4',
  }))
}

/**
 * Extracts all {{c1::...}} highlighted target phrases from concept.clozeSentence
 * when present, falling back to [concept.idealAnswer].
 */
export function extractQaTargetPhrases(concept: Concept): string[] {
  const cloze = concept.clozeSentence.trim()
  if (cloze) {
    const phrases: string[] = []
    for (const match of cloze.matchAll(CLOZE_MARKER_REGEX)) {
      const phrase = match[1]?.trim()
      if (phrase) phrases.push(phrase)
    }
    if (phrases.length > 0) {
      return phrases
    }
  }
  const ideal = concept.idealAnswer.trim()
  return ideal ? [ideal] : []
}

function isFuzzyPhraseMatch(actual: string, expected: string): boolean {
  if (!actual || !expected) return false
  if (actual === expected) return true
  const sim = computeLevenshteinSimilarity(actual, expected)
  const threshold = expected.length >= 7 ? 0.78 : 0.82
  return sim >= threshold
}

function containsFuzzyPhrase(
  actualWords: readonly string[],
  expected: string,
): boolean {
  const expectedWords = expected.split(' ').filter(Boolean)
  if (expectedWords.length === 0 || actualWords.length === 0) return false
  const k = expectedWords.length
  const minWin = Math.max(1, k - 1)
  const maxWin = Math.min(actualWords.length, k + 1)

  for (let win = minWin; win <= maxWin; win++) {
    for (let i = 0; i <= actualWords.length - win; i++) {
      const slice = actualWords.slice(i, i + win).join(' ')
      if (isFuzzyPhraseMatch(slice, expected)) {
        return true
      }
    }
  }
  return false
}

/**
 * Grades typed Q&A input against extractQaTargetPhrases(concept) (or a raw string)
 * with Unicode NFD diacritic stripping, case/punctuation/whitespace normalization,
 * fuzzy typo tolerance, and multi-target phrase support.
 */
export function evaluateTypedQa(
  userInput: string,
  targetOrConcept: Concept | string,
): boolean {
  const actual = normalizeForComparison(userInput)
  if (!actual) return false

  const targets =
    typeof targetOrConcept === 'string'
      ? [targetOrConcept]
      : extractQaTargetPhrases(targetOrConcept)
  const normalizedTargets = targets
    .map((t) => normalizeForComparison(t))
    .filter(Boolean)

  if (normalizedTargets.length === 0) return false

  // Single target phrase (either 1 highlighted phrase or full idealAnswer)
  if (normalizedTargets.length === 1) {
    if (isFuzzyPhraseMatch(actual, normalizedTargets[0])) return true
    if (typeof targetOrConcept !== 'string') {
      const fullIdeal = normalizeForComparison(targetOrConcept.idealAnswer)
      if (fullIdeal && isFuzzyPhraseMatch(actual, fullIdeal)) return true
    }
    return false
  }

  // Multi-target: match combined targets or full idealAnswer directly
  const combinedExpected = normalizedTargets.join(' ')
  if (isFuzzyPhraseMatch(actual, combinedExpected)) return true
  if (typeof targetOrConcept !== 'string') {
    const fullIdeal = normalizeForComparison(targetOrConcept.idealAnswer)
    if (fullIdeal && isFuzzyPhraseMatch(actual, fullIdeal)) return true
  }

  // Multi-target: delimiter-separated segments (comma, semicolon, slash, newline, or "and")
  const userSegments = userInput
    .split(/[,;\n/|]+|\band\b/i)
    .map((seg) => normalizeForComparison(seg))
    .filter(Boolean)

  if (userSegments.length >= normalizedTargets.length) {
    const usedIndices = new Set<number>()
    const allSegmentsMatched = normalizedTargets.every((expected) => {
      const matchIdx = userSegments.findIndex(
        (seg, idx) => !usedIndices.has(idx) && isFuzzyPhraseMatch(seg, expected),
      )
      if (matchIdx === -1) return false
      usedIndices.add(matchIdx)
      return true
    })
    if (allSegmentsMatched) return true
  }

  // Multi-target: sliding-window word match across the typed response
  const actualWords = actual.split(' ').filter(Boolean)
  return normalizedTargets.every((expected) =>
    containsFuzzyPhrase(actualWords, expected),
  )
}

/**
 * Fill the blanks builder:
 * - Uses existing {{c1::...}} markers in clozeSentence if present.
 * - Otherwise automatically masks 1–2 key words from idealAnswer without manual markup.
 */
export function buildFillBlanksChallenge(
  concept: Concept,
  seedKey: string,
): FillBlanksChallenge {
  const clozeText = concept.clozeSentence.trim()
  if (clozeText) {
    const segments: FillBlankSegment[] = []
    const targets: string[] = []
    let lastIndex = 0

    for (const match of clozeText.matchAll(CLOZE_MARKER_REGEX)) {
      const matchIndex = match.index ?? 0
      const target = match[1]?.trim() ?? ''
      if (!target) continue

      if (matchIndex > lastIndex) {
        segments.push({
          kind: 'text',
          value: clozeText.slice(lastIndex, matchIndex),
        })
      }
      segments.push({
        kind: 'blank',
        index: targets.length,
        target,
      })
      targets.push(target)
      lastIndex = matchIndex + match[0].length
    }

    if (targets.length > 0) {
      if (lastIndex < clozeText.length) {
        segments.push({
          kind: 'text',
          value: clozeText.slice(lastIndex),
        })
      }
      return { segments, targets, sourceText: clozeText }
    }
  }

  // Automatic key-word masking from idealAnswer
  const answer = concept.idealAnswer.trim()
  const wordRegex = /[A-Za-z0-9][A-Za-z0-9./-]*[A-Za-z0-9]|[A-Za-z0-9]/g
  interface WordMatch {
    word: string
    start: number
    end: number
    score: number
  }

  const allWords: WordMatch[] = []
  for (const match of answer.matchAll(wordRegex)) {
    const word = match[0]
    const start = match.index ?? 0
    const end = start + word.length
    const lower = word.toLowerCase()
    const isStop = STOP_WORDS.has(lower)
    const hasDigit = /\d/.test(word)
    const hasUpperInside = /[A-Z]/.test(word.slice(1))
    const startsUpper = /^[A-Z]/.test(word) && start > 0

    let score = 0
    if (!isStop) {
      score += Math.min(word.length, 12) * 2
      if (hasDigit) score += 8
      if (hasUpperInside) score += 6
      if (startsUpper) score += 4
      if (word.length < 4 && !hasDigit && !hasUpperInside) score -= 6
    }

    allWords.push({ word, start, end, score })
  }

  const candidates = allWords.filter((w) => w.score > 0)
  const pool = candidates.length > 0 ? candidates : allWords

  if (pool.length === 0) {
    return {
      segments: [{ kind: 'blank', index: 0, target: answer }],
      targets: [answer],
      sourceText: answer,
    }
  }

  const desiredBlanks = allWords.length >= 16 && pool.length >= 3 ? 2 : 1

  // Rank candidates by score + deterministic tie-breaker
  const ranked = [...pool].sort((a, b) => {
    const scoreDiff = b.score - a.score
    if (Math.abs(scoreDiff) >= 4) return scoreDiff
    const ha = hashString(`${seedKey}::${concept.id}::${a.start}`)
    const hb = hashString(`${seedKey}::${concept.id}::${b.start}`)
    return ha - hb
  })

  const chosen: WordMatch[] = []
  for (const cand of ranked) {
    if (chosen.length === 0) {
      chosen.push(cand)
    } else if (chosen.length < desiredBlanks) {
      const tooClose = chosen.some((c) => Math.abs(c.start - cand.start) < 18)
      const sameWord = chosen.some(
        (c) => c.word.toLowerCase() === cand.word.toLowerCase(),
      )
      if (!tooClose && !sameWord) {
        chosen.push(cand)
      }
    }
    if (chosen.length >= desiredBlanks) break
  }

  chosen.sort((a, b) => a.start - b.start)

  const segments: FillBlankSegment[] = []
  const targets: string[] = []
  let cursor = 0

  for (const item of chosen) {
    if (item.start > cursor) {
      segments.push({ kind: 'text', value: answer.slice(cursor, item.start) })
    }
    segments.push({
      kind: 'blank',
      index: targets.length,
      target: item.word,
    })
    targets.push(item.word)
    cursor = item.end
  }

  if (cursor < answer.length) {
    segments.push({ kind: 'text', value: answer.slice(cursor) })
  }

  return { segments, targets, sourceText: answer }
}

export function evaluateFillBlanks(
  userInputs: readonly string[],
  targets: readonly string[],
): FillBlanksEvaluation {
  const blankResults = targets.map((target, idx) => {
    const expected = normalizeForComparison(target)
    const actual = normalizeForComparison(userInputs[idx] ?? '')
    if (!actual || !expected) return false
    if (actual === expected) return true
    const sim = computeLevenshteinSimilarity(actual, expected)
    const threshold = expected.length >= 7 ? 0.78 : 0.82
    return sim >= threshold
  })

  return {
    isCorrect: blankResults.length > 0 && blankResults.every(Boolean),
    blankResults,
  }
}

/**
 * Filters a deck's concepts for Match Pairs mode:
 * - On mixed decks, excludes boolean ("True"/"False") cards so duplicate right-side
 *   tiles never break unambiguous matching.
 * - Falls back safely to all concepts if a deck contains exclusively boolean cards.
 */
export function filterMatchPairsEligibleConcepts(
  concepts: readonly Concept[],
): Concept[] {
  const nonBoolean = concepts.filter((c) => !isBooleanConcept(c))
  return nonBoolean.length > 0 ? nonBoolean : [...concepts]
}

/**
 * Match pairs builder:
 * Pairs 4–5 concepts at once (questionPrompt ↔ idealAnswer), preferring non-boolean
 * cards on mixed decks to guarantee unambiguous right-side tiles.
 */
export function buildMatchPairsBoard(
  batchConcepts: readonly Concept[],
  seedKey: string,
): MatchPairsBoard {
  const eligible = filterMatchPairsEligibleConcepts(batchConcepts)

  const leftItems: MatchBoardItem[] = eligible.map((c) => ({
    id: `left_${c.id}`,
    conceptId: c.id,
    text: c.questionPrompt.trim(),
  }))

  const rightRaw: MatchBoardItem[] = eligible.map((c) => ({
    id: `right_${c.id}`,
    conceptId: c.id,
    text: c.idealAnswer.trim(),
  }))

  const rightItems = seededShuffle(rightRaw, `match_right::${seedKey}`)
  if (
    rightItems.length >= 2 &&
    rightItems.every((item, idx) => item.conceptId === leftItems[idx]?.conceptId)
  ) {
    const tmp = rightItems[0]
    rightItems[0] = rightItems[1]
    rightItems[1] = tmp
  }

  return {
    conceptIds: eligible.map((c) => c.id),
    leftItems,
    rightItems,
  }
}

/**
 * Single-card Match Pairs builder:
 * Uses the structured `concept.matchPairs` authored on a 'match' card.
 */
export function buildConceptMatchPairsBoard(
  concept: Concept,
  seedKey: string,
): MatchPairsBoard | null {
  const pairs = concept.matchPairs?.filter(
    (p) => p.left.trim().length > 0 && p.right.trim().length > 0,
  )
  if (!pairs || pairs.length < 2) return null

  const leftItems: MatchBoardItem[] = pairs.map((p, idx) => ({
    id: `left_pair_${idx}`,
    conceptId: `pair_${idx}`,
    text: p.left.trim(),
  }))

  const rightRaw: MatchBoardItem[] = pairs.map((p, idx) => ({
    id: `right_pair_${idx}`,
    conceptId: `pair_${idx}`,
    text: p.right.trim(),
  }))

  const rightItems = seededShuffle(rightRaw, `match_single_right::${seedKey}`)
  if (
    rightItems.length >= 2 &&
    rightItems.every((item, idx) => item.conceptId === leftItems[idx]?.conceptId)
  ) {
    const tmp = rightItems[0]
    rightItems[0] = rightItems[1]
    rightItems[1] = tmp
  }

  return {
    conceptIds: pairs.map((_, idx) => `pair_${idx}`),
    leftItems,
    rightItems,
  }
}

/**
 * True or False builder:
 * - For native boolean concepts (`isBooleanConcept(concept) === true`), tests the statement
 *   directly with `isNativeStatement: true` and `proposedAnswer: null` (never renders Proposed Answer).
 * - For non-boolean Q&A/Identification cards, displays either the real answer (True) or a
 *   strictly non-boolean swapped answer from same-deck siblings → cross-deck `allConcepts` →
 *   saved distractors → deterministic non-boolean fallback (guaranteeing "True"/"False" never
 *   appear inside Proposed Answer).
 */
export function buildTrueFalseChallenge(
  concept: Concept,
  deckConcepts: readonly Concept[],
  seedKey: string,
  allConcepts?: readonly Concept[],
): TrueFalseChallenge {
  if (isBooleanConcept(concept)) {
    const expectedIsTrue =
      concept.isTrueAnswer ??
      (concept.idealAnswer.trim().toLowerCase() === 'true')
    return {
      proposedAnswer: null,
      expectedIsTrue,
      actualAnswer: expectedIsTrue ? 'True' : 'False',
      isNativeStatement: true,
    }
  }

  const actualAnswer = concept.idealAnswer.trim()
  const normActual = normalizeForComparison(actualAnswer)
  const wantTrue = hashString(`tf_coin::${seedKey}::${concept.id}`) % 2 === 0

  if (wantTrue) {
    return {
      proposedAnswer: actualAnswer,
      expectedIsTrue: true,
      actualAnswer,
      isNativeStatement: false,
    }
  }

  const isValidSwappedAnswer = (raw: string): boolean => {
    const trimmed = raw.trim()
    if (!trimmed || isBooleanAnswerText(trimmed)) return false
    const norm = normalizeForComparison(trimmed)
    return Boolean(norm && norm !== normActual)
  }

  // 1. Prefer another non-boolean card's answer from the same deck
  const sameDeckAnswers = seededShuffle(
    deckConcepts
      .filter((c) => c.id !== concept.id && !isBooleanConcept(c))
      .map((c) => c.idealAnswer.trim())
      .filter(isValidSwappedAnswer),
    `tf_swap::${seedKey}::${concept.id}`,
  )

  if (sameDeckAnswers.length > 0) {
    return {
      proposedAnswer: sameDeckAnswers[0],
      expectedIsTrue: false,
      actualAnswer,
      isNativeStatement: false,
    }
  }

  // 2. Fallback to another non-boolean card's answer across all decks in Dexie
  if (allConcepts && allConcepts.length > 0) {
    const crossDeckAnswers = seededShuffle(
      allConcepts
        .filter(
          (c) =>
            c.id !== concept.id &&
            c.deckId !== concept.deckId &&
            !isBooleanConcept(c),
        )
        .map((c) => c.idealAnswer.trim())
        .filter(isValidSwappedAnswer),
      `tf_global_swap::${seedKey}::${concept.id}`,
    )

    if (crossDeckAnswers.length > 0) {
      return {
        proposedAnswer: crossDeckAnswers[0],
        expectedIsTrue: false,
        actualAnswer,
        isNativeStatement: false,
      }
    }
  }

  // 3. Fallback to a saved non-boolean plausibleDistractor
  const validDistractor = concept.plausibleDistractors
    .map((d) => d.trim())
    .find(isValidSwappedAnswer)

  if (validDistractor) {
    return {
      proposedAnswer: validDistractor,
      expectedIsTrue: false,
      actualAnswer,
      isNativeStatement: false,
    }
  }

  // 4. Deterministic non-boolean structural fallback
  const structuralFallback = generateStructuralDistractors(
    actualAnswer,
    `tf_fallback::${seedKey}::${concept.id}`,
  ).find(isValidSwappedAnswer)

  if (structuralFallback) {
    return {
      proposedAnswer: structuralFallback,
      expectedIsTrue: false,
      actualAnswer,
      isNativeStatement: false,
    }
  }

  return {
    proposedAnswer: actualAnswer,
    expectedIsTrue: true,
    actualAnswer,
    isNativeStatement: false,
  }
}

function splitAnswerIntoOrderedParts(answer: string): string[] {
  const trimmed = answer.trim()
  if (!trimmed) return []

  // 1. Multi-line answers
  const lines = trimmed
    .split(/\r?\n+/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
  if (lines.length >= 2) {
    return capParts(lines, 6)
  }

  // 2. Arrow or semicolon delimited steps
  const arrowOrSemi = trimmed
    .split(/\s*(?:->|→|;)\s*/)
    .map((p) => p.trim())
    .filter(Boolean)
  if (arrowOrSemi.length >= 2) {
    return capParts(arrowOrSemi, 6)
  }

  // 3. Inline numbered list (e.g. "1. First 2. Second 3. Third")
  const inlineNumbered = trimmed
    .split(/\s*(?=\b\d+[.)]\s+)/)
    .map((p) => p.replace(/^\d+[.)]\s+/, '').trim())
    .filter(Boolean)
  if (inlineNumbered.length >= 2) {
    return capParts(inlineNumbered, 6)
  }

  // 4. Multiple sentences
  const sentences = trimmed
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (sentences.length >= 2) {
    return capParts(sentences, 6)
  }

  // 5. Comma-separated clauses (3+ parts)
  const commas = trimmed
    .split(/\s*,\s+/)
    .map((c) => c.trim())
    .filter(Boolean)
  if (commas.length >= 3) {
    return capParts(commas, 6)
  }

  // 6. Guaranteed fallback: split words into 3–4 balanced phrase chunks
  const words = trimmed.split(/\s+/).filter(Boolean)
  if (words.length <= 2) {
    return words
  }
  const chunkCount = words.length >= 12 ? 4 : 3
  const chunks: string[] = []
  const baseSize = Math.floor(words.length / chunkCount)
  let remainder = words.length % chunkCount
  let idx = 0

  for (let i = 0; i < chunkCount; i++) {
    const size = baseSize + (remainder > 0 ? 1 : 0)
    if (remainder > 0) remainder--
    chunks.push(words.slice(idx, idx + size).join(' '))
    idx += size
  }

  return chunks.filter(Boolean)
}

function capParts(parts: string[], maxCount: number): string[] {
  if (parts.length <= maxCount) return parts
  return [
    ...parts.slice(0, maxCount - 1),
    parts.slice(maxCount - 1).join(' · '),
  ]
}

/**
 * Order items builder:
 * Uses structured `orderedItems` if authored on the card, otherwise splits
 * multi-line / enumerated / structured answers into tap-to-order chips.
 */
export function buildOrderItemsChallenge(
  concept: Concept,
  seedKey: string,
): OrderItemsChallenge {
  const authoredParts = concept.orderedItems
    ?.map((s) => s.trim())
    .filter(Boolean)
  const parts =
    authoredParts && authoredParts.length >= 2
      ? authoredParts
      : splitAnswerIntoOrderedParts(concept.idealAnswer)
  const correctOrder: OrderChip[] = parts.map((text, idx) => ({
    id: `chip_${idx}`,
    correctIndex: idx,
    text,
  }))

  const shuffledChips = seededShuffle(
    correctOrder,
    `order_chips::${seedKey}::${concept.id}`,
  )

  // Guarantee the shuffled chips are not already in the exact winning order
  if (
    shuffledChips.length >= 2 &&
    shuffledChips.every((chip, idx) => chip.correctIndex === idx)
  ) {
    const tmp = shuffledChips[0]
    shuffledChips[0] = shuffledChips[1]
    shuffledChips[1] = tmp
  }

  return { correctOrder, shuffledChips }
}

export function filterImageConcepts(concepts: readonly Concept[]): Concept[] {
  return concepts.filter(
    (c) => typeof c.imageDataUrl === 'string' && c.imageDataUrl.trim().length > 0,
  )
}
