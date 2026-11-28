import { Type } from '@google/genai'
import { z } from 'zod'
import {
  createGeminiClient,
  executeWithFreeTierModel,
  type FreeTierModel,
} from './modelRouter'

const ENRICHER_MODEL: FreeTierModel = 'gemini-3.5-flash-lite'

const cardEnrichmentSchema = z.object({
  plausibleDistractors: z
    .array(z.string().trim().min(1).max(300))
    .min(3)
    .max(5),
  remediationNote: z.string().trim().min(4).max(360),
  clozeSentence: z
    .string()
    .trim()
    .refine((val) => /\{\{c1::[^}]+\}\}/.test(val), {
      message: 'clozeSentence must include a {{c1::target}} highlight',
    }),
})

export interface CardEnrichmentResult {
  plausibleDistractors: [string, string, string]
  remediationNote: string
  clozeSentence: string
}

const ENRICH_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    plausibleDistractors: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    remediationNote: { type: Type.STRING },
    clozeSentence: { type: Type.STRING },
  },
  required: ['plausibleDistractors', 'remediationNote', 'clozeSentence'],
}

const SYSTEM_INSTRUCTION = [
  'You enrich a single student flashcard for Purin Study.',
  'Given a Question and its Correct Answer, generate:',
  '1. `plausibleDistractors`: EXACTLY 3 distinct, realistic wrong answers matching the tone and length of the Correct Answer (never repeat the Correct Answer).',
  '2. `remediationNote`: A warm, concise 1-2 sentence explanation or mnemonic for a Pudding Break hint when the student misses the card.',
  '3. `clozeSentence`: One concise study sentence wrapping the core answer phrase in `{{c1::target}}` markers.',
  'Return strictly valid JSON.',
].join('\n')

function stripJsonFence(raw: string): string {
  const trimmed = raw.trim()
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  return fenced ? fenced[1].trim() : trimmed
}

function parseEnrichment(
  rawText: string,
  idealAnswer: string,
): { ok: true; data: CardEnrichmentResult } | { ok: false; reason: string } {
  let jsonValue: unknown
  try {
    jsonValue = JSON.parse(stripJsonFence(rawText))
  } catch (err) {
    return {
      ok: false,
      reason: `Invalid JSON: ${err instanceof Error ? err.message : 'parse failed'}`,
    }
  }

  const parsed = cardEnrichmentSchema.safeParse(jsonValue)
  if (!parsed.success) {
    const summary = parsed.error.issues
      .slice(0, 4)
      .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
      .join('; ')
    return { ok: false, reason: summary }
  }

  const answerLower = idealAnswer.trim().toLowerCase()
  const unique: string[] = []
  const seen = new Set<string>([answerLower])
  for (const d of parsed.data.plausibleDistractors) {
    const cleaned = d.trim()
    const key = cleaned.toLowerCase()
    if (cleaned && !seen.has(key)) {
      seen.add(key)
      unique.push(cleaned)
    }
    if (unique.length === 3) break
  }

  if (unique.length < 3) {
    return {
      ok: false,
      reason: 'Expected 3 distinct distractors different from the correct answer.',
    }
  }

  return {
    ok: true,
    data: {
      plausibleDistractors: [unique[0], unique[1], unique[2]],
      remediationNote: parsed.data.remediationNote,
      clozeSentence: parsed.data.clozeSentence,
    },
  }
}

/**
 * Enriches a single manual card using `gemini-3.5-flash-lite` (highest free-tier RPD),
 * generating 3 plausible distractors, a concise remediationNote, and a clozeSentence
 * with `{{c1::target}}` markers.
 */
export async function enrichManualCard(input: {
  questionPrompt: string
  idealAnswer: string
}): Promise<CardEnrichmentResult> {
  const question = input.questionPrompt.trim()
  const answer = input.idealAnswer.trim()
  if (!question || !answer) {
    throw new Error('Enter both a Question and a Correct Answer first.')
  }

  const ai = createGeminiClient()
  const prompt = `Question: ${question}\nCorrect Answer: ${answer}`

  const response = await executeWithFreeTierModel(
    ENRICHER_MODEL,
    (model, abortSignal) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: ENRICH_RESPONSE_SCHEMA,
          temperature: 0.3,
          abortSignal,
        },
      }),
  )

  const rawText = response.text ?? ''
  const firstPass = parseEnrichment(rawText, answer)
  if (firstPass.ok) {
    return firstPass.data
  }

  // 1 automatic JSON-repair retry
  const repairResponse = await executeWithFreeTierModel(
    ENRICHER_MODEL,
    (model, abortSignal) =>
      ai.models.generateContent({
        model,
        contents: [
          `Fix this JSON output for the flashcard below. Error: ${firstPass.reason}`,
          prompt,
          '',
          'Previous output:',
          rawText.slice(0, 4000),
        ].join('\n'),
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: ENRICH_RESPONSE_SCHEMA,
          temperature: 0.1,
          abortSignal,
        },
      }),
  )

  const repaired = parseEnrichment(repairResponse.text ?? '', answer)
  if (!repaired.ok) {
    throw new Error(`Could not enrich card: ${repaired.reason}`)
  }

  return repaired.data
}
