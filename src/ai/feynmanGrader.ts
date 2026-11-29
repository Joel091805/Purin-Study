import {
  ThinkingLevel,
  Type,
  type GenerateContentConfig,
  type GenerateContentParameters,
  type GoogleGenAI,
} from '@google/genai'
import { z } from 'zod'
import type { Concept } from '../db/schema'
import { filterCleanStudyTags, isBooleanConcept } from '../engine/testModes'
import {
  createGeminiClient,
  executeWithFreeTierModel,
  type FreeTierModel,
} from './modelRouter'

const GRADER_MODEL: FreeTierModel = 'gemini-3.5-flash-lite'
const GRADER_TIMEOUT_MS = 12_000
const GRADER_MAX_OUTPUT_TOKENS = 700

export type FeynmanTargetMode = 'concept' | 'topic'

export interface FeynmanTopicCluster {
  id: string
  tag: string
  topicTitle: string
  promptText: string
  concepts: Concept[]
}

export interface FeynmanGradeInput {
  mode?: FeynmanTargetMode
  topicTitle?: string
  promptText?: string
  deckTitle?: string
  subjectTag?: string
  concepts: Concept[]
  explanation: string
}

export interface FeynmanGradeResult {
  score: number
  nailed: string[]
  missed: string[]
  misstated: string[]
  miniLesson: string
}

const feynmanGradeSchema = z.object({
  score: z.number().min(0).max(100),
  nailed: z.array(z.string().trim().min(1).max(320)).max(6),
  missed: z.array(z.string().trim().min(1).max(320)).max(6),
  misstated: z.array(z.string().trim().min(1).max(320)).max(6),
  miniLesson: z.string().trim().min(12).max(700),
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
    miniLesson: { type: Type.STRING },
  },
  required: ['score', 'nailed', 'missed', 'misstated', 'miniLesson'],
}

const SYSTEM_INSTRUCTION = [
  'You are an encouraging, deeply knowledgeable university professor conducting a Feynman Teach-Back session for Purin Study.',
  'A student is explaining a concept or chapter topic in plain words as if teaching a classmate.',
  '',
  'CORE PEDAGOGICAL RULES:',
  '- Evaluate conceptual understanding, reasoning, cause-and-effect, core mechanisms, and historical/scientific/technical significance using YOUR OWN authoritative subject-matter domain knowledge.',
  '- Any flashcard note provided in the prompt is ONLY optional background context showing what the student’s brief note mentions—NEVER grade as a literal string-diff or strict rubric check against the flashcard text.',
  '- NEVER penalize the student or list omissions under `missed` for skipping trivial flashcard wording, rote phrasing, minor dates, or middle names (for example, omitting "Protacio" when accurately explaining José Rizal’s role and ideas) when they demonstrate genuine understanding.',
  '- Actually TEACH in `miniLesson`: give 2–3 crystal-clear, illuminating sentences explaining the core mechanism, historical/technical significance, or key nuance so the student learns something richer than a 1-line flashcard.',
  '',
  'SCORING CALIBRATION (0–100 integer):',
  '- 85–100: Strong conceptual grasp with accurate reasoning, mechanism, or significance in their own words.',
  '- 65–84: Solid core understanding with 1–2 meaningful conceptual nuances or mechanisms worth deepening.',
  '- 0–64: Incomplete, vague, off-topic, or contains significant misconceptions.',
  '',
  'Return strictly valid, concise JSON so feedback arrives rapidly:',
  '1. `score`: integer 0–100 reflecting true conceptual understanding.',
  '2. `nailed`: max 3 short, concrete bullets (0–3 items, 1 crisp sentence each) highlighting specific ideas, reasoning, or connections the student explained accurately.',
  '3. `missed`: max 3 short bullets (0–3 items, 1 crisp sentence each) for meaningful conceptual angles, mechanisms, or cause-and-effect points that would deepen mastery (empty array if thorough; never petty wording or middle-name omissions).',
  '4. `misstated`: max 3 short, gentle factual corrections (0–3 items) STRICTLY for genuine factual inaccuracies or conceptual mix-ups. Return an empty array `[]` whenever there are no factual errors.',
  '5. `miniLesson`: 2–3 crisp, illuminating sentences written like a great professor teaching the core mechanism, significance, or missing nuance.',
].join('\n')

const CONCEPTUAL_PROMPT_CUES_RE =
  /\b(why|how|explain|describe|compare|contrast|difference|mechanism|cause|effect|significance|purpose|process|function|impact|role|relationship|distinguish|works?|happens?|lead\s+to|result\s+in|theme|themes)\b/i

const TRIVIAL_RECALL_CUES_RE =
  /\b(what\s+year|when\s+was|when\s+did|full\s+name|middle\s+name|born\s+(?:in|on)|died\s+on|what\s+date|initials|stands\s+for)\b/i

function countWords(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  return trimmed.split(/\s+/).filter(Boolean).length
}

/**
 * Scores a concept for Feynman Teach-Back suitability so rich conceptual,
 * mechanism, and cause-and-effect prompts surface before 1-line trivia
 * or boolean True/False statements.
 */
function scoreConceptRichness(concept: Concept): number {
  let score = 0

  if (isBooleanConcept(concept)) {
    score -= 45
  }

  if (concept.cognitiveLevel === 'comparison') {
    score += 24
  } else if (concept.cognitiveLevel === 'application') {
    score += 20
  }

  if (concept.cardFormat === 'order' || concept.cardFormat === 'match') {
    score += 6
  }

  const prompt = concept.questionPrompt.trim()
  if (CONCEPTUAL_PROMPT_CUES_RE.test(prompt)) {
    score += 28
  }
  if (TRIVIAL_RECALL_CUES_RE.test(prompt)) {
    score -= 16
  }

  const promptWords = countWords(prompt)
  if (promptWords >= 10) {
    score += 8
  }

  const answerWords = countWords(concept.idealAnswer)
  if (answerWords >= 12) {
    score += 22
  } else if (answerWords >= 6) {
    score += 14
  } else if (answerWords >= 3) {
    score += 4
  } else {
    score -= 14
  }

  if (concept.remediationNote.trim().length >= 20) {
    score += 12
  }

  if (concept.lapses > 0) {
    score += Math.min(10, concept.lapses * 3)
  }

  return score
}

/**
 * Sorts individual concepts so rich conceptual/mechanism questions appear
 * ahead of 1-line trivia or True/False cards when opening Teach-Back.
 */
export function prioritizeConceptualConcepts(
  concepts: readonly Concept[],
): Concept[] {
  return concepts
    .map((concept, index) => ({
      concept,
      index,
      richness: scoreConceptRichness(concept),
    }))
    .sort((a, b) => {
      if (b.richness !== a.richness) return b.richness - a.richness
      return a.index - b.index
    })
    .map((entry) => entry.concept)
}

/**
 * Builds clean Chapter / Topic clusters from a deck's `filterCleanStudyTags`
 * tags so learners can explain a whole chapter or theme in Teach-Back mode.
 */
export function buildFeynmanTopicClusters(
  concepts: readonly Concept[],
): FeynmanTopicCluster[] {
  const tagDisplayByKey = new Map<string, string>()
  const grouped = new Map<string, Concept[]>()

  for (const concept of concepts) {
    const cleanTags = filterCleanStudyTags(concept.tags)
    for (const tag of cleanTags) {
      const key = tag.toLowerCase()
      if (!tagDisplayByKey.has(key)) {
        tagDisplayByKey.set(key, tag)
      }
      const list = grouped.get(key)
      if (list) {
        list.push(concept)
      } else {
        grouped.set(key, [concept])
      }
    }
  }

  const sortedKeys = Array.from(tagDisplayByKey.keys()).sort((a, b) =>
    (tagDisplayByKey.get(a) ?? a).localeCompare(
      tagDisplayByKey.get(b) ?? b,
      undefined,
      { numeric: true, sensitivity: 'base' },
    ),
  )

  return sortedKeys.map((key) => {
    const tag = tagDisplayByKey.get(key) ?? key
    const clusterConcepts = prioritizeConceptualConcepts(grouped.get(key) ?? [])
    return {
      id: `topic_${key.replace(/[^a-z0-9]+/g, '_')}`,
      tag,
      topicTitle: tag,
      promptText: `Explain ${tag} in your own words — cover the main ideas, how they connect, and why they matter.`,
      concepts: clusterConcepts,
    }
  })
}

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
      nailed: parsed.data.nailed.slice(0, 3),
      missed: parsed.data.missed.slice(0, 3),
      misstated: parsed.data.misstated.slice(0, 3),
      miniLesson: parsed.data.miniLesson,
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
  const thinkingConfig = /^gemini-2\./i.test(model)
    ? { thinkingBudget: 0 }
    : { thinkingLevel: ThinkingLevel.MINIMAL }

  try {
    return await ai.models.generateContent({
      model,
      contents,
      config: {
        ...baseConfig,
        abortSignal,
        thinkingConfig,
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
 * shared clean tags first, then neighboring deck order.
 */
export function pickRelatedDeckConcepts(
  target: Concept,
  deckConcepts: readonly Concept[],
  maxExtra = 2,
): Concept[] {
  const others = deckConcepts.filter((c) => c.id !== target.id)
  if (others.length === 0 || maxExtra <= 0) return [target]

  const targetTags = new Set(
    filterCleanStudyTags(target.tags).map((t) => t.toLowerCase()),
  )
  const targetIndex = deckConcepts.findIndex((c) => c.id === target.id)

  const scored = others.map((candidate) => {
    let sharedTags = 0
    for (const tag of filterCleanStudyTags(candidate.tags)) {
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

function truncateNote(text: string, maxLen: number): string {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (normalized.length <= maxLen) return normalized
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`
}

function buildProfessorPrompt(input: FeynmanGradeInput): string {
  const mode: FeynmanTargetMode = input.mode ?? 'concept'
  const primary = input.concepts[0]
  const topicTitle =
    input.topicTitle?.trim() ||
    primary?.coreTerm.trim() ||
    primary?.questionPrompt.trim().slice(0, 80) ||
    input.deckTitle?.trim() ||
    'Study Topic'
  const promptText =
    input.promptText?.trim() ||
    primary?.questionPrompt.trim() ||
    `Explain ${topicTitle} in your own words.`

  const contextLines: string[] = []
  if (mode === 'topic') {
    const sample = input.concepts.slice(0, 12)
    for (const concept of sample) {
      const q = truncateNote(concept.questionPrompt, 140)
      const a = truncateNote(concept.idealAnswer, 120)
      if (q && a) {
        contextLines.push(`- ${q} (Brief card note: ${a})`)
      } else if (q) {
        contextLines.push(`- ${q}`)
      }
    }
  } else {
    for (const concept of input.concepts.slice(0, 3)) {
      const parts: string[] = []
      if (concept.idealAnswer.trim()) {
        parts.push(`Card note: ${truncateNote(concept.idealAnswer, 260)}`)
      }
      if (concept.remediationNote.trim()) {
        parts.push(`Study intuition: ${truncateNote(concept.remediationNote, 240)}`)
      }
      if (parts.length > 0) {
        contextLines.push(`- ${parts.join(' | ')}`)
      }
    }
  }

  return [
    input.deckTitle?.trim() ? `Course / Deck: ${input.deckTitle.trim()}` : null,
    input.subjectTag?.trim() ? `Subject: ${input.subjectTag.trim()}` : null,
    `Scope: ${mode === 'topic' ? 'Chapter / Topic Overview' : 'Single Concept'}`,
    `Active Topic: ${topicTitle}`,
    `Prompt Given to Student: ${promptText}`,
    contextLines.length > 0
      ? [
          '',
          'OPTIONAL STUDENT FLASHCARD CONTEXT (brief personal study notes only — NOT an exhaustive answer key; use your own expert domain knowledge to grade and teach):',
          ...contextLines,
        ].join('\n')
      : null,
    '',
    "STUDENT'S TEACH-BACK EXPLANATION:",
    input.explanation.trim(),
  ]
    .filter((section): section is string => section !== null)
    .join('\n')
}

/**
 * Grades a student's free-form Feynman "Teach-Back" explanation as an expert
 * subject-matter professor using Google AI Studio's free-tier Flash-Lite model
 * (`gemini-3.5-flash-lite`, 1000 RPD) with a 12s per-attempt failover timeout,
 * minimal thinking, `maxOutputTokens: 700`, Zod `safeParse()`, and 1 auto-repair retry.
 */
export async function gradeFeynmanTeachBack(
  input: FeynmanGradeInput,
  signal?: AbortSignal,
): Promise<FeynmanGradeResult> {
  if (input.concepts.length === 0 && !input.promptText?.trim()) {
    throw new Error('Select a topic or concept to teach back first.')
  }
  if (input.explanation.trim().length < 10) {
    throw new Error(
      'Write a couple of sentences explaining the concept in your own words first.',
    )
  }

  const ai = createGeminiClient()
  const prompt = buildProfessorPrompt(input)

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
          temperature: 0.3,
          maxOutputTokens: GRADER_MAX_OUTPUT_TOKENS,
        },
        abortSignal,
      ),
    { timeoutMs: GRADER_TIMEOUT_MS, signal },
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
          'Fix the JSON so it strictly contains score (0-100), nailed (max 3 short strings), missed (max 3 short strings), misstated (max 3 short strings), and miniLesson (2-3 crisp sentences).',
          '',
          'Previous output:',
          rawText.slice(0, 4000),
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
    { timeoutMs: GRADER_TIMEOUT_MS, signal },
  )

  const repaired = parseAndValidateGrade(repairResponse.text ?? '')
  if (!repaired.ok) {
    throw new Error(`Could not grade explanation: ${repaired.reason}`)
  }

  return repaired.data
}
