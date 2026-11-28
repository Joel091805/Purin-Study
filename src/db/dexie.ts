import Dexie, { type EntityTable } from 'dexie'
import { State } from 'ts-fsrs'
import { z } from 'zod'
import type {
  CachedDocument,
  CardFormat,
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
  imageDataUrl?: string
  cardFormat?: CardFormat
  orderedItems?: string[]
  matchPairs?: Array<{ left: string; right: string }>
  isTrueAnswer?: boolean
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
  const cleanedOrderedItems = draft.orderedItems
    ?.map((item) => item.trim())
    .filter(Boolean)
  const cleanedMatchPairs = draft.matchPairs
    ?.map((pair) => ({
      left: pair.left.trim(),
      right: pair.right.trim(),
    }))
    .filter((pair) => pair.left.length > 0 && pair.right.length > 0)

  return {
    id: createId('con'),
    deckId: draft.deckId,
    sourceDocHash: draft.sourceDocHash,
    coreTerm: draft.coreTerm.trim(),
    questionPrompt: draft.questionPrompt.trim(),
    idealAnswer: draft.idealAnswer.trim(),
    imageDataUrl: draft.imageDataUrl,
    cardFormat: draft.cardFormat,
    orderedItems:
      cleanedOrderedItems && cleanedOrderedItems.length > 0
        ? cleanedOrderedItems
        : undefined,
    matchPairs:
      cleanedMatchPairs && cleanedMatchPairs.length > 0
        ? cleanedMatchPairs
        : undefined,
    isTrueAnswer: draft.isTrueAnswer,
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
      | 'imageDataUrl'
      | 'cardFormat'
      | 'orderedItems'
      | 'matchPairs'
      | 'isTrueAnswer'
      | 'clozeSentence'
      | 'remediationNote'
      | 'sourceDocHash'
      | 'plausibleDistractors'
      | 'cognitiveLevel'
      | 'tags'
    >
  >,
): Promise<void> {
  const sanitizedPatch: Partial<Concept> = { ...patch }
  // Preserve existing remediationNote and sourceDocHash unless explicitly overwritten
  if (sanitizedPatch.remediationNote === undefined) {
    delete sanitizedPatch.remediationNote
  }
  if (sanitizedPatch.sourceDocHash === undefined) {
    delete sanitizedPatch.sourceDocHash
  }

  await db.concepts.update(conceptId, {
    ...sanitizedPatch,
    updatedAt: Date.now(),
  })
}

export async function deleteConcept(conceptId: string): Promise<void> {
  await db.concepts.delete(conceptId)
}

export async function renameDeck(deckId: string, title: string): Promise<void> {
  const trimmed = title.trim()
  if (!trimmed) return
  await db.decks.update(deckId, {
    title: trimmed,
    updatedAt: Date.now(),
  })
}

export async function deleteAllConceptsInDeck(deckId: string): Promise<void> {
  const now = Date.now()
  await db.transaction('rw', db.concepts, db.reviewLogs, db.decks, async () => {
    await db.concepts.where('deckId').equals(deckId).delete()
    await db.reviewLogs.where('deckId').equals(deckId).delete()
    await db.decks.update(deckId, { updatedAt: now })
  })
}

export async function resetDeckProgress(deckId: string): Promise<void> {
  const now = Date.now()
  await db.transaction('rw', db.concepts, db.decks, async () => {
    await db.concepts
      .where('deckId')
      .equals(deckId)
      .modify({
        due: now,
        stability: 0,
        difficulty: 0,
        elapsed_days: 0,
        scheduled_days: 0,
        learning_steps: 0,
        reps: 0,
        lapses: 0,
        state: State.New,
        last_review: undefined,
        updatedAt: now,
      })
    await db.decks.update(deckId, { updatedAt: now })
  })
}

export async function deleteDeckCascade(deckId: string): Promise<void> {
  await db.transaction('rw', db.decks, db.concepts, db.reviewLogs, async () => {
    await db.concepts.where('deckId').equals(deckId).delete()
    await db.reviewLogs.where('deckId').equals(deckId).delete()
    await db.decks.delete(deckId)
  })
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
const SAMPLE_DECK_TITLE = 'Networking 2 — OSPF & VLANs'

/**
 * Seeds "Networking 2 — OSPF & VLANs" on first run if IndexedDB has no decks yet,
 * and repairs the sample deck if it already exists with 0 concepts.
 * Safe to call repeatedly (idempotent once cards exist).
 */
export async function seedSampleDeckIfEmpty(): Promise<string> {
  const existingDecks = await db.decks.toArray()
  let targetDeckId: string | null = null
  let needsSeedDeck = false
  let needsSeedConcepts = false

  if (existingDecks.length === 0) {
    needsSeedDeck = true
    needsSeedConcepts = true
    targetDeckId = SAMPLE_DECK_ID
  } else {
    const sampleDeck =
      existingDecks.find((d) => d.id === SAMPLE_DECK_ID) ??
      existingDecks.find((d) => d.title === SAMPLE_DECK_TITLE)

    if (sampleDeck) {
      const sampleConceptCount = await db.concepts
        .where('deckId')
        .equals(sampleDeck.id)
        .count()
      if (sampleConceptCount === 0) {
        needsSeedConcepts = true
        targetDeckId = sampleDeck.id
      }
    }
  }

  if (!needsSeedDeck && !needsSeedConcepts) {
    const firstDeck = await db.decks.orderBy('updatedAt').reverse().first()
    return firstDeck?.id ?? SAMPLE_DECK_ID
  }

  const now = Date.now()
  const resolvedTargetId = targetDeckId ?? SAMPLE_DECK_ID
  const sampleDeck: Deck = {
    id: SAMPLE_DECK_ID,
    title: SAMPLE_DECK_TITLE,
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
    const txDecks = await db.decks.toArray()
    let deckIdForConcepts = SAMPLE_DECK_ID

    if (txDecks.length === 0) {
      await db.decks.add(sampleDeck)
    } else {
      const existingSample =
        txDecks.find((d) => d.id === SAMPLE_DECK_ID) ??
        txDecks.find((d) => d.title === SAMPLE_DECK_TITLE)
      if (!existingSample) return
      deckIdForConcepts = existingSample.id
    }

    const conceptCount = await db.concepts
      .where('deckId')
      .equals(deckIdForConcepts)
      .count()
    if (conceptCount > 0) return

    const concepts = sampleDrafts.map((draft, idx) =>
      buildNewConcept(
        { ...draft, deckId: deckIdForConcepts },
        now - (sampleDrafts.length - idx) * 1000,
      ),
    )
    await db.concepts.bulkAdd(concepts)
    await db.decks.update(deckIdForConcepts, { updatedAt: now })
  })

  return resolvedTargetId
}

/* ==========================================================================
   Phase 4 — JSON Deck & Library Export / Import (Zod-Validated + Safe ID Remap)
   ========================================================================== */

export const PURIN_BACKUP_VERSION = 1 as const

export interface PurinBackupPayload {
  version: typeof PURIN_BACKUP_VERSION
  app: 'Purin Study'
  exportedAt: number
  decks: Deck[]
  concepts: Concept[]
}

export interface ExportJsonResult {
  json: string
  filename: string
  deckCount: number
  conceptCount: number
}

export interface ImportLibraryResult {
  importedDecks: number
  importedConcepts: number
  deckTitles: string[]
}

const backupDeckSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  subjectTag: z.string().trim().max(80).default('General'),
  colorAccent: z.string().trim().max(40).default('#F6C445'),
  createdAt: z.number().finite().default(() => Date.now()),
  updatedAt: z.number().finite().default(() => Date.now()),
})

const backupConceptSchema = z.object({
  id: z.string().min(1),
  deckId: z.string().min(1),
  sourceDocHash: z.string().optional(),
  coreTerm: z.string().default(''),
  questionPrompt: z.string().min(1),
  idealAnswer: z.string().min(1),
  imageDataUrl: z.string().optional(),
  cardFormat: z
    .enum(['qa', 'mcq', 'cloze', 'order', 'match', 'true_false', 'image'])
    .optional(),
  orderedItems: z.array(z.string()).optional(),
  matchPairs: z
    .array(z.object({ left: z.string(), right: z.string() }))
    .optional(),
  isTrueAnswer: z.boolean().optional(),
  clozeSentence: z.string().default(''),
  plausibleDistractors: z.array(z.string()).default([]),
  remediationNote: z.string().default(''),
  cognitiveLevel: z
    .enum(['recall', 'application', 'comparison'])
    .default('recall'),
  tags: z.array(z.string()).default([]),
  due: z.number().finite().default(() => Date.now()),
  stability: z.number().finite().min(0).default(0),
  difficulty: z.number().finite().min(0).default(0),
  elapsed_days: z.number().finite().min(0).default(0),
  scheduled_days: z.number().finite().min(0).default(0),
  learning_steps: z.number().finite().min(0).optional(),
  reps: z.number().int().min(0).default(0),
  lapses: z.number().int().min(0).default(0),
  state: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).default(0),
  last_review: z.number().finite().optional(),
  createdAt: z.number().finite().default(() => Date.now()),
  updatedAt: z.number().finite().default(() => Date.now()),
})

const purinBackupSchema = z.object({
  version: z.literal(PURIN_BACKUP_VERSION).optional().default(PURIN_BACKUP_VERSION),
  app: z.string().optional(),
  exportedAt: z.number().finite().optional(),
  decks: z.array(backupDeckSchema).min(1, 'Backup file must contain at least one deck.'),
  concepts: z.array(backupConceptSchema).default([]),
})

export function slugifyForFilename(raw: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return cleaned || 'deck'
}

export function formatBackupDateStamp(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function buildBackupFilename(slug: string, date = new Date()): string {
  return `purin-study-${slugifyForFilename(slug)}-${formatBackupDateStamp(date)}.json`
}

/**
 * Exports a single deck and all of its concepts (including card formats,
 * images, distractors, remediation notes, and full FSRS scheduling state)
 * as formatted JSON.
 */
export async function exportDeckToJson(deckId: string): Promise<ExportJsonResult> {
  const deck = await db.decks.get(deckId)
  if (!deck) {
    throw new Error('Could not find that deck to export.')
  }
  const concepts = await db.concepts.where('deckId').equals(deckId).toArray()
  const payload: PurinBackupPayload = {
    version: PURIN_BACKUP_VERSION,
    app: 'Purin Study',
    exportedAt: Date.now(),
    decks: [deck],
    concepts,
  }
  return {
    json: JSON.stringify(payload, null, 2),
    filename: buildBackupFilename(deck.title),
    deckCount: 1,
    conceptCount: concepts.length,
  }
}

/**
 * Exports the entire local library (all decks and all concepts with full FSRS
 * state and card metadata) as formatted JSON.
 */
export async function exportFullLibraryToJson(): Promise<ExportJsonResult> {
  const [decks, concepts] = await Promise.all([
    db.decks.orderBy('updatedAt').reverse().toArray(),
    db.concepts.toArray(),
  ])
  const payload: PurinBackupPayload = {
    version: PURIN_BACKUP_VERSION,
    app: 'Purin Study',
    exportedAt: Date.now(),
    decks,
    concepts,
  }
  return {
    json: JSON.stringify(payload, null, 2),
    filename: buildBackupFilename('full-library'),
    deckCount: decks.length,
    conceptCount: concepts.length,
  }
}

/**
 * Imports a Purin Study `.json` deck or full-library backup using strict Zod
 * validation and safe ID remapping so imported decks never overwrite unrelated
 * existing decks in IndexedDB.
 */
export async function importLibraryFromJson(
  jsonText: string,
): Promise<ImportLibraryResult> {
  let rawJson: unknown
  try {
    rawJson = JSON.parse(jsonText)
  } catch (err) {
    throw new Error(
      `That file is not valid JSON: ${err instanceof Error ? err.message : 'parse failed'}`,
      { cause: err },
    )
  }

  const parsed = purinBackupSchema.safeParse(rawJson)
  if (!parsed.success) {
    const summary = parsed.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
      .join('; ')
    throw new Error(`Invalid Purin Study backup file (${summary}).`)
  }

  const now = Date.now()
  const existingTitles = new Set(
    (await db.decks.toArray()).map((d) => d.title.trim().toLowerCase()),
  )

  const deckIdMap = new Map<string, string>()
  const remappedDecks: Deck[] = parsed.data.decks.map((deck, idx) => {
    const newId = createId('deck')
    deckIdMap.set(deck.id, newId)
    let title = deck.title.trim()
    if (existingTitles.has(title.toLowerCase())) {
      title = `${title} (Imported)`
    }
    existingTitles.add(title.toLowerCase())
    return {
      id: newId,
      title,
      subjectTag: deck.subjectTag.trim() || 'General',
      colorAccent: deck.colorAccent.trim() || '#F6C445',
      createdAt: deck.createdAt || now + idx,
      updatedAt: now + idx,
    }
  })

  const fallbackDeckId = remappedDecks[0]?.id
  const remappedConcepts: Concept[] = []
  for (const concept of parsed.data.concepts) {
    const targetDeckId = deckIdMap.get(concept.deckId) ?? fallbackDeckId
    if (!targetDeckId) continue
    remappedConcepts.push({
      id: createId('con'),
      deckId: targetDeckId,
      sourceDocHash: concept.sourceDocHash,
      coreTerm: concept.coreTerm.trim(),
      questionPrompt: concept.questionPrompt.trim(),
      idealAnswer: concept.idealAnswer.trim(),
      imageDataUrl: concept.imageDataUrl,
      cardFormat: concept.cardFormat,
      orderedItems: concept.orderedItems,
      matchPairs: concept.matchPairs,
      isTrueAnswer: concept.isTrueAnswer,
      clozeSentence: concept.clozeSentence,
      plausibleDistractors: concept.plausibleDistractors,
      remediationNote: concept.remediationNote,
      cognitiveLevel: concept.cognitiveLevel,
      tags: concept.tags,
      due: concept.due,
      stability: concept.stability,
      difficulty: concept.difficulty,
      elapsed_days: concept.elapsed_days,
      scheduled_days: concept.scheduled_days,
      learning_steps: concept.learning_steps ?? 0,
      reps: concept.reps,
      lapses: concept.lapses,
      state: concept.state,
      last_review: concept.last_review,
      createdAt: concept.createdAt,
      updatedAt: now,
    })
  }

  await db.transaction('rw', db.decks, db.concepts, async () => {
    await db.decks.bulkAdd(remappedDecks)
    if (remappedConcepts.length > 0) {
      await db.concepts.bulkAdd(remappedConcepts)
    }
  })

  return {
    importedDecks: remappedDecks.length,
    importedConcepts: remappedConcepts.length,
    deckTitles: remappedDecks.map((d) => d.title),
  }
}

/* ==========================================================================
   Phase 4.5 — Clone Shared Deck Snapshot with Fresh IDs & Reset FSRS State
   ========================================================================== */

export type SharedDeckConceptInput = Omit<NewConceptDraft, 'deckId' | 'sourceDocHash'>

export interface SharedDeckCloneInput {
  title: string
  subjectTag: string
  colorAccent?: string
  concepts: SharedDeckConceptInput[]
}

export interface CloneSharedDeckResult {
  deck: Deck
  importedConcepts: number
}

/**
 * Clones a shared deck snapshot into local Dexie with brand-new IDs and
 * freshly reset FSRS scheduling (`State.New`, `reps: 0`, `lapses: 0`).
 */
export async function cloneSharedDeckToDexie(
  input: SharedDeckCloneInput,
): Promise<CloneSharedDeckResult> {
  const now = Date.now()
  const existingTitles = new Set(
    (await db.decks.toArray()).map((d) => d.title.trim().toLowerCase()),
  )

  let title = input.title.trim() || 'Shared Deck'
  if (existingTitles.has(title.toLowerCase())) {
    title = `${title} (Shared)`
  }

  const newDeck: Deck = {
    id: createId('deck'),
    title,
    subjectTag: input.subjectTag.trim() || 'General',
    colorAccent: input.colorAccent?.trim() || '#F6C445',
    createdAt: now,
    updatedAt: now,
  }

  const freshConcepts: Concept[] = input.concepts
    .filter(
      (c) => c.questionPrompt.trim().length > 0 && c.idealAnswer.trim().length > 0,
    )
    .map((c, idx) =>
      buildNewConcept(
        {
          deckId: newDeck.id,
          coreTerm: c.coreTerm,
          questionPrompt: c.questionPrompt,
          idealAnswer: c.idealAnswer,
          imageDataUrl: c.imageDataUrl,
          cardFormat: c.cardFormat,
          orderedItems: c.orderedItems,
          matchPairs: c.matchPairs,
          isTrueAnswer: c.isTrueAnswer,
          clozeSentence: c.clozeSentence,
          plausibleDistractors: c.plausibleDistractors,
          remediationNote: c.remediationNote,
          cognitiveLevel: c.cognitiveLevel,
          tags: c.tags,
        },
        now + idx,
      ),
    )

  await db.transaction('rw', db.decks, db.concepts, async () => {
    await db.decks.add(newDeck)
    if (freshConcepts.length > 0) {
      await db.concepts.bulkAdd(freshConcepts)
    }
  })

  return {
    deck: newDeck,
    importedConcepts: freshConcepts.length,
  }
}
