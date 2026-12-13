import { State as FSRSState } from 'ts-fsrs'
import type { CardFormat, Concept, MasteryStatus, TestMode } from '../db/schema'
import { sanitizeStudyFormat, type StudyFormat } from '../platform'

export const MASTERY_STABILITY_DAYS = 21

export interface DeckMasteryStats {
  total: number
  newCount: number
  learningCount: number
  masteredCount: number
  masteryPct: number
  isDeckMastered: boolean
}

/**
 * Resolves a concept's Gizmo-style 3-stage mastery status (`new`, `learning`, `mastered`),
 * falling back cleanly from legacy FSRS fields when `masteryStatus` is absent.
 */
export function getConceptMasteryStatus(concept: Concept): MasteryStatus {
  if (
    concept.masteryStatus === 'new' ||
    concept.masteryStatus === 'learning' ||
    concept.masteryStatus === 'mastered'
  ) {
    return concept.masteryStatus
  }

  if (concept.reps === 0 && concept.state === FSRSState.New) {
    return 'new'
  }
  if (
    concept.state === FSRSState.Relearning ||
    (concept.lapses > 0 && concept.stability < 2)
  ) {
    return 'learning'
  }
  if (concept.reps > 0 && concept.state === FSRSState.Review) {
    return 'mastered'
  }
  return 'learning'
}

/**
 * Computes unified deck mastery metrics shared across StudyHub, DeckDetailView, and StatsView.
 */
export function computeDeckMasteryStats(concepts: Concept[]): DeckMasteryStats {
  const total = concepts.length
  let newCount = 0
  let learningCount = 0
  let masteredCount = 0

  for (const concept of concepts) {
    const status = getConceptMasteryStatus(concept)
    if (status === 'new') {
      newCount++
    } else if (status === 'mastered') {
      masteredCount++
    } else {
      learningCount++
    }
  }

  const masteryPct = total === 0 ? 0 : Math.round((masteredCount / total) * 100)
  const isDeckMastered = total > 0 && masteredCount === total

  return {
    total,
    newCount,
    learningCount,
    masteredCount,
    masteryPct,
    isDeckMastered,
  }
}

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

function resolveSmartMixMode(concept: Concept): TestMode {
  if (isBooleanConcept(concept)) {
    return 'true_false'
  }
  if (concept.cardFormat === 'mcq') {
    return 'mcq'
  }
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
  if (concept.cardFormat === 'cloze') {
    return 'fill_blanks'
  }
  if (concept.cardFormat === 'image') {
    return 'image_question'
  }
  return 'qa'
}

/**
 * Resolves a unified `StudyFormat` into one of the 7 concrete `TestMode` strings
 * (`'qa' | 'mcq' | 'fill_blanks' | 'match_pairs' | 'true_false' | 'order_items' | 'image_question'`)
 * so `ReviewLog.renderMode` and `ts-fsrs` require zero Dexie or Firestore schema changes.
 *
 * Includes a single-card safety guard: whenever `totalConceptCount < 2` (such as Feynman
 * `Practice Card`), automatically falls back from `'match_pairs'` or `'order_items'` to
 * `'smart_mix'` resolution so 1-card sessions never deadlock.
 */
export function resolveEffectiveTestMode(
  concept: Concept,
  studyFormat: StudyFormat = 'smart_mix',
  totalConceptCount = 2,
): TestMode {
  const safeFormat = sanitizeStudyFormat(studyFormat)
  const effectiveFormat: StudyFormat =
    totalConceptCount < 2 &&
    (safeFormat === 'match_pairs' || safeFormat === 'order_items')
      ? 'smart_mix'
      : safeFormat

  switch (effectiveFormat) {
    case 'smart_mix':
      return resolveSmartMixMode(concept)
    case 'typing':
      if (isBooleanConcept(concept)) {
        return 'true_false'
      }
      if (concept.cardFormat === 'cloze') {
        return 'fill_blanks'
      }
      if (concept.cardFormat === 'image') {
        return 'image_question'
      }
      return 'qa'
    case 'flashcards':
      return concept.cardFormat === 'image' || Boolean(concept.imageDataUrl)
        ? 'image_question'
        : 'qa'
    case 'mcq':
      return 'mcq'
    case 'fill_blanks':
      return 'fill_blanks'
    case 'match_pairs':
      return 'match_pairs'
    case 'true_false':
      return 'true_false'
    case 'order_items':
      return 'order_items'
    case 'image_question':
      return 'image_question'
  }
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

export type AnswerEntityBucket =
  | 'person_name'
  | 'titled_work'
  | 'numeric_date'
  | 'acronym_code'
  | 'general_term'

const TITLED_WORK_PAREN_RE = /\([^)]*\p{L}[^)]*\)/u
const TITLED_WORK_QUOTE_RE =
  /["“”«»]|(?:^|\s)['‘’][^'‘’]{2,}['‘’](?=$|\s|[.,;:!?])/u
const MONTH_DATE_RE =
  /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i
const PURE_NUMERIC_RE = /^[\d\s.,:%$₱€£+\-–—/()]+$/
const NUMERIC_UNIT_RE =
  /^-?\d+(?:[.,]\d+)?(?:\s*(?:st|nd|rd|th))?(?:\s*(?:%|percent|century|centuries|years?|months?|weeks?|days?|hours?|mins?|minutes?|secs?|seconds?|bytes?|bits?|kbps|mbps|gbps|hz|khz|mhz|ghz|km|m|cm|mm|kg|g|mg|ml|l|pesos?|php|usd|°c|°f))$/i
const YEAR_OR_RANGE_RE =
  /^(?:c\.?\s*)?\d{3,4}(?:\s*[-–—]\s*\d{2,4})?(?:\s*(?:bc|bce|ad|ce))?$/i

const PERSON_HONORIFICS = new Set([
  'dr',
  'fr',
  'mr',
  'mrs',
  'ms',
  'miss',
  'prof',
  'professor',
  'gen',
  'general',
  'gov',
  'governor',
  'governor-general',
  'pres',
  'president',
  'capt',
  'captain',
  'col',
  'colonel',
  'lt',
  'lieutenant',
  'sgt',
  'sergeant',
  'don',
  'dona',
  'doña',
  'padre',
  'fray',
  'father',
  'sister',
  'brother',
  'saint',
  'st',
  'san',
  'santa',
  'sir',
  'lady',
  'lord',
  'king',
  'queen',
  'prince',
  'princess',
  'pope',
  'cardinal',
  'bishop',
  'archbishop',
  'sen',
  'senator',
  'rep',
  'judge',
  'justice',
])

const PERSON_PARTICLES = new Set([
  'de',
  'del',
  'dela',
  'la',
  'las',
  'los',
  'y',
  'e',
  'van',
  'von',
  'da',
  'di',
  'du',
  'le',
  'al',
  'bin',
  'ibn',
  'ben',
])

const PERSON_SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v'])

const NON_PERSON_STARTERS = new Set([
  'the',
  'a',
  'an',
  'my',
  'our',
  'your',
  'his',
  'her',
  'its',
  'their',
  'el',
  'la',
  'los',
  'las',
  'mi',
  'su',
  'un',
  'una',
  'ang',
  'sa',
  'mga',
  'in',
  'on',
  'at',
  'by',
  'for',
  'to',
  'of',
  'from',
  'with',
])

const NON_PERSON_NOUNS = new Set([
  'project',
  'movement',
  'treaty',
  'law',
  'act',
  'war',
  'battle',
  'poem',
  'novel',
  'chapter',
  'book',
  'essay',
  'letter',
  'article',
  'newspaper',
  'journal',
  'periodical',
  'society',
  'organization',
  'league',
  'party',
  'republic',
  'kingdom',
  'empire',
  'colony',
  'colonization',
  'revolution',
  'rebellion',
  'revolt',
  'mutiny',
  'uprising',
  'massacre',
  'execution',
  'trial',
  'court',
  'council',
  'assembly',
  'congress',
  'senate',
  'bill',
  'decree',
  'edict',
  'order',
  'pact',
  'accord',
  'agreement',
  'convention',
  'constitution',
  'charter',
  'manifesto',
  'declaration',
  'proclamation',
  'university',
  'college',
  'school',
  'academy',
  'institute',
  'ateneo',
  'hospital',
  'church',
  'cathedral',
  'fort',
  'plaza',
  'park',
  'street',
  'avenue',
  'city',
  'town',
  'province',
  'island',
  'islands',
  'sea',
  'ocean',
  'river',
  'mountain',
  'bay',
  'port',
  'harbor',
  'station',
  'bridge',
  'house',
  'palace',
  'prison',
  'cell',
  'ship',
  'steamer',
  'system',
  'method',
  'theory',
  'principle',
  'concept',
  'process',
  'protocol',
  'network',
  'router',
  'switch',
  'algorithm',
  'formula',
  'layer',
  'packet',
  'frame',
  'address',
  'area',
  'backbone',
  'trunk',
  'routing',
  'switching',
  'election',
  'metric',
  'cost',
  'timer',
  'flag',
  'table',
  'database',
  'server',
  'client',
  'model',
  'mode',
  'phase',
  'stage',
  'period',
  'era',
  'age',
  'century',
  'year',
  'day',
  'month',
  'date',
  'event',
  'festival',
  'holiday',
  'monument',
  'shrine',
  'club',
  'association',
  'union',
  'federation',
  'commission',
  'committee',
  'ministry',
  'department',
  'bureau',
  'office',
  'bank',
  'company',
  'corporation',
  'foundation',
  'press',
  'printing',
  'propaganda',
  'katipunan',
  'solidaridad',
  'liga',
  'filipina',
  'filipinas',
  'philippines',
  'spain',
  'europe',
  'manila',
  'calamba',
  'dapitan',
  'bagumbayan',
  'cavite',
  'bulacan',
  'laguna',
  'borneo',
  'madrid',
  'berlin',
  'paris',
  'london',
  'hong',
  'kong',
  'japan',
  'america',
  'united',
  'states',
  'indios',
  'bravos',
  'ilustrados',
  'illustrados',
  'friars',
  'peninsulares',
  'insulares',
  'mestizos',
  'principalia',
  'guardia',
  'civil',
  'polo',
  'servicios',
  'encomienda',
  'galleon',
  'trade',
  'monopoly',
  'tribute',
  'cedula',
  'secularization',
  'assimilation',
  'reform',
  'independence',
  'nationalism',
  'patriotism',
  'colonialism',
  'imperialism',
  'last',
  'farewell',
  'touch',
  'reign',
  'greed',
  'filibusterismo',
  'tangere',
  'adios',
  'ultimo',
  'amor',
  'patrio',
  'youth',
  'education',
  'liberty',
  'freedom',
  'justice',
  'rights',
  'duty',
  'culture',
  'language',
  'history',
  'science',
  'art',
  'literature',
  'philosophy',
  'religion',
  'politics',
  'economy',
  'government',
  'state',
  'nation',
  'country',
  'region',
  'district',
  'barrio',
  'barangay',
  'exile',
  'retreat',
  'homecoming',
  'martyrdom',
])

const FALLBACK_PERSON_GIVENS: ReadonlyArray<string> = [
  'Antonio',
  'Mariano',
  'Lorenzo',
  'Rafael',
  'Esteban',
  'Vicente',
  'Gregorio',
  'Ignacio',
  'Mateo',
  'Tomas',
  'Clara',
  'Elena',
] as const

const FALLBACK_PERSON_MIDDLES: ReadonlyArray<string> = [
  'Mariano',
  'Antonio',
  'Lorenzo',
  'Ponce',
  'Rafael',
  'Esteban',
  'Vicente',
  'Ignacio',
  'Alonso',
  'Mercado',
] as const

const FALLBACK_PERSON_SURNAMES: ReadonlyArray<string> = [
  'Delgado',
  'Salazar',
  'Mendoza',
  'Navarro',
  'Castillo',
  'Ramos',
  'Valdez',
  'Serrano',
  'Paredes',
  'Guerrero',
  'Villanueva',
  'Bautista',
] as const

function stripTokenEdgePunctuation(token: string): string {
  return token.replace(/^[.,;:!?'"()]+|[.,;:!?'"()]+$/g, '')
}

function normalizeTokenKey(token: string): string {
  return stripTokenEdgePunctuation(token)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function countAnswerWords(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  return trimmed.split(/\s+/).filter(Boolean).length
}

function isAcronymOrCodeText(trimmed: string): boolean {
  if (!trimmed || trimmed.length > 24) return false
  const tokens = trimmed.split(/\s+/).filter(Boolean)
  if (tokens.length === 0 || tokens.length > 2) return false

  if (tokens.length === 1) {
    const token = tokens[0]
    if (/^[A-Z]{2,}(?:[/-][A-Z0-9.]+)*$/.test(token)) return true
    if (/^(?:[A-Z]\.){2,}$/.test(token)) return true
    if (
      /[A-Z]/.test(token) &&
      /\d/.test(token) &&
      /^[A-Za-z0-9._/-]+$/.test(token)
    ) {
      return true
    }
    return false
  }

  const [first, second] = tokens
  const firstIsCodePrefix =
    /^[A-Z]{2,}$/.test(first) || /^(?:[A-Z]\.){2,}$/.test(first)
  const secondIsCodeSuffix =
    /^\d[\w./-]*$/.test(second) || /^[A-Z0-9._/-]{2,}$/.test(second)
  return firstIsCodePrefix && secondIsCodeSuffix
}

interface ParsedPersonName {
  honorific: string
  given: string
  middles: string[]
  surname: string
  suffix: string
}

function parsePersonName(raw: string): ParsedPersonName | null {
  const trimmed = raw.trim().replace(/\s+/g, ' ')
  if (!trimmed || trimmed.length > 60) return null
  if (/[\d()[\]{}"“”«»:;/!?=+*<>@#$%^&_~,]/.test(trimmed)) return null

  const tokens = trimmed.split(' ').filter(Boolean)
  if (tokens.length < 2 || tokens.length > 7) return null

  const firstKey = normalizeTokenKey(tokens[0])
  if (!firstKey || NON_PERSON_STARTERS.has(firstKey)) return null

  let start = 0
  const honorificTokens: string[] = []
  while (start < tokens.length && honorificTokens.length < 2) {
    const key = normalizeTokenKey(tokens[start])
    if (PERSON_HONORIFICS.has(key)) {
      honorificTokens.push(tokens[start])
      start++
    } else {
      break
    }
  }

  let end = tokens.length
  let suffix = ''
  if (end - start >= 3) {
    const lastKey = normalizeTokenKey(tokens[end - 1])
    if (PERSON_SUFFIXES.has(lastKey)) {
      suffix = tokens[end - 1]
      end--
    }
  }

  const core = tokens.slice(start, end)
  if (core.length < 2 || core.length > 6) return null

  let capitalizedCount = 0
  let multiLetterCapCount = 0

  for (let i = 0; i < core.length; i++) {
    const tok = core[i]
    const clean = stripTokenEdgePunctuation(tok)
    const key = normalizeTokenKey(tok)
    if (!clean || !key) return null

    if (NON_PERSON_NOUNS.has(key)) return null

    const isParticle = PERSON_PARTICLES.has(key)
    if (isParticle) {
      // Particles cannot be the very last token of a person's name
      if (i === core.length - 1) return null
      continue
    }

    // Must start with an uppercase letter and contain only name-valid characters
    if (!/^\p{Lu}[\p{L}'’-]*\.?$/u.test(tok)) return null

    // Reject all-uppercase words of length >= 3 (e.g., "OSPF AREA")
    if (clean.length >= 3 && clean === clean.toUpperCase() && clean !== clean.toLowerCase()) {
      return null
    }

    capitalizedCount++
    if (clean.length >= 2) {
      multiLetterCapCount++
    }
  }

  if (capitalizedCount < 2 || capitalizedCount > 4 || multiLetterCapCount < 2) {
    return null
  }

  // Group trailing particle(s) with surname (e.g. "del Pilar", "de Polavieja")
  let surnameStart = core.length - 1
  while (
    surnameStart > 1 &&
    PERSON_PARTICLES.has(normalizeTokenKey(core[surnameStart - 1]))
  ) {
    surnameStart--
  }

  const given = core[0]
  const middles = core.slice(1, surnameStart)
  const surname = core.slice(surnameStart).join(' ')
  if (!given || !surname) return null

  return {
    honorific: honorificTokens.join(' '),
    given,
    middles,
    surname,
    suffix,
  }
}

function formatParsedPersonName(parts: {
  honorific: string
  given: string
  middles: string[]
  surname: string
  suffix: string
}): string {
  return [
    parts.honorific,
    parts.given,
    ...parts.middles,
    parts.surname,
    parts.suffix,
  ]
    .filter(Boolean)
    .join(' ')
}

/**
 * Classifies a non-boolean answer string into a structural entity bucket so
 * offline MCQ distractor selection pairs like with like (e.g., person names
 * with person names, titled works with titled works, dates with dates).
 */
export function classifyAnswerBucket(raw: string): AnswerEntityBucket {
  const trimmed = raw.trim().replace(/\s+/g, ' ')
  if (!trimmed) return 'general_term'

  // 1. Titled Work / Parenthetical Term (e.g., "Mi Ultimo Adios (My Last Farewell)")
  if (TITLED_WORK_PAREN_RE.test(trimmed) || TITLED_WORK_QUOTE_RE.test(trimmed)) {
    return 'titled_work'
  }

  // 2. Numeric / Date / Year
  if (/\d/.test(trimmed)) {
    if (
      PURE_NUMERIC_RE.test(trimmed) ||
      NUMERIC_UNIT_RE.test(trimmed) ||
      YEAR_OR_RANGE_RE.test(trimmed)
    ) {
      return 'numeric_date'
    }
    const words = countAnswerWords(trimmed)
    if (words <= 5 && MONTH_DATE_RE.test(trimmed)) {
      return 'numeric_date'
    }
    if (words <= 3 && /\b(?:1\d{3}|20\d{2})\b/.test(trimmed) && !isAcronymOrCodeText(trimmed)) {
      return 'numeric_date'
    }
  }

  // 3. Acronym / Code (e.g., "OSPF", "IEEE 802.1Q", "RA 1425")
  if (isAcronymOrCodeText(trimmed)) {
    return 'acronym_code'
  }

  // 4. Person / Character Name (e.g., "Jose Protacio Rizal", "Teodora Alonso")
  if (parsePersonName(trimmed) !== null) {
    return 'person_name'
  }

  return 'general_term'
}

function synthesizePersonNameDistractors(
  targetName: ParsedPersonName,
  siblingConcepts: readonly Concept[],
  seedKey: string,
): string[] {
  const targetGivenKey = normalizeTokenKey(targetName.given)
  const targetSurnameKey = normalizeTokenKey(targetName.surname)
  const targetMiddleKeys = new Set(targetName.middles.map(normalizeTokenKey))

  const deckGivens: string[] = []
  const deckMiddles: string[] = []
  const deckSurnames: string[] = []
  const seenGivens = new Set<string>([targetGivenKey])
  const seenMiddles = new Set<string>(targetMiddleKeys)
  const seenSurnames = new Set<string>([targetSurnameKey])

  for (const other of siblingConcepts) {
    if (isBooleanConcept(other)) continue
    const parsed = parsePersonName(other.idealAnswer)
    if (!parsed) continue

    const gKey = normalizeTokenKey(parsed.given)
    if (gKey && !seenGivens.has(gKey)) {
      seenGivens.add(gKey)
      deckGivens.push(parsed.given)
    }
    for (const mid of parsed.middles) {
      const mKey = normalizeTokenKey(mid)
      if (mKey && !PERSON_PARTICLES.has(mKey) && !seenMiddles.has(mKey)) {
        seenMiddles.add(mKey)
        deckMiddles.push(mid)
      }
    }
    const sKey = normalizeTokenKey(parsed.surname)
    if (sKey && !seenSurnames.has(sKey)) {
      seenSurnames.add(sKey)
      deckSurnames.push(parsed.surname)
    }
  }

  const deckCandidates: string[] = []
  const fallbackCandidates: string[] = []
  const shuffledDeckGivens = seededShuffle(deckGivens, `pn_dg::${seedKey}`)
  const shuffledDeckMiddles = seededShuffle(
    [...deckMiddles, ...deckGivens],
    `pn_dm::${seedKey}`,
  )
  const shuffledDeckSurnames = seededShuffle(deckSurnames, `pn_ds::${seedKey}`)

  // Recombine tokens from other person names in the deck first
  if (targetName.middles.length > 0) {
    const primaryMiddle = targetName.middles[0]
    const restMiddles = targetName.middles.slice(1)
    for (const altMid of shuffledDeckMiddles) {
      if (normalizeTokenKey(altMid) === normalizeTokenKey(primaryMiddle)) continue
      if (normalizeTokenKey(altMid) === targetGivenKey) continue
      deckCandidates.push(
        formatParsedPersonName({
          ...targetName,
          middles: [altMid, ...restMiddles],
        }),
      )
    }
    for (const altSurname of shuffledDeckSurnames) {
      deckCandidates.push(
        formatParsedPersonName({
          ...targetName,
          surname: altSurname,
        }),
      )
    }
    for (const altGiven of shuffledDeckGivens) {
      deckCandidates.push(
        formatParsedPersonName({
          ...targetName,
          given: altGiven,
        }),
      )
    }
  } else {
    for (const altSurname of shuffledDeckSurnames) {
      deckCandidates.push(
        formatParsedPersonName({
          ...targetName,
          surname: altSurname,
        }),
      )
    }
    for (const altGiven of shuffledDeckGivens) {
      deckCandidates.push(
        formatParsedPersonName({
          ...targetName,
          given: altGiven,
        }),
      )
    }
  }

  // Deterministic plausible name variants matching the target's exact token shape
  const fbGivens = seededShuffle(FALLBACK_PERSON_GIVENS, `pn_fg::${seedKey}`).filter(
    (g) => normalizeTokenKey(g) !== targetGivenKey,
  )
  const fbMiddles = seededShuffle(FALLBACK_PERSON_MIDDLES, `pn_fm::${seedKey}`).filter(
    (m) => !targetMiddleKeys.has(normalizeTokenKey(m)) && normalizeTokenKey(m) !== targetGivenKey,
  )
  const fbSurnames = seededShuffle(FALLBACK_PERSON_SURNAMES, `pn_fs::${seedKey}`).filter(
    (s) => normalizeTokenKey(s) !== targetSurnameKey,
  )

  if (targetName.middles.length > 0) {
    const restMiddles = targetName.middles.slice(1)
    for (let i = 0; i < Math.min(4, fbMiddles.length); i++) {
      fallbackCandidates.push(
        formatParsedPersonName({
          ...targetName,
          middles: [fbMiddles[i], ...restMiddles],
        }),
      )
    }
    for (let i = 0; i < Math.min(4, fbSurnames.length); i++) {
      fallbackCandidates.push(
        formatParsedPersonName({
          ...targetName,
          surname: fbSurnames[i],
        }),
      )
    }
    for (let i = 0; i < Math.min(4, fbGivens.length); i++) {
      fallbackCandidates.push(
        formatParsedPersonName({
          ...targetName,
          given: fbGivens[i],
        }),
      )
    }
  } else {
    for (let i = 0; i < Math.min(4, fbSurnames.length); i++) {
      fallbackCandidates.push(
        formatParsedPersonName({
          ...targetName,
          surname: fbSurnames[i],
        }),
      )
    }
    for (let i = 0; i < Math.min(4, fbGivens.length); i++) {
      fallbackCandidates.push(
        formatParsedPersonName({
          ...targetName,
          given: fbGivens[i],
        }),
      )
    }
    for (let i = 0; i < Math.min(4, fbGivens.length, fbSurnames.length); i++) {
      fallbackCandidates.push(
        formatParsedPersonName({
          ...targetName,
          given: fbGivens[i],
          surname: fbSurnames[i],
        }),
      )
    }
  }

  return [
    ...seededShuffle(deckCandidates, `pn_deck_mix::${seedKey}`),
    ...seededShuffle(fallbackCandidates, `pn_fb_mix::${seedKey}`),
  ]
}

function rankSiblingCandidates(
  targetIdeal: string,
  targetBucket: AnswerEntityBucket,
  candidates: readonly Concept[],
  seedKey: string,
  requireSameBucket: boolean,
): Concept[] {
  const targetWords = Math.max(1, countAnswerWords(targetIdeal))
  const targetLen = Math.max(1, targetIdeal.length)

  const scored: Array<{ concept: Concept; score: number }> = []
  for (const other of candidates) {
    if (isBooleanConcept(other)) continue
    const ans = other.idealAnswer.trim()
    if (!ans || isBooleanAnswerText(ans)) continue

    const bucket = classifyAnswerBucket(ans)
    const sameBucket = bucket === targetBucket
    if (requireSameBucket && !sameBucket) continue
    if (!requireSameBucket && sameBucket) continue

    const wordDiff = Math.abs(countAnswerWords(ans) - targetWords)
    const lenRatio = Math.abs(ans.length - targetLen) / targetLen
    const bucketPenalty = sameBucket
      ? 0
      : bucket === 'person_name' && targetBucket !== 'person_name'
        ? 400
        : 100
    const jitter = hashString(`mcq_rank::${seedKey}::${other.id}`) % 6
    const score =
      bucketPenalty + wordDiff * 14 + Math.min(30, Math.round(lenRatio * 18)) + jitter

    scored.push({ concept: other, score })
  }

  scored.sort((a, b) => a.score - b.score)
  return scored.map((entry) => entry.concept)
}

/**
 * Multiple Choice builder (Entity-Aware 3-tier offline fallback):
 * - Native boolean concepts render cleanly as a 2-option True / False choice
 *   (never mixing entity names with "True"/"False").
 * - Non-boolean concepts strictly exclude boolean concepts and "True"/"False" literals
 *   from all distractor tiers, always producing 4 distinct non-boolean options:
 *   1. Saved concept.plausibleDistractors first.
 *   2. Entity-aware sibling selection matching structural bucket (Person Name,
 *      Titled Work / Parenthetical, Numeric / Date, Acronym / Code, General Term),
 *      scored by word-count similarity and length proximity; synthesizes credible
 *      look-alike name variations when a Person Name has < 3 same-bucket deck siblings.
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

  const targetBucket = classifyAnswerBucket(ideal)
  const sameDeckPool = deckConcepts.filter(
    (c) => c.id !== concept.id && !isBooleanConcept(c),
  )
  const crossDeckPool =
    allConcepts && allConcepts.length > 0
      ? allConcepts.filter(
          (c) =>
            c.id !== concept.id &&
            c.deckId !== concept.deckId &&
            !isBooleanConcept(c),
        )
      : []

  // Tier 2a: Same-deck siblings in the exact same structural bucket
  if (distractors.length < 3) {
    const sameBucketDeck = rankSiblingCandidates(
      ideal,
      targetBucket,
      sameDeckPool,
      `${seedKey}::${concept.id}::deck_same`,
      true,
    )
    for (const other of sameBucketDeck) {
      if (tryAdd(other.idealAnswer)) break
    }
  }

  // Tier 2b: Cross-deck siblings in the exact same structural bucket
  if (distractors.length < 3 && crossDeckPool.length > 0) {
    const sameBucketGlobal = rankSiblingCandidates(
      ideal,
      targetBucket,
      crossDeckPool,
      `${seedKey}::${concept.id}::global_same`,
      true,
    )
    for (const other of sameBucketGlobal) {
      if (tryAdd(other.idealAnswer)) break
    }
  }

  // Tier 2c: Bucket-specific smart synthesis before falling back to unrelated entity types
  if (distractors.length < 3 && targetBucket === 'person_name') {
    const parsedTarget = parsePersonName(ideal)
    if (parsedTarget) {
      const synthesizedNames = synthesizePersonNameDistractors(
        parsedTarget,
        [...sameDeckPool, ...crossDeckPool],
        `${seedKey}::${concept.id}`,
      )
      for (const candidate of synthesizedNames) {
        if (tryAdd(candidate)) break
      }
    }
  }

  if (distractors.length < 3 && targetBucket === 'numeric_date') {
    const numericVariants = generateStructuralDistractors(
      ideal,
      `${seedKey}::${concept.id}::num`,
    )
    for (const candidate of numericVariants) {
      if (FALLBACK_STUDY_DISTRACTORS.includes(candidate)) continue
      if (tryAdd(candidate)) break
    }
  }

  // Tier 2d: Same-deck siblings from other non-boolean buckets (scored by word-count & length)
  if (distractors.length < 3) {
    const otherBucketDeck = rankSiblingCandidates(
      ideal,
      targetBucket,
      sameDeckPool,
      `${seedKey}::${concept.id}::deck_other`,
      false,
    )
    for (const other of otherBucketDeck) {
      if (tryAdd(other.idealAnswer)) break
    }
  }

  // Tier 2e: Cross-deck siblings from other non-boolean buckets (scored by word-count & length)
  if (distractors.length < 3 && crossDeckPool.length > 0) {
    const otherBucketGlobal = rankSiblingCandidates(
      ideal,
      targetBucket,
      crossDeckPool,
      `${seedKey}::${concept.id}::global_other`,
      false,
    )
    for (const other of otherBucketGlobal) {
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

export function filterOrderConcepts(concepts: readonly Concept[]): Concept[] {
  return concepts.filter(
    (c) =>
      c.cardFormat === 'order' ||
      (Array.isArray(c.orderedItems) && c.orderedItems.length >= 2),
  )
}

/* ==========================================================================
   Phase 6.10 — Gizmo-Style Progressive Word-by-Word Slot Recall Engine
   ========================================================================== */

export interface AnswerSlotToken {
  id: string
  index: number
  text: string
  normalized: string
  isBlankable: boolean
}

export interface ProgressiveAnswerPlan {
  enabled: boolean
  tokens: AnswerSlotToken[]
}

const PROGRESSIVE_GLUE_WORDS = new Set([
  'of',
  'the',
  'a',
  'an',
  'and',
  'or',
  'in',
  'on',
  'to',
  'for',
  'de',
  'y',
  'ng',
  'sa',
])

const MAX_UNHIGHLIGHTED_BLANKABLE_WORDS = 6
const LEADING_PUNCT_RE = /^([^\p{L}\p{N}]+)(.+)$/u
const TRAILING_PUNCT_RE = /^(.+?)([^\p{L}\p{N}]+)$/u
const PURE_DIGITS_RE = /^\d+$/

interface RawWordPiece {
  text: string
  normalized: string
  hasAlnum: boolean
}

function splitChunkIntoPieces(chunk: string): RawWordPiece[] {
  const pieces: RawWordPiece[] = []
  const rawParts = chunk.trim().split(/\s+/).filter(Boolean)

  for (const part of rawParts) {
    let core = part
    let leading = ''
    let trailing = ''

    const leadMatch = core.match(LEADING_PUNCT_RE)
    if (leadMatch) {
      leading = leadMatch[1]
      core = leadMatch[2]
    }

    const trailMatch = core.match(TRAILING_PUNCT_RE)
    if (trailMatch) {
      core = trailMatch[1]
      trailing = trailMatch[2]
    }

    if (leading) {
      pieces.push({ text: leading, normalized: '', hasAlnum: false })
    }

    if (core) {
      const normalized = normalizeForComparison(core)
      pieces.push({
        text: core,
        normalized,
        hasAlnum: normalized.length > 0,
      })
    }

    if (trailing) {
      pieces.push({ text: trailing, normalized: '', hasAlnum: false })
    }
  }

  return pieces
}

function appendTargetPieces(
  pieces: readonly RawWordPiece[],
  out: AnswerSlotToken[],
  nextId: () => string,
  allowBlanking: boolean,
): void {
  const alnumCount = pieces.filter((p) => p.hasAlnum).length
  const skipGlue = allowBlanking && alnumCount >= 3

  // Ensure a target phrase of >= 3 glue words still gets at least 1 blank
  const nonGlueCount = skipGlue
    ? pieces.filter(
        (p) => p.hasAlnum && !PROGRESSIVE_GLUE_WORDS.has(p.normalized),
      ).length
    : alnumCount
  const effectiveSkipGlue = skipGlue && nonGlueCount > 0

  for (const piece of pieces) {
    const isBlankable =
      allowBlanking &&
      piece.hasAlnum &&
      (!effectiveSkipGlue || !PROGRESSIVE_GLUE_WORDS.has(piece.normalized))

    out.push({
      id: nextId(),
      index: out.length,
      text: piece.text,
      normalized: piece.normalized,
      isBlankable,
    })
  }
}

export interface ProgressivePlanOptions {
  forceFillBlanks?: boolean
}

function buildAutoFillBlanksTokens(
  concept: Concept,
  pieces: readonly RawWordPiece[],
  nextId: () => string,
): AnswerSlotToken[] {
  interface ScoredPiece {
    pieceIndex: number
    word: string
    normalized: string
    score: number
  }

  const allAlnum: ScoredPiece[] = []
  const contentCandidates: ScoredPiece[] = []

  pieces.forEach((piece, pieceIndex) => {
    if (!piece.hasAlnum) return
    const word = piece.text
    const lower = piece.normalized
    const isStop =
      STOP_WORDS.has(lower) || PROGRESSIVE_GLUE_WORDS.has(lower)
    const hasDigit = /\d/.test(word)
    const hasUpperInside = /[A-Z]/.test(word.slice(1))
    const startsUpper = /^[A-Z]/.test(word)

    let score = 0
    if (!isStop) {
      score += Math.min(word.length, 14) * 2
      if (hasDigit) score += 10
      if (hasUpperInside) score += 7
      if (startsUpper) score += pieceIndex > 0 ? 6 : 3
      if (word.length < 4 && !hasDigit && !hasUpperInside) score -= 6
    }

    const entry: ScoredPiece = {
      pieceIndex,
      word,
      normalized: lower,
      score,
    }
    allAlnum.push(entry)
    if (!isStop) {
      contentCandidates.push(entry)
    }
  })

  const pool = contentCandidates.length > 0 ? contentCandidates : allAlnum
  if (pool.length === 0) return []

  const alnumCount = allAlnum.length
  const desiredBlanks =
    pool.length <= 1
      ? 1
      : alnumCount <= 4
        ? Math.min(pool.length, Math.max(1, Math.floor(alnumCount / 2)))
        : alnumCount <= 8
          ? Math.min(pool.length, 3)
          : alnumCount <= 16
            ? Math.min(pool.length, 4)
            : Math.min(pool.length, 5)

  const ranked = [...pool].sort((a, b) => {
    const scoreDiff = b.score - a.score
    if (Math.abs(scoreDiff) >= 3) return scoreDiff
    const ha = hashString(`force_fill::${concept.id}::${a.pieceIndex}`)
    const hb = hashString(`force_fill::${concept.id}::${b.pieceIndex}`)
    return ha - hb
  })

  const chosenIndices = new Set<number>()
  const chosenWords = new Set<string>()
  for (const cand of ranked) {
    if (chosenIndices.size >= desiredBlanks) break
    if (chosenWords.has(cand.normalized) && pool.length > desiredBlanks) {
      continue
    }
    chosenIndices.add(cand.pieceIndex)
    chosenWords.add(cand.normalized)
  }

  // Ensure at least one blankable token
  if (chosenIndices.size === 0) {
    chosenIndices.add(ranked[0].pieceIndex)
  }

  return pieces.map((piece, idx) => ({
    id: nextId(),
    index: idx,
    text: piece.text,
    normalized: piece.normalized,
    isBlankable: piece.hasAlnum && chosenIndices.has(idx),
  }))
}

/**
 * Builds a progressive word-by-word answer slot plan for typed active recall:
 * - If `concept.clozeSentence` contains `{{c1::...}}` markers, parses alternating
 *   visible context tokens (`isBlankable: false`) and highlighted target tokens
 *   (`isBlankable: true`, auto-skipping connector glue words in phrases of >= 3 words).
 * - If `options?.forceFillBlanks` is true (explicit Fill-the-Blanks mode on unhighlighted
 *   cards), automatically blanks key content words (nouns, proper terms, numbers; skipping
 *   glue stopwords) across both short and 7+ word answers while leaving context visible.
 * - Otherwise tokenizes `concept.idealAnswer`; enables progressive slots when the
 *   blankable word count is 1..6, and returns `{ enabled: false, tokens: [] }` for
 *   unhighlighted long paragraph answers (> 6 blankable words).
 */
export function buildProgressiveAnswerPlan(
  concept: Concept,
  options?: ProgressivePlanOptions,
): ProgressiveAnswerPlan {
  let tokenCounter = 0
  const nextId = () => `slot_${tokenCounter++}`

  const cloze = concept.clozeSentence.trim()
  if (cloze && /\{\{c\d+::[^}]+\}\}/.test(cloze)) {
    const tokens: AnswerSlotToken[] = []
    let lastIndex = 0
    let foundMarker = false

    for (const match of cloze.matchAll(CLOZE_MARKER_REGEX)) {
      const matchStart = match.index ?? 0
      const targetText = match[1]?.trim() ?? ''
      if (!targetText) continue
      foundMarker = true

      if (matchStart > lastIndex) {
        const contextText = cloze.slice(lastIndex, matchStart)
        const contextPieces = splitChunkIntoPieces(contextText)
        appendTargetPieces(contextPieces, tokens, nextId, false)
      }

      const targetPieces = splitChunkIntoPieces(targetText)
      appendTargetPieces(targetPieces, tokens, nextId, true)
      lastIndex = matchStart + match[0].length
    }

    if (foundMarker) {
      if (lastIndex < cloze.length) {
        const tailPieces = splitChunkIntoPieces(cloze.slice(lastIndex))
        appendTargetPieces(tailPieces, tokens, nextId, false)
      }

      const blankableCount = tokens.filter((t) => t.isBlankable).length
      if (blankableCount > 0) {
        return { enabled: true, tokens }
      }
    }
  }

  const ideal = concept.idealAnswer.trim()
  if (!ideal) {
    return { enabled: false, tokens: [] }
  }

  const idealPieces = splitChunkIntoPieces(ideal)

  if (options?.forceFillBlanks) {
    const autoTokens = buildAutoFillBlanksTokens(concept, idealPieces, nextId)
    const blankableCount = autoTokens.filter((t) => t.isBlankable).length
    if (blankableCount > 0) {
      return { enabled: true, tokens: autoTokens }
    }
    return { enabled: false, tokens: [] }
  }

  const tokens: AnswerSlotToken[] = []
  appendTargetPieces(idealPieces, tokens, nextId, true)

  const blankableCount = tokens.filter((t) => t.isBlankable).length
  if (blankableCount < 1 || blankableCount > MAX_UNHIGHLIGHTED_BLANKABLE_WORDS) {
    return { enabled: false, tokens: [] }
  }

  return { enabled: true, tokens }
}

function computeEditDistance(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length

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
  return prev[n]
}

function isProgressiveWordMatch(actualRaw: string, expectedRaw: string): boolean {
  const actual = actualRaw.trim()
  const expected = expectedRaw.trim()
  if (!actual || !expected) return false
  if (actual === expected) return true

  const compactActual = actual.replace(/\s+/g, '')
  const compactExpected = expected.replace(/\s+/g, '')
  if (compactActual === compactExpected) return true

  // Pure numeric tokens (years, dates, port numbers) must match strictly
  if (PURE_DIGITS_RE.test(compactExpected) || PURE_DIGITS_RE.test(compactActual)) {
    return false
  }

  if (compactExpected.length < 4 || compactActual.length < 3) {
    return false
  }

  const distance = computeEditDistance(compactActual, compactExpected)
  if (compactExpected.length <= 7) {
    return distance <= 1
  }
  if (distance <= 2) {
    return true
  }
  return computeLevenshteinSimilarity(compactActual, compactExpected) >= 0.78
}

/**
 * Matches typed user input (single word or multi-word phrase) against unsolved
 * blankable tokens in a `ProgressiveAnswerPlan`, order-independently, with
 * diacritic-stripped & typo-tolerant matching for words >= 4 characters.
 */
export function matchProgressiveInput(
  input: string,
  plan: ProgressiveAnswerPlan,
  solvedIds: ReadonlySet<string>,
): { matchedIds: string[]; remainingBlankCount: number } {
  const unsolved = plan.tokens.filter(
    (token) => token.isBlankable && !solvedIds.has(token.id),
  )

  if (!plan.enabled || unsolved.length === 0) {
    return { matchedIds: [], remainingBlankCount: unsolved.length }
  }

  const userWords = input
    .trim()
    .split(/[\s,;]+/)
    .map((part) => normalizeForComparison(part))
    .filter(Boolean)

  if (userWords.length === 0) {
    return { matchedIds: [], remainingBlankCount: unsolved.length }
  }

  const matchedIds: string[] = []
  const newlySolved = new Set<string>()
  const consumedUserWordIndices = new Set<number>()

  // First pass: check adjacent user-word pairs against hyphenated/apostrophe tokens
  // whose normalized representation contains a space (e.g. "link state" -> "link-state").
  for (const token of unsolved) {
    if (!token.normalized.includes(' ')) continue
    const tokenWordCount = token.normalized.split(' ').length
    if (tokenWordCount < 2 || userWords.length < tokenWordCount) continue

    for (let i = 0; i <= userWords.length - tokenWordCount; i++) {
      let alreadyUsed = false
      for (let k = i; k < i + tokenWordCount; k++) {
        if (consumedUserWordIndices.has(k)) {
          alreadyUsed = true
          break
        }
      }
      if (alreadyUsed) continue

      const candidate = userWords.slice(i, i + tokenWordCount).join(' ')
      if (isProgressiveWordMatch(candidate, token.normalized)) {
        matchedIds.push(token.id)
        newlySolved.add(token.id)
        for (let k = i; k < i + tokenWordCount; k++) {
          consumedUserWordIndices.add(k)
        }
        break
      }
    }
  }

  // Second pass: match individual typed words order-independently (exact first, then fuzzy)
  for (let i = 0; i < userWords.length; i++) {
    if (consumedUserWordIndices.has(i)) continue
    const typed = userWords[i]

    const exactHit = unsolved.find(
      (token) =>
        !newlySolved.has(token.id) &&
        (token.normalized === typed ||
          token.normalized.replace(/\s+/g, '') === typed.replace(/\s+/g, '')),
    )

    const hit =
      exactHit ??
      unsolved.find(
        (token) =>
          !newlySolved.has(token.id) &&
          isProgressiveWordMatch(typed, token.normalized),
      )

    if (hit) {
      matchedIds.push(hit.id)
      newlySolved.add(hit.id)
      consumedUserWordIndices.add(i)
    }
  }

  const remainingBlankCount = Math.max(0, unsolved.length - matchedIds.length)
  return { matchedIds, remainingBlankCount }
}

/**
 * Returns the first `slot.index` where `slot.isBlankable && !solvedIndices.has(slot.index)`,
 * or `null` once every blankable slot is solved (or when progressive slots are disabled).
 */
export function getActiveProgressiveSlotIndex(
  plan: ProgressiveAnswerPlan,
  solvedIndices: ReadonlySet<number>,
): number | null {
  if (!plan.enabled) return null
  for (let i = 0; i < plan.tokens.length; i++) {
    const slot = plan.tokens[i]
    if (slot.isBlankable && !solvedIndices.has(slot.index)) {
      return slot.index
    }
  }
  return null
}

/**
 * Strict Spacebar word-slot matcher for progressive active recall:
 * - Uses exact normalized equality only (case-insensitive, NFD diacritic-insensitive
 *   via `normalizeForComparison()`, stripping surrounding punctuation — zero fuzzy
 *   typo leniency so stems like `"key "` never falsely auto-commit `"Keys"`).
 * - Single-word input checks `activeSlotIndex` first (filling duplicate words left-to-right),
 *   then falls back to the first remaining unsolved blankable slot matching that word.
 * - Multi-word input (e.g. paste or QuickType phrase + space) matches all tokens cleanly
 *   left-to-right against distinct unsolved blankable slots and returns indices only if
 *   every token matched; returns `[]` on any non-match.
 */
export function matchProgressiveSpaceCommit(
  rawInput: string,
  plan: ProgressiveAnswerPlan,
  solvedIndices: ReadonlySet<number>,
  activeSlotIndex: number | null,
): number[] {
  if (!plan.enabled) return []

  const unsolved = plan.tokens.filter(
    (slot) => slot.isBlankable && !solvedIndices.has(slot.index),
  )
  if (unsolved.length === 0) return []

  const rawWords = rawInput.trim().split(/\s+/).filter(Boolean)
  if (rawWords.length === 0) return []

  const typedWords = rawWords.map((word) => normalizeForComparison(word))
  if (typedWords.some((word) => word.length === 0)) {
    return []
  }

  // Single-word path: prioritize activeSlotIndex first, then leftmost unsolved match
  if (typedWords.length === 1) {
    const word = typedWords[0]
    if (activeSlotIndex !== null) {
      const activeSlot = unsolved.find((slot) => slot.index === activeSlotIndex)
      if (activeSlot && activeSlot.normalized === word) {
        return [activeSlot.index]
      }
    }
    const fallback = unsolved.find((slot) => slot.normalized === word)
    return fallback ? [fallback.index] : []
  }

  // Multi-word path: match every token left-to-right against distinct unsolved slots
  const matchedIndices: number[] = []
  const usedSlotIndices = new Set<number>()

  const pickPreferredSlot = (
    normalizedCandidate: string,
    preferredIndex: number | null,
  ): AnswerSlotToken | undefined => {
    if (preferredIndex !== null && !usedSlotIndices.has(preferredIndex)) {
      const preferred = unsolved.find(
        (slot) =>
          slot.index === preferredIndex &&
          slot.normalized === normalizedCandidate,
      )
      if (preferred) return preferred
    }
    return unsolved.find(
      (slot) =>
        !usedSlotIndices.has(slot.index) &&
        slot.normalized === normalizedCandidate,
    )
  }

  let cursor = 0
  while (cursor < typedWords.length) {
    const preferredIndex = cursor === 0 ? activeSlotIndex : null

    // Support exact multi-word match against hyphenated/apostrophe single slots (e.g. "link state" -> "link-state")
    let matchedMultiWordSlot: AnswerSlotToken | undefined
    let consumedSpan = 0
    for (const slot of unsolved) {
      if (usedSlotIndices.has(slot.index) || !slot.normalized.includes(' ')) {
        continue
      }
      const span = slot.normalized.split(' ').length
      if (span < 2 || cursor + span > typedWords.length) continue
      const candidatePhrase = typedWords.slice(cursor, cursor + span).join(' ')
      if (candidatePhrase === slot.normalized) {
        if (
          !matchedMultiWordSlot ||
          (preferredIndex !== null && slot.index === preferredIndex)
        ) {
          matchedMultiWordSlot = slot
          consumedSpan = span
          if (preferredIndex !== null && slot.index === preferredIndex) {
            break
          }
        }
      }
    }

    if (matchedMultiWordSlot) {
      matchedIndices.push(matchedMultiWordSlot.index)
      usedSlotIndices.add(matchedMultiWordSlot.index)
      cursor += consumedSpan
      continue
    }

    const singleMatch = pickPreferredSlot(typedWords[cursor], preferredIndex)
    if (!singleMatch) {
      return []
    }
    matchedIndices.push(singleMatch.index)
    usedSlotIndices.add(singleMatch.index)
    cursor += 1
  }

  return matchedIndices
}

/**
 * Formats a Step-1 letter hint mask for a blanked word:
 * first character + underscores for remaining characters
 * (e.g., "Prescriptive" -> "P___________", "IP" -> "I_").
 */
export function formatSlotHintMask(word: string): string {
  const chars = Array.from(word.trim())
  if (chars.length === 0) return '_'
  if (chars.length === 1) return chars[0]
  return `${chars[0]}${'_'.repeat(chars.length - 1)}`
}
