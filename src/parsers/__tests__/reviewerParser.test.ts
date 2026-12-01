import { describe, expect, it } from 'vitest'
import { filterCleanStudyTags } from '../../engine/testModes'
import { parseVerbatimReviewer } from '../reviewerParser'

describe('reviewerParser', () => {
  it('extracts numbered Answer + Question blocks verbatim with active chapter sectionLabel tracking', () => {
    const text = `
Chapter 5: The Propaganda Movement
Identification
1. La Solidaridad
Question: What was the official newspaper founded by
Filipino reformists in Spain?
2. J. P. Rizal
Question: Who collaborated with
A. Bonifacio and other patriots in inspiring reform?
`
    const drafts = parseVerbatimReviewer([
      { sectionLabel: 'Page 1', text },
    ])

    expect(drafts).toHaveLength(2)

    expect(drafts[0]).toMatchObject({
      cardFormat: 'qa',
      idealAnswer: 'La Solidaridad',
      questionPrompt:
        'What was the official newspaper founded by Filipino reformists in Spain?',
      sectionLabel: 'Chapter 5: The Propaganda Movement • Identification',
      tags: ['Chapter 5: The Propaganda Movement'],
    })

    // Preserves personal initials ("J. P. Rizal") and wrapped "A. Bonifacio" inside question
    expect(drafts[1]).toMatchObject({
      cardFormat: 'qa',
      idealAnswer: 'J. P. Rizal',
      questionPrompt:
        'Who collaborated with A. Bonifacio and other patriots in inspiring reform?',
      sectionLabel: 'Chapter 5: The Propaganda Movement • Identification',
      tags: ['Chapter 5: The Propaganda Movement'],
    })
  })

  it('strips matching-type letter prefixes while keeping personal initials intact', () => {
    const text = `
Chapter 6: Noli Me Tangere
Matching Type
1. W. Doña Victoria
Question: Pretended to be a Spanish aristocrat married to Don Tiburcio.
2. A. Elias
Question: Mysterious boatman who saved Crisostomo Ibarra.
`
    const drafts = parseVerbatimReviewer([
      { sectionLabel: 'Page 2', text },
    ])

    expect(drafts).toHaveLength(2)
    expect(drafts[0].idealAnswer).toBe('Doña Victoria')
    expect(drafts[0].sectionLabel).toBe(
      'Chapter 6: Noli Me Tangere • Matching Type',
    )
    expect(drafts[0].tags).toEqual(['Chapter 6: Noli Me Tangere'])
    expect(drafts[1].idealAnswer).toBe('Elias')
  })

  it('parses native TRUE/FALSE + Question blocks into true_false cards with isTrueAnswer', () => {
    const text = `
Chapter 7: Dapitan Exile
True or False
1. TRUE
Question: Rizal established a community school for boys during his exile in Dapitan.
2. FALSE
Question: Rizal refused to treat patients while living in Dapitan.
`
    const drafts = parseVerbatimReviewer([
      { sectionLabel: 'Page 3', text },
    ])

    expect(drafts).toHaveLength(2)

    expect(drafts[0]).toMatchObject({
      cardFormat: 'true_false',
      idealAnswer: 'True',
      isTrueAnswer: true,
      questionPrompt:
        'Rizal established a community school for boys during his exile in Dapitan.',
      sectionLabel: 'Chapter 7: Dapitan Exile • True or False',
      tags: ['Chapter 7: Dapitan Exile'],
    })

    expect(drafts[1]).toMatchObject({
      cardFormat: 'true_false',
      idealAnswer: 'False',
      isTrueAnswer: false,
      questionPrompt:
        'Rizal refused to treat patients while living in Dapitan.',
      sectionLabel: 'Chapter 7: Dapitan Exile • True or False',
    })
  })

  it('strips exam-section noise tags via filterCleanStudyTags while preserving topic tags', () => {
    const cleaned = filterCleanStudyTags([
      'Identification',
      'Matching Type',
      'True or False',
      'Multiple Choice',
      'Enumeration',
      'Chapter 5',
      'chapter 5',
      '  OSPF Routing  ',
      '',
    ])

    expect(cleaned).toEqual(['Chapter 5', 'OSPF Routing'])
  })
})
