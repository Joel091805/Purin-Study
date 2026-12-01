import { describe, expect, it } from 'vitest'
import {
  applyTextareaRangeToCloze,
  buildCombinedClozeSentence,
  buildHighlightedPhrases,
  canBridgeHighlightTokens,
  parseInitialCloze,
  tokenizeHighlightText,
} from '../clozeHighlighter'

describe('clozeHighlighter', () => {
  it('preserves line breaks as isNewline tokens without bridging highlights across lines', () => {
    const text = 'Alpha beta\nGamma delta'
    const tokens = tokenizeHighlightText(text)
    const newlineTokens = tokens.filter((t) => t.isNewline)

    expect(newlineTokens).toHaveLength(1)
    expect(newlineTokens[0].text).toBe('\n')
    expect(newlineTokens[0].isWord).toBe(false)
    expect(newlineTokens[0].wordIndex).toBeNull()
    expect(canBridgeHighlightTokens('\n')).toBe(false)
    expect(canBridgeHighlightTokens('\r\n')).toBe(false)

    // Highlight word 1 ("beta") and word 2 ("Gamma") across the newline
    const phrases = buildHighlightedPhrases(text, tokens, new Set([1, 2]))
    expect(phrases.map((p) => p.phrase)).toEqual(['beta', 'Gamma'])

    const combined = buildCombinedClozeSentence(text, phrases, 'answer')
    expect(combined).toBe('Alpha {{c1::beta}}\n{{c1::Gamma}} delta')
  })

  it('parses initial {{c1::...}} cloze markup back into rawText and highlighted word indices', () => {
    const source = 'The {{c1::mitochondria}} generates {{c1::cellular ATP}}.'
    const parsed = parseInitialCloze(source)

    expect(parsed.rawText).toBe('The mitochondria generates cellular ATP.')
    expect(Array.from(parsed.highlightedWordIndices).sort((a, b) => a - b)).toEqual([
      1, 3, 4,
    ])
  })

  it('expands partial textarea selections to whole words and preserves existing highlights', () => {
    const raw = 'Backbone Area 0 connects all other areas'
    // Select inside "Backbone" (partial: "ackb")
    const first = applyTextareaRangeToCloze(raw, '', 1, 5)
    expect(first).not.toBeNull()
    expect(first?.phrases).toEqual(['Backbone'])
    expect(first?.clozeSentence).toBe(
      '{{c1::Backbone}} Area 0 connects all other areas',
    )
    expect(first?.wordCount).toBe(1)

    // Add adjacent word "Area" via partial selection ("re") -> merges into "Backbone Area"
    const areaStart = raw.indexOf('Area')
    const second = applyTextareaRangeToCloze(
      raw,
      first!.clozeSentence,
      areaStart + 1,
      areaStart + 3,
    )
    expect(second).not.toBeNull()
    expect(second?.phrases).toEqual(['Backbone Area'])
    expect(second?.clozeSentence).toBe(
      '{{c1::Backbone Area}} 0 connects all other areas',
    )
    expect(second?.wordCount).toBe(2)

    // Whitespace-only or collapsed range returns null
    expect(applyTextareaRangeToCloze(raw, '', 4, 4)).toBeNull()
    expect(applyTextareaRangeToCloze(raw, '', 8, 9)).toBeNull()
  })

  it('merges adjacent highlighted words into a single phrase in buildCombinedClozeSentence', () => {
    const raw = 'Jose Protacio Rizal wrote Noli Me Tangere'
    const tokens = tokenizeHighlightText(raw)
    // Highlight "Jose" (0), "Protacio" (1), "Rizal" (2), and "Noli" (4), "Me" (5), "Tangere" (6)
    const phrases = buildHighlightedPhrases(
      raw,
      tokens,
      new Set([0, 1, 2, 4, 5, 6]),
    )
    expect(phrases.map((p) => p.phrase)).toEqual([
      'Jose Protacio Rizal',
      'Noli Me Tangere',
    ])

    const combined = buildCombinedClozeSentence(raw, phrases, 'single_card')
    expect(combined).toBe(
      '{{c1::Jose Protacio Rizal}} wrote {{c1::Noli Me Tangere}}',
    )
  })
})
