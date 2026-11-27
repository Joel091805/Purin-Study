import type { Concept, RenderMode } from '../db/schema'

export const MASTERY_STABILITY_DAYS = 21
export const CLOZE_STABILITY_MIN_DAYS = 2
export const TYPED_STABILITY_MIN_DAYS = 10

export type RecallLevel = 1 | 2 | 3

export interface ResolvedRecallMode {
  mode: RenderMode
  targetMode: RenderMode
  level: RecallLevel
  fellBack: boolean
  levelLabel: string
  modeLabel: string
}

export interface McqChoice {
  id: string
  text: string
  isCorrect: boolean
  shortcut: '1' | '2' | '3' | '4'
}

export type AnswerVerdict = 'exact' | 'close' | 'miss' | 'skipped'

export interface AnswerCheckResult {
  verdict: AnswerVerdict
  similarity: number
  feedback: string
}

const CLOZE_MARKER_REGEX = /\{\{c\d+::([^}]+)\}\}/g

const MODE_LABELS: Record<RenderMode, string> = {
  mcq: 'Multiple Choice',
  cloze: 'Cloze Blank',
  typed: 'Cold Typed',
}

const LEVEL_LABELS: Record<RecallLevel, string> = {
  1: 'Level 1 · New',
  2: 'Level 2 · Familiar',
  3: 'Level 3 · Strong',
}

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
])

export function normalizeForComparison(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

export function extractClozeTargets(clozeSentence: string): string[] {
  const targets: string[] = []
  for (const match of clozeSentence.matchAll(CLOZE_MARKER_REGEX)) {
    const target = match[1]?.trim()
    if (target) {
      targets.push(target)
    }
  }
  return targets
}

export function canRenderCloze(concept: Concept): boolean {
  return extractClozeTargets(concept.clozeSentence).length > 0
}

export function getValidDistractors(concept: Concept): string[] {
  const normalizedIdeal = normalizeForComparison(concept.idealAnswer)
  const seen = new Set<string>()
  if (normalizedIdeal) {
    seen.add(normalizedIdeal)
  }

  const valid: string[] = []
  for (const raw of concept.plausibleDistractors) {
    const trimmed = raw.trim()
    if (!trimmed) continue
    const norm = normalizeForComparison(trimmed)
    if (!norm || seen.has(norm)) continue
    seen.add(norm)
    valid.push(trimmed)
    if (valid.length === 3) break
  }

  return valid
}

export function canRenderMcq(concept: Concept): boolean {
  return (
    concept.idealAnswer.trim().length > 0 &&
    getValidDistractors(concept).length >= 3
  )
}

/**
 * Progressive Recall Ladder router:
 * - Level 1 (stability < 2d): Multiple Choice
 * - Level 2 (2d <= stability < 10d): Cloze Deletion
 * - Level 3 (stability >= 10d): Cold Typed Recall
 *
 * Gracefully falls back when manual cards lack 3 distractors or {{c1::...}} markers.
 */
export function resolveRecallLadder(concept: Concept): ResolvedRecallMode {
  const level: RecallLevel =
    concept.stability < CLOZE_STABILITY_MIN_DAYS
      ? 1
      : concept.stability < TYPED_STABILITY_MIN_DAYS
        ? 2
        : 3

  const targetMode: RenderMode =
    level === 1 ? 'mcq' : level === 2 ? 'cloze' : 'typed'

  let mode: RenderMode = targetMode

  if (targetMode === 'mcq' && !canRenderMcq(concept)) {
    mode = canRenderCloze(concept) ? 'cloze' : 'typed'
  } else if (targetMode === 'cloze' && !canRenderCloze(concept)) {
    mode = canRenderMcq(concept) ? 'mcq' : 'typed'
  }

  return {
    mode,
    targetMode,
    level,
    fellBack: mode !== targetMode,
    levelLabel: LEVEL_LABELS[level],
    modeLabel: MODE_LABELS[mode],
  }
}

function hashString(input: string): number {
  let hash = 2166136261
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

/**
 * Builds 4 deterministically shuffled MCQ choices (idealAnswer + 3 plausibleDistractors).
 */
export function buildMcqChoices(
  concept: Concept,
  seedKey: string,
): McqChoice[] {
  const distractors = getValidDistractors(concept)
  if (distractors.length < 3 || !concept.idealAnswer.trim()) {
    return []
  }

  const rawItems = [
    { id: 'ideal', text: concept.idealAnswer.trim(), isCorrect: true },
    ...distractors.slice(0, 3).map((text, idx) => ({
      id: `dist_${idx}`,
      text,
      isCorrect: false,
    })),
  ]

  // Deterministic Fisher-Yates shuffle using LCG seeded by seedKey + concept.id
  let state = hashString(`${seedKey}::${concept.id}`) || 1
  for (let i = rawItems.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const j = state % (i + 1)
    const tmp = rawItems[i]
    rawItems[i] = rawItems[j]
    rawItems[j] = tmp
  }

  const shortcuts: Array<'1' | '2' | '3' | '4'> = ['1', '2', '3', '4']
  return rawItems.map((item, idx) => ({
    ...item,
    shortcut: shortcuts[idx],
  }))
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

function getKeyTokens(normalized: string): string[] {
  const all = normalized.split(' ').filter(Boolean)
  const filtered = all.filter((w) => w.length >= 2 && !STOP_WORDS.has(w))
  return filtered.length > 0 ? filtered : all
}

function computeTokenRecall(userNorm: string, expectedNorm: string): number {
  const expectedTokens = getKeyTokens(expectedNorm)
  const userTokens = getKeyTokens(userNorm)
  if (expectedTokens.length === 0 || userTokens.length === 0) return 0

  let matched = 0
  for (const exp of expectedTokens) {
    const found = userTokens.some(
      (usr) =>
        usr === exp ||
        (usr.length >= 4 &&
          exp.length >= 4 &&
          computeLevenshteinSimilarity(usr, exp) >= 0.8),
    )
    if (found) matched++
  }

  return matched / expectedTokens.length
}

/**
 * Case/punctuation-normalized fuzzy answer checker for Level 3 Cold Typed Recall.
 */
export function evaluateTypedRecall(
  userInput: string,
  idealAnswer: string,
  coreTerm?: string,
): AnswerCheckResult {
  const userNorm = normalizeForComparison(userInput)
  if (!userNorm) {
    return {
      verdict: 'skipped',
      similarity: 0,
      feedback: 'Revealed without typing—compare with the ideal answer below.',
    }
  }

  const idealNorm = normalizeForComparison(idealAnswer)
  const termNorm = coreTerm ? normalizeForComparison(coreTerm) : ''

  if (
    userNorm === idealNorm ||
    (termNorm.length >= 3 && userNorm === termNorm)
  ) {
    return {
      verdict: 'exact',
      similarity: 1,
      feedback: 'Spot-on recall! Your answer matches cleanly.',
    }
  }

  const levIdeal = computeLevenshteinSimilarity(userNorm, idealNorm)
  const levTerm =
    termNorm.length >= 3 ? computeLevenshteinSimilarity(userNorm, termNorm) : 0
  const tokenRecall = computeTokenRecall(userNorm, idealNorm)
  const bestScore = Math.max(levIdeal, levTerm, tokenRecall)

  if (levIdeal >= 0.84 || levTerm >= 0.86 || (tokenRecall >= 0.85 && userNorm.length >= 6)) {
    return {
      verdict: 'exact',
      similarity: bestScore,
      feedback: 'Spot-on recall! You captured the key idea cleanly.',
    }
  }

  if (bestScore >= 0.62) {
    return {
      verdict: 'close',
      similarity: bestScore,
      feedback: 'Close! Double-check the exact phrasing below before rating.',
    }
  }

  return {
    verdict: 'miss',
    similarity: bestScore,
    feedback: 'Not quite there yet—compare with the ideal answer or take a Pudding Break.',
  }
}

/**
 * Case/punctuation-normalized fuzzy checker for Level 2 Cloze inline input.
 */
export function evaluateClozeRecall(
  userInput: string,
  targets: string[],
): AnswerCheckResult {
  const userNorm = normalizeForComparison(userInput)
  if (!userNorm) {
    return {
      verdict: 'skipped',
      similarity: 0,
      feedback: 'Blank revealed—check the highlighted term below.',
    }
  }

  const joinedTarget = normalizeForComparison(targets.join(' '))
  const scores = targets.map((t) => {
    const normT = normalizeForComparison(t)
    return Math.max(
      computeLevenshteinSimilarity(userNorm, normT),
      computeTokenRecall(userNorm, normT),
    )
  })
  const joinedScore = Math.max(
    computeLevenshteinSimilarity(userNorm, joinedTarget),
    computeTokenRecall(userNorm, joinedTarget),
  )
  const bestScore = Math.max(joinedScore, ...scores, 0)

  if (
    userNorm === joinedTarget ||
    targets.some((t) => normalizeForComparison(t) === userNorm) ||
    bestScore >= 0.84
  ) {
    return {
      verdict: 'exact',
      similarity: bestScore,
      feedback: 'Clean cloze fill! You nailed the missing phrase.',
    }
  }

  if (bestScore >= 0.62) {
    return {
      verdict: 'close',
      similarity: bestScore,
      feedback: 'Very close—check the exact cloze phrase below.',
    }
  }

  return {
    verdict: 'miss',
    similarity: bestScore,
    feedback: 'Missed the blank—review the revealed sentence or tap Again for a Pudding Break.',
  }
}
