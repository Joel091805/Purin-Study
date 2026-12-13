import { State } from 'ts-fsrs'
import { describe, expect, it } from 'vitest'
import type { Concept } from '../../db/schema'
import {
  buildMcqChoices,
  buildProgressiveAnswerPlan,
  buildTrueFalseChallenge,
  classifyAnswerBucket,
  computeDeckMasteryStats,
  filterMatchPairsEligibleConcepts,
  getActiveProgressiveSlotIndex,
  isBooleanAnswerText,
  isBooleanConcept,
  matchProgressiveInput,
  matchProgressiveSpaceCommit,
  resolveEffectiveTestMode,
} from '../testModes'

const NOW = new Date('2026-06-01T12:00:00.000Z').getTime()

function makeConcept(id: string, overrides: Partial<Concept> = {}): Concept {
  return {
    id,
    deckId: 'deck_1',
    coreTerm: `Term ${id}`,
    questionPrompt: `Question ${id}`,
    idealAnswer: `Answer ${id}`,
    clozeSentence: '',
    plausibleDistractors: [],
    remediationNote: '',
    cognitiveLevel: 'recall',
    tags: [],
    due: NOW,
    stability: 0,
    difficulty: 0,
    elapsed_days: 0,
    scheduled_days: 0,
    learning_steps: 0,
    reps: 0,
    lapses: 0,
    state: State.New,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

describe('testModes — boolean distractor isolation', () => {
  it('identifies native boolean concepts accurately', () => {
    expect(
      isBooleanConcept(
        makeConcept('tf1', { cardFormat: 'true_false', idealAnswer: 'True' }),
      ),
    ).toBe(true)
    expect(
      isBooleanConcept(makeConcept('tf2', { idealAnswer: '  false  ' })),
    ).toBe(true)
    expect(
      isBooleanConcept(makeConcept('qa1', { idealAnswer: 'Crisostomo Ibarra' })),
    ).toBe(false)
  })

  it('never leaks True or False into non-boolean MCQ distractors', () => {
    const target = makeConcept('qa_target', {
      questionPrompt: 'Who wrote Noli Me Tangere?',
      idealAnswer: 'Jose Rizal',
      plausibleDistractors: ['True', 'False'],
    })
    const deckConcepts: Concept[] = [
      target,
      makeConcept('tf_a', {
        cardFormat: 'true_false',
        questionPrompt: 'Rizal was born in Calamba.',
        idealAnswer: 'True',
        isTrueAnswer: true,
      }),
      makeConcept('tf_b', {
        cardFormat: 'true_false',
        questionPrompt: 'Rizal was born in Cebu.',
        idealAnswer: 'False',
        isTrueAnswer: false,
      }),
      makeConcept('qa_b', {
        idealAnswer: 'Marcelo del Pilar',
      }),
    ]

    const choices = buildMcqChoices(target, deckConcepts, 'seed_iso')
    expect(choices).toHaveLength(4)
    expect(choices.some((c) => c.isCorrect && c.text === 'Jose Rizal')).toBe(
      true,
    )
    for (const choice of choices) {
      expect(isBooleanAnswerText(choice.text)).toBe(false)
    }
  })

  it('builds native True/False challenges with proposedAnswer: null and swaps non-boolean answers for Q&A cards', () => {
    const nativeTf = makeConcept('tf_native', {
      cardFormat: 'true_false',
      questionPrompt: 'OSPF uses Dijkstra SPF algorithm.',
      idealAnswer: 'True',
      isTrueAnswer: true,
    })
    const nativeChallenge = buildTrueFalseChallenge(
      nativeTf,
      [nativeTf],
      'seed_tf',
    )
    expect(nativeChallenge.isNativeStatement).toBe(true)
    expect(nativeChallenge.proposedAnswer).toBeNull()
    expect(nativeChallenge.expectedIsTrue).toBe(true)

    const qaCard = makeConcept('qa_ospf', {
      questionPrompt: 'Which routing protocol uses link-state advertisements?',
      idealAnswer: 'OSPF',
    })
    const mixedDeck: Concept[] = [
      qaCard,
      nativeTf,
      makeConcept('tf_false', {
        cardFormat: 'true_false',
        idealAnswer: 'False',
        isTrueAnswer: false,
      }),
      makeConcept('qa_bgp', {
        questionPrompt: 'Which protocol routes between autonomous systems?',
        idealAnswer: 'BGP',
      }),
    ]

    // Find a deterministic seed where buildTrueFalseChallenge picks a swapped (false) answer
    let foundSwapped = false
    for (let i = 0; i < 20; i++) {
      const challenge = buildTrueFalseChallenge(
        qaCard,
        mixedDeck,
        `seed_swap_${i}`,
      )
      expect(challenge.isNativeStatement).toBe(false)
      expect(challenge.proposedAnswer).not.toBeNull()
      if (!challenge.expectedIsTrue) {
        foundSwapped = true
        expect(isBooleanAnswerText(challenge.proposedAnswer!)).toBe(false)
        expect(challenge.proposedAnswer).toBe('BGP')
        break
      }
    }
    expect(foundSwapped).toBe(true)
  })

  it('excludes boolean cards from mixed decks in filterMatchPairsEligibleConcepts', () => {
    const mixed: Concept[] = [
      makeConcept('qa1', { idealAnswer: 'Mitosis' }),
      makeConcept('tf1', { cardFormat: 'true_false', idealAnswer: 'True' }),
      makeConcept('qa2', { idealAnswer: 'Meiosis' }),
      makeConcept('tf2', { idealAnswer: 'False' }),
    ]

    const eligible = filterMatchPairsEligibleConcepts(mixed)
    expect(eligible.map((c) => c.id)).toEqual(['qa1', 'qa2'])
  })
})

describe('testModes — entity-aware MCQ distractors', () => {
  it('classifies answers into distinct structural buckets', () => {
    expect(classifyAnswerBucket('Jose Protacio Rizal')).toBe('person_name')
    expect(classifyAnswerBucket('Doña Teodora Alonso')).toBe('person_name')
    expect(classifyAnswerBucket('Mi Ultimo Adios (My Last Farewell)')).toBe(
      'titled_work',
    )
    expect(classifyAnswerBucket('December 30, 1896')).toBe('numeric_date')
    expect(classifyAnswerBucket('1887')).toBe('numeric_date')
    expect(classifyAnswerBucket('OSPF')).toBe('acronym_code')
    expect(classifyAnswerBucket('IEEE 802.1Q')).toBe('acronym_code')
    expect(classifyAnswerBucket('Link-state routing protocol')).toBe(
      'general_term',
    )
  })

  it('synthesizes look-alike person names when sibling person count < 3', () => {
    const target = makeConcept('p1', {
      questionPrompt: 'Who was the main protagonist of Noli Me Tangere?',
      idealAnswer: 'Crisostomo Ibarra',
    })
    const deckConcepts: Concept[] = [
      target,
      makeConcept('p2', { idealAnswer: 'Maria Clara' }),
      makeConcept('g1', { idealAnswer: 'The Spanish colonial administration' }),
      makeConcept('n1', { idealAnswer: '1887' }),
    ]

    const choices = buildMcqChoices(target, deckConcepts, 'seed_person')
    expect(choices).toHaveLength(4)
    const distractorTexts = choices
      .filter((c) => !c.isCorrect)
      .map((c) => c.text)

    // None of the distractors should fall back to unrelated general terms or dates
    expect(distractorTexts).not.toContain('1887')
    expect(distractorTexts).not.toContain(
      'The Spanish colonial administration',
    )
    expect(distractorTexts).toContain('Maria Clara')
    for (const text of distractorTexts) {
      expect(classifyAnswerBucket(text)).toBe('person_name')
    }
  })
})

describe('testModes — progressive word-slot recall', () => {
  it('supports diacritic-insensitive matching and fuzzy typo tolerance', () => {
    const concept = makeConcept('prog_1', {
      idealAnswer: 'José Protacio Rizal',
    })
    const plan = buildProgressiveAnswerPlan(concept)
    expect(plan.enabled).toBe(true)

    const solved = new Set<string>()
    const diacriticHit = matchProgressiveInput('Jose', plan, solved)
    expect(diacriticHit.matchedIds).toHaveLength(1)
    diacriticHit.matchedIds.forEach((id) => solved.add(id))

    // 1-char typo on 8-char word ("Protasio" -> "Protacio")
    const fuzzyHit = matchProgressiveInput('Protasio', plan, solved)
    expect(fuzzyHit.matchedIds).toHaveLength(1)
    fuzzyHit.matchedIds.forEach((id) => solved.add(id))

    const finalHit = matchProgressiveInput('Rizal', plan, solved)
    expect(finalHit.matchedIds).toHaveLength(1)
    expect(finalHit.remainingBlankCount).toBe(0)
  })

  it('auto-blanks content words on 7+ word cards when forceFillBlanks is true', () => {
    const longCard = makeConcept('long_1', {
      idealAnswer:
        'Open Shortest Path First calculates optimal routes using Dijkstra algorithm across networks',
    })

    const defaultPlan = buildProgressiveAnswerPlan(longCard)
    expect(defaultPlan.enabled).toBe(false)

    const forcedPlan = buildProgressiveAnswerPlan(longCard, {
      forceFillBlanks: true,
    })
    expect(forcedPlan.enabled).toBe(true)
    const blankable = forcedPlan.tokens.filter((t) => t.isBlankable)
    const context = forcedPlan.tokens.filter((t) => !t.isBlankable)
    expect(blankable.length).toBeGreaterThanOrEqual(2)
    expect(context.length).toBeGreaterThan(0)
  })

  it('advances getActiveProgressiveSlotIndex across multi-cluster cloze blanks and returns null when solved', () => {
    const concept = makeConcept('cloze_multi', {
      cardFormat: 'cloze',
      clozeSentence: 'Define {{c1::Primary Keys}} and {{c1::weak entities}}',
      idealAnswer: 'Define Primary Keys and weak entities',
    })
    const plan = buildProgressiveAnswerPlan(concept)
    expect(plan.enabled).toBe(true)

    const blankIndices = plan.tokens
      .filter((t) => t.isBlankable)
      .map((t) => t.index)
    expect(blankIndices).toEqual([1, 2, 4, 5])

    const solved = new Set<number>()
    expect(getActiveProgressiveSlotIndex(plan, solved)).toBe(1)

    solved.add(1)
    expect(getActiveProgressiveSlotIndex(plan, solved)).toBe(2)

    solved.add(2)
    expect(getActiveProgressiveSlotIndex(plan, solved)).toBe(4)

    solved.add(4)
    expect(getActiveProgressiveSlotIndex(plan, solved)).toBe(5)

    solved.add(5)
    expect(getActiveProgressiveSlotIndex(plan, solved)).toBeNull()
  })

  it('matches strict Spacebar commits (active-first, diacritics, duplicates, multi-word) and rejects near-miss typos', () => {
    const clozeConcept = makeConcept('space_cloze', {
      cardFormat: 'cloze',
      clozeSentence: 'Define {{c1::Primary Keys}} and {{c1::weak entities}}',
      idealAnswer: 'Define Primary Keys and weak entities',
    })
    const clozePlan = buildProgressiveAnswerPlan(clozeConcept)
    const solved = new Set<number>()

    // Matches "Primary " against active slot first
    const active0 = getActiveProgressiveSlotIndex(clozePlan, solved)
    expect(active0).toBe(1)
    expect(
      matchProgressiveSpaceCommit('Primary ', clozePlan, solved, active0),
    ).toEqual([1])
    solved.add(1)

    // Rejects near-miss singular stem "key " against "Keys" (no fuzzy leniency on Spacebar)
    const active1 = getActiveProgressiveSlotIndex(clozePlan, solved)
    expect(active1).toBe(2)
    expect(
      matchProgressiveSpaceCommit('key ', clozePlan, solved, active1),
    ).toEqual([])

    // While matchProgressiveInput() on Enter still accepts fuzzy typos on >=4-char words
    const enterFuzzy = matchProgressiveInput(
      'entites',
      clozePlan,
      new Set(['slot_1']),
    )
    expect(enterFuzzy.matchedIds).toEqual(['slot_5'])

    // Multi-word paste / QuickType + trailing space matches all tokens cleanly or returns []
    expect(
      matchProgressiveSpaceCommit('Keys weak ', clozePlan, solved, active1),
    ).toEqual([2, 4])
    expect(
      matchProgressiveSpaceCommit('Keys wrongword ', clozePlan, solved, active1),
    ).toEqual([])

    // Diacritic-insensitive exact match ("Jose " <-> "José")
    const diacriticConcept = makeConcept('space_diacritic', {
      idealAnswer: 'José Rizal',
    })
    const diacriticPlan = buildProgressiveAnswerPlan(diacriticConcept)
    expect(
      matchProgressiveSpaceCommit('Jose ', diacriticPlan, new Set(), 0),
    ).toEqual([0])

    // Duplicate words fill strictly left-to-right
    const dupConcept = makeConcept('space_dup', {
      cardFormat: 'cloze',
      clozeSentence: '{{c1::data}} over {{c1::data}}',
      idealAnswer: 'data over data',
    })
    const dupPlan = buildProgressiveAnswerPlan(dupConcept)
    const dupSolved = new Set<number>()
    const firstDup = matchProgressiveSpaceCommit(
      'DATA ',
      dupPlan,
      dupSolved,
      getActiveProgressiveSlotIndex(dupPlan, dupSolved),
    )
    expect(firstDup).toEqual([0])
    dupSolved.add(0)

    const secondDup = matchProgressiveSpaceCommit(
      'data ',
      dupPlan,
      dupSolved,
      getActiveProgressiveSlotIndex(dupPlan, dupSolved),
    )
    expect(secondDup).toEqual([2])
  })
})

describe('testModes — single-card guard & deck mastery stats', () => {
  it('falls back from match_pairs and order_items to smart_mix when totalConceptCount < 2', () => {
    const qaCard = makeConcept('single_qa', {
      cardFormat: 'qa',
      idealAnswer: 'Area 0',
    })
    const tfCard = makeConcept('single_tf', {
      cardFormat: 'true_false',
      idealAnswer: 'True',
      isTrueAnswer: true,
    })

    expect(resolveEffectiveTestMode(qaCard, 'match_pairs', 1)).toBe('qa')
    expect(resolveEffectiveTestMode(qaCard, 'order_items', 1)).toBe('qa')
    expect(resolveEffectiveTestMode(tfCard, 'match_pairs', 1)).toBe(
      'true_false',
    )

    // With >= 2 cards, explicit modes are respected
    expect(resolveEffectiveTestMode(qaCard, 'match_pairs', 2)).toBe(
      'match_pairs',
    )
    expect(resolveEffectiveTestMode(qaCard, 'order_items', 2)).toBe(
      'order_items',
    )
  })

  it('computes New, Learning, Mastered, masteryPct, and isDeckMastered at 100%', () => {
    const mixed: Concept[] = [
      makeConcept('c1', { masteryStatus: 'new' }),
      makeConcept('c2', { masteryStatus: 'learning' }),
      makeConcept('c3', { masteryStatus: 'mastered' }),
      makeConcept('c4', { masteryStatus: 'mastered' }),
    ]

    const stats = computeDeckMasteryStats(mixed)
    expect(stats).toEqual({
      total: 4,
      newCount: 1,
      learningCount: 1,
      masteredCount: 2,
      masteryPct: 50,
      isDeckMastered: false,
    })

    const allMastered = computeDeckMasteryStats([
      makeConcept('m1', { masteryStatus: 'mastered' }),
      makeConcept('m2', { masteryStatus: 'mastered' }),
    ])
    expect(allMastered.masteryPct).toBe(100)
    expect(allMastered.isDeckMastered).toBe(true)

    const empty = computeDeckMasteryStats([])
    expect(empty.isDeckMastered).toBe(false)
    expect(empty.masteryPct).toBe(0)
  })
})
