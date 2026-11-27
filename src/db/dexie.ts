import Dexie, { type EntityTable } from 'dexie'
import { State } from 'ts-fsrs'
import type {
  CachedDocument,
  CognitiveLevel,
  Concept,
  Deck,
  RenderMode,
  ReviewLog,
  ReviewRating,
} from './schema'

class PurinStudyDB extends Dexie {
  decks!: EntityTable<Deck, 'id'>
  concepts!: EntityTable<Concept, 'id'>
  reviewLogs!: EntityTable<ReviewLog, 'id'>
  cachedDocuments!: EntityTable<CachedDocument, 'sha256'>

  constructor() {
    super('PurinStudyDB')
    this.version(1).stores({
      decks: 'id, subjectTag, updatedAt',
      concepts: 'id, deckId, due, state, lapses, updatedAt',
      reviewLogs: 'id, conceptId, deckId, reviewedAt',
      cachedDocuments: 'sha256, fileName, cachedAt',
    })
  }
}

export const db = new PurinStudyDB()

export interface NewConceptDraft {
  deckId: string
  coreTerm: string
  questionPrompt: string
  idealAnswer: string
  clozeSentence?: string
  plausibleDistractors?: string[]
  remediationNote?: string
  cognitiveLevel?: CognitiveLevel
  tags?: string[]
  sourceDocHash?: string
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`
}

export function buildNewConcept(draft: NewConceptDraft, now = Date.now()): Concept {
  return {
    id: createId('con'),
    deckId: draft.deckId,
    sourceDocHash: draft.sourceDocHash,
    coreTerm: draft.coreTerm.trim(),
    questionPrompt: draft.questionPrompt.trim(),
    idealAnswer: draft.idealAnswer.trim(),
    clozeSentence: draft.clozeSentence?.trim() ?? '',
    plausibleDistractors: draft.plausibleDistractors ?? [],
    remediationNote: draft.remediationNote?.trim() ?? '',
    cognitiveLevel: draft.cognitiveLevel ?? 'recall',
    tags: draft.tags ?? [],
    due: now,
    stability: 0,
    difficulty: 0,
    elapsed_days: 0,
    scheduled_days: 0,
    learning_steps: 0,
    reps: 0,
    lapses: 0,
    state: State.New,
    createdAt: now,
    updatedAt: now,
  }
}

export async function createDeck(input: {
  title: string
  subjectTag: string
  colorAccent?: string
}): Promise<Deck> {
  const now = Date.now()
  const deck: Deck = {
    id: createId('deck'),
    title: input.title.trim(),
    subjectTag: input.subjectTag.trim() || 'General',
    colorAccent: input.colorAccent ?? '#F6C445',
    createdAt: now,
    updatedAt: now,
  }
  await db.decks.add(deck)
  return deck
}

export async function addConcept(draft: NewConceptDraft): Promise<Concept> {
  const concept = buildNewConcept(draft)
  await db.transaction('rw', db.concepts, db.decks, async () => {
    await db.concepts.add(concept)
    await db.decks.update(draft.deckId, { updatedAt: concept.updatedAt })
  })
  return concept
}

export async function addConceptsBulk(drafts: NewConceptDraft[]): Promise<Concept[]> {
  if (drafts.length === 0) return []
  const now = Date.now()
  const concepts = drafts.map((draft, index) => buildNewConcept(draft, now + index))
  const deckIds = Array.from(new Set(drafts.map((d) => d.deckId)))

  await db.transaction('rw', db.concepts, db.decks, async () => {
    await db.concepts.bulkAdd(concepts)
    for (const deckId of deckIds) {
      await db.decks.update(deckId, { updatedAt: now })
    }
  })

  return concepts
}

export async function updateConceptContent(
  conceptId: string,
  patch: Partial<
    Pick<
      Concept,
      | 'coreTerm'
      | 'questionPrompt'
      | 'idealAnswer'
      | 'clozeSentence'
      | 'remediationNote'
      | 'plausibleDistractors'
      | 'cognitiveLevel'
      | 'tags'
    >
  >,
): Promise<void> {
  await db.concepts.update(conceptId, {
    ...patch,
    updatedAt: Date.now(),
  })
}

export async function deleteConcept(conceptId: string): Promise<void> {
  await db.concepts.delete(conceptId)
}

export async function persistReviewOutcome(params: {
  conceptId: string
  deckId: string
  rating: ReviewRating
  renderMode: RenderMode
  responseTimeMs: number
  schedulingPatch: Partial<Concept>
}): Promise<ReviewLog> {
  const now = Date.now()
  const log: ReviewLog = {
    id: createId('rev'),
    conceptId: params.conceptId,
    deckId: params.deckId,
    rating: params.rating,
    renderMode: params.renderMode,
    responseTimeMs: Math.max(0, Math.round(params.responseTimeMs)),
    reviewedAt: now,
  }

  await db.transaction('rw', db.concepts, db.reviewLogs, db.decks, async () => {
    await db.concepts.update(params.conceptId, params.schedulingPatch)
    await db.reviewLogs.add(log)
    await db.decks.update(params.deckId, { updatedAt: now })
  })

  return log
}

const SAMPLE_DECK_ID = 'deck_seed_networking2_ospf_vlans'

/**
 * Seeds "Networking 2 — OSPF & VLANs" on first run if IndexedDB has no decks yet.
 * Safe to call repeatedly (idempotent).
 */
export async function seedSampleDeckIfEmpty(): Promise<string> {
  const existingCount = await db.decks.count()
  if (existingCount > 0) {
    const firstDeck = await db.decks.orderBy('updatedAt').reverse().first()
    return firstDeck?.id ?? SAMPLE_DECK_ID
  }

  const now = Date.now()
  const sampleDeck: Deck = {
    id: SAMPLE_DECK_ID,
    title: 'Networking 2 — OSPF & VLANs',
    subjectTag: 'Networking',
    colorAccent: '#F6C445',
    createdAt: now,
    updatedAt: now,
  }

  const sampleDrafts: NewConceptDraft[] = [
    {
      deckId: SAMPLE_DECK_ID,
      coreTerm: 'OSPF Backbone Area (Area 0)',
      questionPrompt:
        'In multi-area OSPF, why must every non-backbone area connect directly to Area 0?',
      idealAnswer:
        'Area 0 acts as the transit backbone that exchanges inter-area routing summaries between Area Border Routers (ABRs), preventing inter-area routing loops.',
      clozeSentence:
        'In multi-area OSPF, all non-backbone areas must connect to {{c1::Area 0}} so ABRs can exchange summary routes without routing loops.',
      plausibleDistractors: [
        'Area 0 is the only area permitted to run the Dijkstra SPF algorithm.',
        'Non-backbone areas cannot form Hello adjacencies without an Area 0 DR.',
        'Area 0 automatically assigns VLAN IDs across trunk links.',
      ],
      remediationNote:
        'Picture Area 0 as the central hub of a wheel: spokes (other areas) always talk through the hub so routes never loop in circles.',
      cognitiveLevel: 'application',
      tags: ['OSPF', 'Multi-Area'],
    },
    {
      deckId: SAMPLE_DECK_ID,
      coreTerm: 'IEEE 802.1Q Trunk Tagging',
      questionPrompt:
        'How does an IEEE 802.1Q trunk link distinguish frames from different VLANs, and what happens to Native VLAN frames?',
      idealAnswer:
        '802.1Q inserts a 4-byte VLAN tag (including a 12-bit VLAN ID) into the Ethernet header; frames belonging to the Native VLAN are transmitted untagged by default.',
      clozeSentence:
        'IEEE 802.1Q inserts a {{c1::4-byte VLAN tag}} into Ethernet frames, while Native VLAN traffic is sent untagged by default.',
      plausibleDistractors: [
        'It encapsulates the entire Ethernet frame inside a 30-byte ISL wrapper.',
        'It tags Native VLAN frames with VLAN ID 0 and strips all other tags.',
        'It rewrites the destination MAC address with the switchport VLAN number.',
      ],
      remediationNote:
        'Think of 802.1Q as a 4-byte luggage tag clipped onto every Ethernet frame—except the Native VLAN, which travels tag-free.',
      cognitiveLevel: 'recall',
      tags: ['VLAN', '802.1Q'],
    },
    {
      deckId: SAMPLE_DECK_ID,
      coreTerm: 'OSPF Adjacency Requirements',
      questionPrompt:
        'Two OSPF routers on the same broadcast segment are stuck in INIT/DOWN. Which Hello packet parameters must match to form an adjacency?',
      idealAnswer:
        'Area ID, Hello and Dead interval timers, subnet mask, authentication credentials, and stub area flags must match on both routers.',
      clozeSentence:
        'To form an OSPF neighbor adjacency, routers must match Area ID, {{c1::Hello and Dead timers}}, subnet mask, authentication, and stub flags.',
      plausibleDistractors: [
        'Router ID, OSPF process ID, and interface bandwidth must be identical.',
        'Both routers must share the same loopback IP and identical priority.',
        'Only the OSPF process ID and hostname need to match.',
      ],
      remediationNote:
        'Remember: Process ID is locally significant and Router ID must be unique—the handshake checks Area, Timers, Mask, Auth, and Stub flag.',
      cognitiveLevel: 'application',
      tags: ['OSPF', 'Troubleshooting'],
    },
    {
      deckId: SAMPLE_DECK_ID,
      coreTerm: 'OSPF Cost Formula',
      questionPrompt:
        'What is the default OSPF interface cost formula, and why can GigabitEthernet and 10GigabitEthernet end up with the same default cost?',
      idealAnswer:
        'Cost = Reference Bandwidth / Interface Bandwidth. With the legacy 100 Mbps reference bandwidth, any link >= 100 Mbps rounds down to a minimum cost of 1 unless auto-cost reference-bandwidth is raised.',
      clozeSentence:
        'OSPF calculates interface cost as {{c1::Reference Bandwidth / Interface Bandwidth}}, defaulting to 100 Mbps reference unless tuned.',
      plausibleDistractors: [
        'Cost = Hop Count × 10, so Gigabit and 10G links both count as 1 hop.',
        'Cost = Interface Delay + MTU, which is fixed at 1500 bytes on Ethernet.',
        'Cost = Interface Bandwidth / Reference Bandwidth, capping at 65535.',
      ],
      remediationNote:
        'Higher bandwidth should mean LOWER cost—so bandwidth is in the denominator. If reference is stuck at 100 Mbps, 1G and 10G both floor to 1.',
      cognitiveLevel: 'comparison',
      tags: ['OSPF', 'Metrics'],
    },
    {
      deckId: SAMPLE_DECK_ID,
      coreTerm: 'Router-on-a-Stick (Inter-VLAN Routing)',
      questionPrompt:
        'How does Router-on-a-Stick route traffic between two different VLANs using a single physical router interface?',
      idealAnswer:
        'The physical router interface connects to a switch trunk port and is divided into logical subinterfaces (e.g., G0/0.10, G0/0.20), each configured with encapsulation dot1Q <vlan-id> and its own default-gateway IP.',
      clozeSentence:
        'Router-on-a-Stick uses logical {{c1::subinterfaces}} with dot1Q encapsulation on one physical trunk link to route between VLANs.',
      plausibleDistractors: [
        'It bridges both VLANs into a single broadcast domain using STP.',
        'It assigns multiple secondary IPs to an access port without trunking.',
        'It relies on OSPF Area 0 to bypass Layer 2 VLAN tags automatically.',
      ],
      remediationNote:
        'One physical cable ("the stick") carries tagged frames from multiple VLANs; each subinterface catches its matching dot1Q tag and routes at Layer 3.',
      cognitiveLevel: 'application',
      tags: ['VLAN', 'Routing'],
    },
    {
      deckId: SAMPLE_DECK_ID,
      coreTerm: 'OSPF DR / BDR Election',
      questionPrompt:
        'On a multi-access Ethernet segment, how do OSPF routers elect the Designated Router (DR), and what happens if a new router with a higher priority joins later?',
      idealAnswer:
        'Routers elect the highest non-zero OSPF interface priority (tie-breaker: highest Router ID). DR election is non-preemptive, so a new router will not take over until the current DR and BDR fail or OSPF resets.',
      clozeSentence:
        'OSPF DR election chooses the highest interface priority (then highest Router ID) and is {{c1::non-preemptive}} once a DR is active.',
      plausibleDistractors: [
        'The lowest MAC address wins and immediately preempts the existing DR.',
        'Priority 0 forces a router to become the permanent DR for the segment.',
        'The router with the lowest OSPF process ID is always elected DR.',
      ],
      remediationNote:
        'Priority 0 means "do not participate." Once a DR is crowned, OSPF keeps stability by refusing to preempt it when a stronger router plugs in.',
      cognitiveLevel: 'comparison',
      tags: ['OSPF', 'DR/BDR'],
    },
  ]

  await db.transaction('rw', db.decks, db.concepts, async () => {
    const countCheck = await db.decks.count()
    if (countCheck > 0) return
    await db.decks.add(sampleDeck)
    const concepts = sampleDrafts.map((draft, idx) =>
      buildNewConcept(draft, now - (sampleDrafts.length - idx) * 1000),
    )
    await db.concepts.bulkAdd(concepts)
  })

  return SAMPLE_DECK_ID
}
