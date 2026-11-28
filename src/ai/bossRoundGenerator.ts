import {
  ThinkingLevel,
  Type,
  type GenerateContentConfig,
  type GenerateContentParameters,
  type GoogleGenAI,
} from '@google/genai'
import { z } from 'zod'
import type { Concept, Deck } from '../db/schema'
import {
  buildMcqChoices,
  normalizeForComparison,
  type McqChoice,
} from '../engine/testModes'
import {
  createGeminiClient,
  executeWithFreeTierModel,
  formatGeminiError,
  hasApiKey,
  type FreeTierModel,
} from './modelRouter'

const BOSS_MODEL: FreeTierModel = 'gemini-3.5-flash'
const BOSS_MAX_OUTPUT_TOKENS = 8192
export const BOSS_ROUND_MAX_QUESTIONS = 10
export const BOSS_ROUND_MIN_LIBRARY_CARDS = 4

export interface BossRoundQuestion {
  id: string
  conceptId: string
  deckId: string
  deckTitle: string
  coreTerm: string
  scenarioPrompt: string
  correctAnswer: string
  distractors: [string, string, string]
  choices: McqChoice[]
  explanation: string
  source: 'ai' | 'offline'
}

export interface BossRoundGenerationResult {
  questions: BossRoundQuestion[]
  mode: 'ai' | 'offline'
  weakSpotCount: number
  fallbackNotice?: string
}

const bossQuestionItemSchema = z.object({
  conceptId: z.string().trim().min(1),
  scenarioPrompt: z.string().trim().min(10).max(700),
  correctAnswer: z.string().trim().min(1).max(360),
  distractors: z.array(z.string().trim().min(1).max(360)).min(3).max(5),
  explanation: z.string().trim().min(6).max(460),
})

const bossRoundEnvelopeSchema = z.object({
  questions: z.array(bossQuestionItemSchema).min(1),
})

const BOSS_ROUND_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          conceptId: { type: Type.STRING },
          scenarioPrompt: { type: Type.STRING },
          correctAnswer: { type: Type.STRING },
          distractors: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          explanation: { type: Type.STRING },
        },
        required: [
          'conceptId',
          'scenarioPrompt',
          'correctAnswer',
          'distractors',
          'explanation',
        ],
      },
    },
  },
  required: ['questions'],
}

const SYSTEM_INSTRUCTION = [
  'You are Purin Study’s Weekly Boss Round quiz architect.',
  'Given up to 10 high-priority study concepts from a student’s library (ranked by most lapses and lowest stability), synthesize ONE applied scenario or cross-topic multiple-choice question per concept.',
  'Strict rules for every question:',
  '1. `conceptId`: Must match one of the exact `conceptId` strings provided in the input.',
  '2. `scenarioPrompt`: Write a short, vivid real-world scenario, troubleshooting case, or cross-topic application question (1–3 sentences) that tests true understanding rather than rote memorization.',
  '3. `correctAnswer`: Concise, unambiguously correct answer matching the concept’s reference answer.',
  '4. `distractors`: EXACTLY 3 distinct, plausible wrong answers similar in tone and length to `correctAnswer` (never repeat `correctAnswer`).',
  '5. `explanation`: 1–2 warm, clear sentences explaining why the correct answer works in this scenario.',
  'Cover every provided `conceptId` once. Return strictly valid JSON.',
].join('\n')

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

function buildShuffledChoices(
  correctAnswer: string,
  distractors: [string, string, string],
  seedKey: string,
): McqChoice[] {
  const raw = [
    { id: 'correct', text: correctAnswer, isCorrect: true },
    ...distractors.map((text, idx) => ({
      id: `dist_${idx}`,
      text,
      isCorrect: false,
    })),
  ]
  const shuffled = seededShuffle(raw, seedKey)
  const shortcuts: ReadonlyArray<'1' | '2' | '3' | '4'> = ['1', '2', '3', '4']
  return shuffled.map((item, idx) => ({
    ...item,
    shortcut: shortcuts[idx] ?? '4',
  }))
}

/**
 * Counts how many concepts across the library currently have `lapses > 0`.
 */
export function countWeakSpotConcepts(allConcepts: readonly Concept[]): number {
  let count = 0
  for (const c of allConcepts) {
    if (c.lapses > 0) count++
  }
  return count
}

/**
 * Selects up to 10 concepts across the user's library ranked by:
 * 1. Highest `lapses` descending
 * 2. Lowest `stability` ascending
 * 3. Earliest `due` ascending (tie-breaker)
 */
export function selectBossRoundConcepts(
  allConcepts: readonly Concept[],
  limit = BOSS_ROUND_MAX_QUESTIONS,
): Concept[] {
  const valid = allConcepts.filter(
    (c) => c.questionPrompt.trim().length > 0 && c.idealAnswer.trim().length > 0,
  )
  const ranked = [...valid].sort((a, b) => {
    if (b.lapses !== a.lapses) return b.lapses - a.lapses
    if (a.stability !== b.stability) return a.stability - b.stability
    if (a.due !== b.due) return a.due - b.due
    return a.createdAt - b.createdAt
  })
  return ranked.slice(0, Math.max(1, limit))
}

/**
 * Deterministic 100% offline Boss Round builder using each concept's real
 * `questionPrompt`, `idealAnswer`, `remediationNote`, and `buildMcqChoices()`.
 */
export function buildOfflineBossRoundQuestions(
  selectedConcepts: readonly Concept[],
  allConcepts: readonly Concept[],
  decks: readonly Deck[],
  seedSalt = 'offline_boss',
): BossRoundQuestion[] {
  const deckTitleMap = new Map<string, string>()
  for (const d of decks) deckTitleMap.set(d.id, d.title)

  const byDeck = new Map<string, Concept[]>()
  for (const c of allConcepts) {
    const list = byDeck.get(c.deckId) ?? []
    list.push(c)
    byDeck.set(c.deckId, list)
  }

  return selectedConcepts.map((concept, idx) => {
    const deckConcepts = byDeck.get(concept.deckId) ?? selectedConcepts
    const choices = buildMcqChoices(
      concept,
      deckConcepts,
      `boss::${seedSalt}::${idx}::${concept.id}`,
      allConcepts,
    )
    const distractorTexts = choices
      .filter((choice) => !choice.isCorrect)
      .map((choice) => choice.text)
    const distractors: [string, string, string] = [
      distractorTexts[0] ?? 'None of the above',
      distractorTexts[1] ?? 'All of the above',
      distractorTexts[2] ?? 'Not applicable to this concept',
    ]

    const deckTitle = deckTitleMap.get(concept.deckId) ?? 'Study Library'
    const explanation =
      concept.remediationNote.trim() ||
      `Key takeaway for ${concept.coreTerm || 'this concept'}: ${concept.idealAnswer.trim()}`

    return {
      id: `boss_offline_${idx}_${concept.id}`,
      conceptId: concept.id,
      deckId: concept.deckId,
      deckTitle,
      coreTerm: concept.coreTerm.trim() || deckTitle,
      scenarioPrompt: concept.questionPrompt.trim(),
      correctAnswer: concept.idealAnswer.trim(),
      distractors,
      choices,
      explanation,
      source: 'offline',
    }
  })
}

function stripJsonFence(raw: string): string {
  const trimmed = raw.trim()
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  return fenced ? fenced[1].trim() : trimmed
}

function isThinkingConfigUnsupportedError(err: unknown): boolean {
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message?: unknown }).message ?? '')
          : ''

  return /thinking[\s_-]?(?:config|level|budget)|does not support thinking|thinking is not supported|unknown name "thinking/i.test(
    message,
  )
}

async function generateWithMinimalThinking(
  ai: GoogleGenAI,
  model: string,
  contents: GenerateContentParameters['contents'],
  baseConfig: Omit<GenerateContentConfig, 'abortSignal' | 'thinkingConfig'>,
  abortSignal: AbortSignal,
) {
  try {
    return await ai.models.generateContent({
      model,
      contents,
      config: {
        ...baseConfig,
        abortSignal,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      },
    })
  } catch (err) {
    if (!abortSignal.aborted && isThinkingConfigUnsupportedError(err)) {
      return ai.models.generateContent({
        model,
        contents,
        config: {
          ...baseConfig,
          abortSignal,
        },
      })
    }
    throw err
  }
}

function parseAndValidateBossRound(
  rawText: string,
  selectedConcepts: readonly Concept[],
  deckTitleMap: Map<string, string>,
  seedSalt: string,
): { ok: true; data: BossRoundQuestion[] } | { ok: false; reason: string } {
  let jsonValue: unknown
  try {
    jsonValue = JSON.parse(stripJsonFence(rawText))
  } catch (err) {
    return {
      ok: false,
      reason: `Invalid JSON syntax: ${err instanceof Error ? err.message : 'parse failed'}`,
    }
  }

  const parsed = bossRoundEnvelopeSchema.safeParse(jsonValue)
  if (!parsed.success) {
    const summary = parsed.error.issues
      .slice(0, 4)
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
      .join('; ')
    return { ok: false, reason: summary }
  }

  const conceptById = new Map<string, Concept>()
  for (const c of selectedConcepts) conceptById.set(c.id, c)

  const seenConceptIds = new Set<string>()
  const questions: BossRoundQuestion[] = []

  for (const [idx, item] of parsed.data.questions.entries()) {
    const concept = conceptById.get(item.conceptId)
    if (!concept || seenConceptIds.has(concept.id)) continue

    const normCorrect = normalizeForComparison(item.correctAnswer)
    const seenChoices = new Set<string>(normCorrect ? [normCorrect] : [])
    const distinctDistractors: string[] = []

    for (const d of item.distractors) {
      const cleaned = d.trim()
      const norm = normalizeForComparison(cleaned)
      if (cleaned && norm && !seenChoices.has(norm)) {
        seenChoices.add(norm)
        distinctDistractors.push(cleaned)
      }
      if (distinctDistractors.length === 3) break
    }

    if (distinctDistractors.length < 3) continue

    const distractors: [string, string, string] = [
      distinctDistractors[0],
      distinctDistractors[1],
      distinctDistractors[2],
    ]
    const deckTitle = deckTitleMap.get(concept.deckId) ?? 'Study Library'
    const choices = buildShuffledChoices(
      item.correctAnswer,
      distractors,
      `boss_ai::${seedSalt}::${idx}::${concept.id}`,
    )

    seenConceptIds.add(concept.id)
    questions.push({
      id: `boss_ai_${idx}_${concept.id}`,
      conceptId: concept.id,
      deckId: concept.deckId,
      deckTitle,
      coreTerm: concept.coreTerm.trim() || deckTitle,
      scenarioPrompt: item.scenarioPrompt,
      correctAnswer: item.correctAnswer,
      distractors,
      choices,
      explanation: item.explanation,
      source: 'ai',
    })
  }

  if (questions.length === 0) {
    return {
      ok: false,
      reason:
        'None of the generated questions matched the provided conceptIds with 3 distinct distractors.',
    }
  }

  return { ok: true, data: questions }
}

function buildBossPrompt(
  selectedConcepts: readonly Concept[],
  deckTitleMap: Map<string, string>,
): string {
  const items = selectedConcepts.map((c, idx) => {
    const deckTitle = deckTitleMap.get(c.deckId) ?? 'General'
    return [
      `[${idx + 1}] conceptId: ${c.id}`,
      `Deck: ${deckTitle}`,
      `Core Term: ${c.coreTerm || '(untitled)'}`,
      `Lapses: ${c.lapses} | Stability: ${c.stability.toFixed(1)}d`,
      `Original Question: ${c.questionPrompt}`,
      `Reference Answer: ${c.idealAnswer}`,
      c.remediationNote.trim() ? `Hint: ${c.remediationNote.trim()}` : null,
    ]
      .filter((line): line is string => line !== null)
      .join('\n')
  })

  return [
    `Generate ${selectedConcepts.length} cross-topic scenario/application multiple-choice questions for this student's Weekly Boss Round (one for each conceptId below):`,
    '',
    items.join('\n\n'),
  ].join('\n')
}

/**
 * Generates a Weekly Boss Round quiz targeting up to 10 highest-lapse /
 * lowest-stability concepts across the user's library.
 * - Uses `executeWithFreeTierModel()` + Zod validation (+ 1 repair retry) when
 *   a Google AI Studio API key is saved and the browser is online.
 * - Falls back cleanly and deterministically to offline Boss Round questions
 *   when offline, without an API key, or if the AI request fails.
 */
export async function generateBossRound(params: {
  allConcepts: readonly Concept[]
  decks: readonly Deck[]
  preferOffline?: boolean
  signal?: AbortSignal
}): Promise<BossRoundGenerationResult> {
  const selectedConcepts = selectBossRoundConcepts(
    params.allConcepts,
    BOSS_ROUND_MAX_QUESTIONS,
  )
  const weakSpotCount = countWeakSpotConcepts(selectedConcepts)
  const seedSalt = String(Date.now())

  if (selectedConcepts.length === 0) {
    return {
      questions: [],
      mode: 'offline',
      weakSpotCount: 0,
    }
  }

  const deckTitleMap = new Map<string, string>()
  for (const d of params.decks) deckTitleMap.set(d.id, d.title)

  const isOnline =
    typeof navigator === 'undefined' || navigator.onLine !== false
  const canUseAi = !params.preferOffline && hasApiKey() && isOnline

  if (!canUseAi) {
    return {
      questions: buildOfflineBossRoundQuestions(
        selectedConcepts,
        params.allConcepts,
        params.decks,
        seedSalt,
      ),
      mode: 'offline',
      weakSpotCount,
      fallbackNotice: !isOnline
        ? 'Offline Boss Round ready — using your local deck cards.'
        : undefined,
    }
  }

  try {
    const ai = createGeminiClient()
    const prompt = buildBossPrompt(selectedConcepts, deckTitleMap)

    const response = await executeWithFreeTierModel(
      BOSS_MODEL,
      (model, abortSignal) =>
        generateWithMinimalThinking(
          ai,
          model,
          prompt,
          {
            systemInstruction: SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: BOSS_ROUND_RESPONSE_SCHEMA,
            temperature: 0.35,
            maxOutputTokens: BOSS_MAX_OUTPUT_TOKENS,
          },
          abortSignal,
        ),
      { signal: params.signal },
    )

    const rawText = response.text ?? ''
    const firstPass = parseAndValidateBossRound(
      rawText,
      selectedConcepts,
      deckTitleMap,
      seedSalt,
    )

    let aiQuestions: BossRoundQuestion[] | null = firstPass.ok
      ? firstPass.data
      : null

    if (!aiQuestions && !firstPass.ok) {
      const repairResponse = await executeWithFreeTierModel(
        BOSS_MODEL,
        (model, abortSignal) =>
          generateWithMinimalThinking(
            ai,
            model,
            [
              'The previous Boss Round JSON failed validation.',
              `Validation errors: ${firstPass.reason}`,
              'Return valid JSON matching the schema with exact conceptIds from the list and 3 distinct distractors per question.',
              '',
              prompt,
              '',
              'Previous output:',
              rawText.slice(0, 12_000),
            ].join('\n'),
            {
              systemInstruction: SYSTEM_INSTRUCTION,
              responseMimeType: 'application/json',
              responseSchema: BOSS_ROUND_RESPONSE_SCHEMA,
              temperature: 0.1,
              maxOutputTokens: BOSS_MAX_OUTPUT_TOKENS,
            },
            abortSignal,
          ),
        { signal: params.signal },
      )

      const repaired = parseAndValidateBossRound(
        repairResponse.text ?? '',
        selectedConcepts,
        deckTitleMap,
        seedSalt,
      )
      if (repaired.ok) {
        aiQuestions = repaired.data
      }
    }

    if (aiQuestions && aiQuestions.length > 0) {
      // Fill any missing concepts deterministically so the round stays complete
      const coveredIds = new Set(aiQuestions.map((q) => q.conceptId))
      const missingConcepts = selectedConcepts.filter(
        (c) => !coveredIds.has(c.id),
      )
      const filler =
        missingConcepts.length > 0
          ? buildOfflineBossRoundQuestions(
              missingConcepts,
              params.allConcepts,
              params.decks,
              seedSalt,
            )
          : []
      return {
        questions: [...aiQuestions, ...filler],
        mode: 'ai',
        weakSpotCount,
      }
    }

    return {
      questions: buildOfflineBossRoundQuestions(
        selectedConcepts,
        params.allConcepts,
        params.decks,
        seedSalt,
      ),
      mode: 'offline',
      weakSpotCount,
      fallbackNotice:
        'Switched to offline Boss Round cards so you can start right away.',
    }
  } catch (err) {
    if (params.signal?.aborted) {
      throw err
    }
    return {
      questions: buildOfflineBossRoundQuestions(
        selectedConcepts,
        params.allConcepts,
        params.decks,
        seedSalt,
      ),
      mode: 'offline',
      weakSpotCount,
      fallbackNotice: `${formatGeminiError(err)} Using offline Boss Round cards instead.`,
    }
  }
}
