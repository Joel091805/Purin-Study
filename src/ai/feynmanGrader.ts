import {
  ThinkingLevel,
  Type,
  type GenerateContentConfig,
  type GenerateContentParameters,
  type GoogleGenAI,
} from '@google/genai'
import { z } from 'zod'
import type { Concept } from '../db/schema'
import {
  createGeminiClient,
  executeWithFreeTierModel,
  type FreeTierModel,
} from './modelRouter'

const GRADER_MODEL: FreeTierModel = 'gemini-3.5-flash'
const GRADER_MAX_OUTPUT_TOKENS = 4096

export interface FeynmanGradeInput {
  concepts: Concept[]
  explanation: string
  deckTitle?: string
}

export interface FeynmanGradeResult {
  score: number
  nailed: string[]
  missed: string[]
  misstated: string[]
  coachingTip: string
}

const feynmanGradeSchema = z.object({
  score: z.number().min(0).max(100),
  nailed: z.array(z.string().trim().min(1).max(320)).max(6),
  missed: z.array(z.string().trim().min(1).max(320)).max(6),
  misstated: z.array(z.string().trim().min(1).max(320)).max(6),
  coachingTip: z.string().trim().min(4).max(400),
})

const FEYNMAN_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    score: { type: Type.NUMBER },
    nailed: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    missed: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    misstated: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    coachingTip: { type: Type.STRING },
  },
  required: ['score', 'nailed', 'missed', 'misstated', 'coachingTip'],
}

const SYSTEM_INSTRUCTION = [
  'You are Purin Study’s warm, encouraging Feynman Teach-Back coach.',
  'A student is explaining one or a small cluster of related study concepts in their own words as if teaching a classmate.',
  'Evaluate their explanation strictly against the provided reference concept(s) and return JSON with:',
  '1. `score`: integer from 0 to 100 reflecting conceptual accuracy and completeness (be fair to plain-English paraphrases—reward genuine understanding over rote phrasing).',
  '2. `nailed`: 0 to 4 concise bullet points praising specific ideas the student explained accurately.',
  '3. `missed`: 0 to 4 concise bullet points identifying important key points or steps omitted from their explanation.',
  '4. `misstated`: 0 to 4 concise bullet points gently correcting any factual inaccuracies or confusions (empty array if none).',
  '5. `coachingTip`: 1–2 warm, actionable sentences telling the student how to tighten their explanation next time.',
  'Keep every bullet clear, friendly, and concrete. Return strictly valid JSON.',
].join('\n')

function stripJsonFence(raw: string): string {
  const trimmed = raw.trim()
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  return fenced ? fenced[1].trim() : trimmed
}

function parseAndValidateGrade(
  rawText: string,
): { ok: true; data: FeynmanGradeResult } | { ok: false; reason: string } {
  let jsonValue: unknown
  try {
    jsonValue = JSON.parse(stripJsonFence(rawText))
  } catch (err) {
    return {
      ok: false,
      reason: `Invalid JSON syntax: ${err instanceof Error ? err.message : 'parse failed'}`,
    }
  }

  const parsed = feynmanGradeSchema.safeParse(jsonValue)
  if (!parsed.success) {
    const summary = parsed.error.issues
      .slice(0, 4)
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
      .join('; ')
    return { ok: false, reason: summary }
  }

  return {
    ok: true,
    data: {
      score: Math.max(0, Math.min(100, Math.round(parsed.data.score))),
      nailed: parsed.data.nailed,
      missed: parsed.data.missed,
      misstated: parsed.data.misstated,
      coachingTip: parsed.data.coachingTip,
    },
  }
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

/**
 * Picks up to `maxExtra` closely related concepts from the same deck based on
 * shared tags first, then neighboring deck order.
 */
export function pickRelatedDeckConcepts(
  target: Concept,
  deckConcepts: readonly Concept[],
  maxExtra = 2,
): Concept[] {
  const others = deckConcepts.filter((c) => c.id !== target.id)
  if (others.length === 0 || maxExtra <= 0) return [target]

  const targetTags = new Set(target.tags.map((t) => t.toLowerCase()))
  const targetIndex = deckConcepts.findIndex((c) => c.id === target.id)

  const scored = others.map((candidate) => {
    let sharedTags = 0
    for (const tag of candidate.tags) {
      if (targetTags.has(tag.toLowerCase())) sharedTags++
    }
    const idx = deckConcepts.findIndex((c) => c.id === candidate.id)
    const distance = targetIndex >= 0 && idx >= 0 ? Math.abs(idx - targetIndex) : 999
    return { candidate, sharedTags, distance }
  })

  scored.sort((a, b) => {
    if (b.sharedTags !== a.sharedTags) return b.sharedTags - a.sharedTags
    return a.distance - b.distance
  })

  return [target, ...scored.slice(0, maxExtra).map((entry) => entry.candidate)]
}

function buildReferencePrompt(input: FeynmanGradeInput): string {
  const conceptBlocks = input.concepts.slice(0, 3).map((concept, idx) => {
    const lines = [
      `Concept ${idx + 1}: ${concept.coreTerm || concept.questionPrompt.slice(0, 80)}`,
      `Question: ${concept.questionPrompt}`,
      `Reference Answer: ${concept.idealAnswer}`,
    ]
    if (concept.remediationNote.trim()) {
      lines.push(`Key Intuition: ${concept.remediationNote.trim()}`)
    }
    return lines.join('\n')
  })

  return [
    input.deckTitle ? `Deck: ${input.deckTitle}` : null,
    'REFERENCE CONCEPT(S):',
    conceptBlocks.join('\n\n'),
    '',
    'STUDENT TEACH-BACK EXPLANATION:',
    input.explanation.trim(),
  ]
    .filter((line): line is string => line !== null)
    .join('\n')
}

/**
 * Grades a student's free-form Feynman "Teach-Back" explanation using
 * Google AI Studio's free-tier Flash model (`executeWithFreeTierModel`) with
 * `ThinkingLevel.MINIMAL`, `maxOutputTokens: 4096`, Zod `safeParse()`,
 * and 1 automatic JSON-repair retry.
 */
export async function gradeFeynmanTeachBack(
  input: FeynmanGradeInput,
  signal?: AbortSignal,
): Promise<FeynmanGradeResult> {
  if (input.concepts.length === 0) {
    throw new Error('Select at least one concept to teach back.')
  }
  if (input.explanation.trim().length < 10) {
    throw new Error(
      'Write a couple of sentences explaining the concept in your own words first.',
    )
  }

  const ai = createGeminiClient()
  const prompt = buildReferencePrompt(input)

  const response = await executeWithFreeTierModel(
    GRADER_MODEL,
    (model, abortSignal) =>
      generateWithMinimalThinking(
        ai,
        model,
        prompt,
        {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: FEYNMAN_RESPONSE_SCHEMA,
          temperature: 0.25,
          maxOutputTokens: GRADER_MAX_OUTPUT_TOKENS,
        },
        abortSignal,
      ),
    { signal },
  )

  const rawText = response.text ?? ''
  const firstPass = parseAndValidateGrade(rawText)
  if (firstPass.ok) {
    return firstPass.data
  }

  // 1 automatic JSON-repair retry
  const repairResponse = await executeWithFreeTierModel(
    GRADER_MODEL,
    (model, abortSignal) =>
      generateWithMinimalThinking(
        ai,
        model,
        [
          'The previous JSON response failed schema validation.',
          `Validation errors: ${firstPass.reason}`,
          'Fix the JSON so it contains score (0-100), nailed (string[]), missed (string[]), misstated (string[]), and coachingTip (string).',
          '',
          'Previous output:',
          rawText.slice(0, 8000),
        ].join('\n'),
        {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: FEYNMAN_RESPONSE_SCHEMA,
          temperature: 0.1,
          maxOutputTokens: GRADER_MAX_OUTPUT_TOKENS,
        },
        abortSignal,
      ),
    { signal },
  )

  const repaired = parseAndValidateGrade(repairResponse.text ?? '')
  if (!repaired.ok) {
    throw new Error(`Could not grade explanation: ${repaired.reason}`)
  }

  return repaired.data
}
