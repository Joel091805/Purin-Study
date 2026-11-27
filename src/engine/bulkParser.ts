import type { NewConceptDraft } from '../db/dexie'

export interface ParsedBulkCard {
  coreTerm: string
  questionPrompt: string
  idealAnswer: string
  clozeSentence: string
  remediationNote: string
}

function buildDefaultCloze(term: string, answer: string): string {
  if (answer.includes('{{c1::')) return answer
  const trimmedTerm = term.trim()
  if (trimmedTerm.length > 0 && trimmedTerm.length <= 48) {
    return `{{c1::${trimmedTerm}}} — ${answer.trim()}`
  }
  return ''
}

function stripLeadingListMarker(line: string): string {
  return line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()
}

/**
 * Offline bulk parser supporting:
 * 1. `Term :: Definition` (optional third `:: Hint`)
 * 2. `Q: ... A: ...` (same line or consecutive `Q:` / `A:` lines)
 * 3. Tab-separated values (`Term\tDefinition` or `Term\tDefinition\tHint`)
 */
export function parseBulkPasteText(rawText: string): ParsedBulkCard[] {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())

  const results: ParsedBulkCard[] = []
  let pendingQuestion: string | null = null

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i]
    if (!rawLine) {
      pendingQuestion = null
      continue
    }

    const line = stripLeadingListMarker(rawLine)

    // Pattern 1: Single-line Q: ... A: ...
    const singleLineQA = line.match(/^Q:\s*(.+?)\s+A:\s*(.+)$/i)
    if (singleLineQA) {
      const prompt = singleLineQA[1].trim()
      const answer = singleLineQA[2].trim()
      if (prompt && answer) {
        results.push({
          coreTerm: prompt.slice(0, 64),
          questionPrompt: prompt,
          idealAnswer: answer,
          clozeSentence: buildDefaultCloze(prompt.slice(0, 40), answer),
          remediationNote: '',
        })
      }
      pendingQuestion = null
      continue
    }

    // Pattern 2a: Multi-line Q:
    const qMatch = line.match(/^Q:\s*(.+)$/i)
    if (qMatch) {
      pendingQuestion = qMatch[1].trim()
      continue
    }

    // Pattern 2b: Multi-line A:
    const aMatch = line.match(/^A:\s*(.+)$/i)
    if (aMatch && pendingQuestion) {
      const answer = aMatch[1].trim()
      if (answer) {
        results.push({
          coreTerm: pendingQuestion.slice(0, 64),
          questionPrompt: pendingQuestion,
          idealAnswer: answer,
          clozeSentence: buildDefaultCloze(pendingQuestion.slice(0, 40), answer),
          remediationNote: '',
        })
      }
      pendingQuestion = null
      continue
    }

    // Pattern 3: `Term :: Definition` (optional `:: Hint`)
    if (line.includes('::')) {
      const parts = line.split('::').map((p) => p.trim())
      const [term, definition, hint = ''] = parts
      if (term && definition) {
        results.push({
          coreTerm: term,
          questionPrompt: term,
          idealAnswer: definition,
          clozeSentence: buildDefaultCloze(term, definition),
          remediationNote: hint,
        })
      }
      pendingQuestion = null
      continue
    }

    // Pattern 4: Tab-separated (`Term\tDefinition[\tHint]`)
    if (line.includes('\t')) {
      const parts = line.split('\t').map((p) => p.trim())
      const [term, definition, hint = ''] = parts
      if (term && definition) {
        results.push({
          coreTerm: term,
          questionPrompt: term,
          idealAnswer: definition,
          clozeSentence: buildDefaultCloze(term, definition),
          remediationNote: hint,
        })
      }
      pendingQuestion = null
    }
  }

  return results
}

export function toConceptDrafts(
  deckId: string,
  parsed: ParsedBulkCard[],
): NewConceptDraft[] {
  return parsed.map((item) => ({
    deckId,
    coreTerm: item.coreTerm,
    questionPrompt: item.questionPrompt,
    idealAnswer: item.idealAnswer,
    clozeSentence: item.clozeSentence,
    remediationNote: item.remediationNote,
    cognitiveLevel: 'recall',
    tags: [],
  }))
}
