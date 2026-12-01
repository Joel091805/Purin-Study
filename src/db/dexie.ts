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

export const MAX_IMAGE_DATA_URL_LENGTH = 550_000
const SAFE_RASTER_IMAGE_DATA_URL_RE =
  /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/

/**
 * Strict raster-only `imageDataUrl` sanitizer (OWASP A05/A08:2025).
 * Accepts only `image/jpeg`, `image/png`, or `image/webp` base64 data URLs
 * up to 550,000 characters; strips SVG, `javascript:`, `http(s):`, and malformed inputs.
 */
export function sanitizeImageDataUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > MAX_IMAGE_DATA_URL_LENGTH) {
    return undefined
  }
  return SAFE_RASTER_IMAGE_DATA_URL_RE.test(trimmed) ? trimmed : undefined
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
    imageDataUrl: sanitizeImageDataUrl(draft.imageDataUrl),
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
    masteryStatus: 'new',
    lastMissedAt: undefined,
    createdAt: now,
    updatedAt: now,
  }
}

export const DELETED_DECK_TOMBSTONES_KEY = 'purin_deleted_deck_ids_v1'
export const DELETED_CONCEPT_TOMBSTONES_KEY = 'purin_deleted_concept_ids_v1'

function sanitizeTombstoneTimestamp(ts: unknown, fallback: number): number {
  return typeof ts === 'number' && Number.isFinite(ts) && ts > 0 ? ts : fallback
}

function writeTombstoneMap(
  storageKey: string,
  map: Record<string, number>,
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    const cleaned: Record<string, number> = {}
    for (const [id, ts] of Object.entries(map)) {
      const trimmed = id.trim()
      if (trimmed && typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
        cleaned[trimmed] = ts
      }
    }
    window.localStorage.setItem(storageKey, JSON.stringify(cleaned))
  } catch {
    // Ignore storage quota or privacy restrictions
  }
}

function readTombstoneMap(
  storageKey: string,
  migrateLegacyArray: boolean,
): Record<string, number> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return {}
    }
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)

    // Transparently migrate legacy string[] tombstone arrays to Record<string, number>
    if (Array.isArray(parsed)) {
      if (!migrateLegacyArray) return {}
      const migratedAt = Date.now()
      const migrated: Record<string, number> = {}
      for (const entry of parsed) {
        if (typeof entry === 'string' && entry.trim().length > 0) {
          migrated[entry.trim()] = migratedAt
        }
      }
      writeTombstoneMap(storageKey, migrated)
      return migrated
    }

    if (typeof parsed !== 'object' || parsed === null) {
      return {}
    }

    const result: Record<string, number> = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      const trimmed = key.trim()
      if (
        trimmed &&
        typeof value === 'number' &&
        Number.isFinite(value) &&
        value > 0
      ) {
        result[trimmed] = value
      }
    }
    return result
  } catch {
    return {}
  }
}

export function getDeletedDeckTombstoneMap(): Record<string, number> {
  return readTombstoneMap(DELETED_DECK_TOMBSTONES_KEY, true)
}

export function setDeletedDeckTombstoneMap(map: Record<string, number>): void {
  writeTombstoneMap(DELETED_DECK_TOMBSTONES_KEY, map)
}

export function getDeletedDeckTombstones(): Set<string> {
  return new Set(Object.keys(getDeletedDeckTombstoneMap()))
}

export function addDeletedDeckTombstone(
  deckId: string,
  deletedAt = Date.now(),
): void {
  const trimmed = deckId.trim()
  if (!trimmed) return
  const ts = sanitizeTombstoneTimestamp(deletedAt, Date.now())
  const next = getDeletedDeckTombstoneMap()
  next[trimmed] = Math.max(next[trimmed] ?? 0, ts)
  writeTombstoneMap(DELETED_DECK_TOMBSTONES_KEY, next)
}

export function removeDeletedDeckTombstone(deckId: string): void {
  const trimmed = deckId.trim()
  if (!trimmed) return
  const next = getDeletedDeckTombstoneMap()
  if (Object.prototype.hasOwnProperty.call(next, trimmed)) {
    delete next[trimmed]
    writeTombstoneMap(DELETED_DECK_TOMBSTONES_KEY, next)
  }
}

export function getDeletedConceptTombstoneMap(): Record<string, number> {
  return readTombstoneMap(DELETED_CONCEPT_TOMBSTONES_KEY, false)
}

export function setDeletedConceptTombstoneMap(
  map: Record<string, number>,
): void {
  writeTombstoneMap(DELETED_CONCEPT_TOMBSTONES_KEY, map)
}

export function addDeletedConceptTombstone(
  conceptId: string,
  deletedAt = Date.now(),
): void {
  const trimmed = conceptId.trim()
  if (!trimmed) return
  const ts = sanitizeTombstoneTimestamp(deletedAt, Date.now())
  const next = getDeletedConceptTombstoneMap()
  next[trimmed] = Math.max(next[trimmed] ?? 0, ts)
  writeTombstoneMap(DELETED_CONCEPT_TOMBSTONES_KEY, next)
}

export function addDeletedConceptTombstones(
  conceptIds: string[],
  deletedAt = Date.now(),
): void {
  if (conceptIds.length === 0) return
  const ts = sanitizeTombstoneTimestamp(deletedAt, Date.now())
  const next = getDeletedConceptTombstoneMap()
  let changed = false
  for (const conceptId of conceptIds) {
    const trimmed = conceptId.trim()
    if (!trimmed) continue
    next[trimmed] = Math.max(next[trimmed] ?? 0, ts)
    changed = true
  }
  if (changed) {
    writeTombstoneMap(DELETED_CONCEPT_TOMBSTONES_KEY, next)
  }
}

export function removeDeletedConceptTombstone(conceptId: string): void {
  const trimmed = conceptId.trim()
  if (!trimmed) return
  const next = getDeletedConceptTombstoneMap()
  if (Object.prototype.hasOwnProperty.call(next, trimmed)) {
    delete next[trimmed]
    writeTombstoneMap(DELETED_CONCEPT_TOMBSTONES_KEY, next)
  }
}

function removeDeletedConceptTombstones(conceptIds: string[]): string[] {
  if (conceptIds.length === 0) return []
  const next = getDeletedConceptTombstoneMap()
  const cleared: string[] = []
  for (const conceptId of conceptIds) {
    const trimmed = conceptId.trim()
    if (trimmed && Object.prototype.hasOwnProperty.call(next, trimmed)) {
      delete next[trimmed]
      cleared.push(trimmed)
    }
  }
  if (cleared.length > 0) {
    writeTombstoneMap(DELETED_CONCEPT_TOMBSTONES_KEY, next)
  }
  return cleared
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
  removeDeletedDeckTombstone(deck.id)
  await db.decks.add(deck)
  void import('../platform/backupSync')
    .then(({ removeDeckTombstoneFromCloud }) =>
      removeDeckTombstoneFromCloud(deck.id),
    )
    .catch(() => {
      // Offline or signed out
    })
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
  if (Array.isArray(sanitizedPatch.plausibleDistractors)) {
    sanitizedPatch.plausibleDistractors = sanitizedPatch.plausibleDistractors
      .map((d) => d.trim())
      .filter(Boolean)
  }
  if ('imageDataUrl' in sanitizedPatch) {
    sanitizedPatch.imageDataUrl = sanitizeImageDataUrl(
      sanitizedPatch.imageDataUrl,
    )
  }

  await db.concepts.update(conceptId, {
    ...sanitizedPatch,
    updatedAt: Date.now(),
  })
}

export async function deleteConcept(conceptId: string): Promise<void> {
  const now = Date.now()
  addDeletedConceptTombstone(conceptId, now)
  await db.concepts.delete(conceptId)
  // Trigger non-blocking cloud tombstone + purge so deleted cards propagate across devices
  void import('../platform/backupSync')
    .then(({ deleteConceptFromCloud }) =>
      deleteConceptFromCloud(conceptId, now),
    )
    .catch(() => {
      // Offline or signed out — tombstone purges remote doc on next cloud sync
    })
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
  let deletedConceptIds: string[] = []
  await db.transaction('rw', db.concepts, db.reviewLogs, db.decks, async () => {
    const concepts = await db.concepts.where('deckId').equals(deckId).toArray()
    deletedConceptIds = concepts.map((c) => c.id)
    await db.concepts.where('deckId').equals(deckId).delete()
    await db.reviewLogs.where('deckId').equals(deckId).delete()
    await db.decks.update(deckId, { updatedAt: now })
  })
  if (deletedConceptIds.length > 0) {
    addDeletedConceptTombstones(deletedConceptIds, now)
    void import('../platform/backupSync')
      .then(({ deleteConceptsFromCloud }) =>
        deleteConceptsFromCloud(deletedConceptIds, now),
      )
      .catch(() => {
        // Offline or signed out — tombstones purge remote docs on next cloud sync
      })
  }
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
        masteryStatus: 'new',
        lastMissedAt: undefined,
        updatedAt: now,
      })
    await db.decks.update(deckId, { updatedAt: now })
  })
}

export async function deleteDeckCascade(deckId: string): Promise<void> {
  const now = Date.now()
  const existing = await db.decks.get(deckId)
  if (
    deckId === SAMPLE_DECK_ID ||
    deckId === LEGACY_SAMPLE_DECK_ID ||
    existing?.title.trim().toLowerCase() === SAMPLE_DECK_TITLE.toLowerCase()
  ) {
    markSampleDeckSeeded()
  }
  addDeletedDeckTombstone(deckId, now)
  await db.transaction('rw', db.decks, db.concepts, db.reviewLogs, async () => {
    await db.concepts.where('deckId').equals(deckId).delete()
    await db.reviewLogs.where('deckId').equals(deckId).delete()
    await db.decks.delete(deckId)
  })
  // Trigger non-blocking cloud tombstone + purge so deleted decks propagate across devices
  void import('../platform/backupSync')
    .then(({ deleteDeckFromCloud }) => deleteDeckFromCloud(deckId, now))
    .catch(() => {
      // Offline or signed out — tombstone purges remote docs on next cloud sync
    })
}

export async function persistReviewOutcome(params: {
  conceptId: string
  deckId: string
  rating: ReviewRating
  renderMode: RenderMode
  responseTimeMs: number
  schedulingPatch: Partial<Concept>
  wasMissedInSession?: boolean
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

  const masteryPatch: Partial<Concept> =
    params.rating === 1
      ? { masteryStatus: 'learning', lastMissedAt: now }
      : params.rating === 2 || params.wasMissedInSession
        ? { masteryStatus: 'learning' }
        : { masteryStatus: 'mastered' }

  await db.transaction('rw', db.concepts, db.reviewLogs, db.decks, async () => {
    await db.concepts.update(params.conceptId, {
      ...params.schedulingPatch,
      ...masteryPatch,
      updatedAt: now,
    })
    await db.reviewLogs.add(log)
    await db.decks.update(params.deckId, { updatedAt: now })
  })

  return log
}

export const SAMPLE_DECK_ID = 'sample-deck-networking-2'
export const LEGACY_SAMPLE_DECK_ID = 'deck_seed_networking2_ospf_vlans'
export const SAMPLE_DECK_TITLE = 'Networking 2 — OSPF & VLANs'
export const SAMPLE_DECK_SEEDED_KEY = 'purin_sample_deck_seeded_v1'
const SAMPLE_SEED_BASE_TIME = 1704067200000 // 2024-01-01T00:00:00.000Z

const SAMPLE_CONCEPT_IDS = [
  'sample-concept-ospf-1',
  'sample-concept-ospf-2',
  'sample-concept-ospf-3',
  'sample-concept-ospf-4',
  'sample-concept-ospf-5',
  'sample-concept-ospf-6',
] as const

function hasSampleDeckSeededFlag(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false
    return window.localStorage.getItem(SAMPLE_DECK_SEEDED_KEY) === '1'
  } catch {
    return false
  }
}

export function markSampleDeckSeeded(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    window.localStorage.setItem(SAMPLE_DECK_SEEDED_KEY, '1')
  } catch {
    // Ignore storage quota or privacy restrictions
  }
}

function normalizeSamplePrompt(prompt: string): string {
  return prompt.trim().toLowerCase().replace(/\s+/g, ' ')
}

function isSampleDeckRecord(deck: Deck): boolean {
  return (
    deck.id === SAMPLE_DECK_ID ||
    deck.id === LEGACY_SAMPLE_DECK_ID ||
    deck.title.trim().toLowerCase() === SAMPLE_DECK_TITLE.toLowerCase()
  )
}

export interface SampleDeckDedupResult {
  removedConceptIds: string[]
  removedDeckIds: string[]
}

/**
 * Seeds "Networking 2 — OSPF & VLANs" with deterministic static IDs once on
 * first run if IndexedDB has no decks and the device has never seeded/deleted
 * the sample deck before. Never re-creates the sample deck after sync or deletion.
 */
export async function seedSampleDeckIfEmpty(): Promise<string> {
  const existingDecks = await db.decks.toArray()
  if (existingDecks.length > 0) {
    markSampleDeckSeeded()
    const firstDeck = await db.decks.orderBy('updatedAt').reverse().first()
    return firstDeck?.id ?? existingDecks[0].id
  }

  if (hasSampleDeckSeededFlag()) {
    return SAMPLE_DECK_ID
  }

  const now = Date.now()
  const sampleDeck: Deck = {
    id: SAMPLE_DECK_ID,
    title: SAMPLE_DECK_TITLE,
    subjectTag: 'Networking',
    colorAccent: '#F6C445',
    createdAt: SAMPLE_SEED_BASE_TIME,
    updatedAt: SAMPLE_SEED_BASE_TIME,
  }

  const sampleDrafts: Array<NewConceptDraft & { staticId: string }> = [
    {
      staticId: SAMPLE_CONCEPT_IDS[0],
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
      staticId: SAMPLE_CONCEPT_IDS[1],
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
      staticId: SAMPLE_CONCEPT_IDS[2],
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
      staticId: SAMPLE_CONCEPT_IDS[3],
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
      staticId: SAMPLE_CONCEPT_IDS[4],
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
      staticId: SAMPLE_CONCEPT_IDS[5],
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
    if (txDecks.length > 0) return

    await db.decks.put(sampleDeck)

    const concepts: Concept[] = sampleDrafts.map((draft, idx) => {
      const built = buildNewConcept(draft, now)
      const seedTs = SAMPLE_SEED_BASE_TIME + idx * 1000
      return {
        ...built,
        id: draft.staticId,
        deckId: SAMPLE_DECK_ID,
        due: now,
        createdAt: seedTs,
        updatedAt: seedTs,
      }
    })
    await db.concepts.bulkPut(concepts)
  })

  markSampleDeckSeeded()
  return SAMPLE_DECK_ID
}

/**
 * Idempotent boot & post-sync cleanup for "Networking 2 — OSPF & VLANs":
 * - Consolidates any duplicate sample decks (legacy + static IDs).
 * - Deduplicates concepts sharing the same normalized `questionPrompt`, keeping
 *   the single copy with highest `reps`, then latest `updatedAt`, then highest
 *   `stability`.
 * - Returns deleted IDs so cloud sync can also purge stale duplicates remotely.
 */
export async function deduplicateSampleDeckIfNeeded(): Promise<SampleDeckDedupResult> {
  const removedConceptIds: string[] = []
  const removedDeckIds: string[] = []

  await db.transaction('rw', db.decks, db.concepts, db.reviewLogs, async () => {
    const allDecks = await db.decks.toArray()
    const sampleDecks = allDecks.filter(isSampleDeckRecord)
    if (sampleDecks.length === 0) return

    markSampleDeckSeeded()

    const sampleDeckIds = sampleDecks.map((d) => d.id)
    const sampleConcepts = await db.concepts
      .where('deckId')
      .anyOf(sampleDeckIds)
      .toArray()

    // Choose a single canonical sample deck to keep
    const repsByDeck = new Map<string, number>()
    for (const c of sampleConcepts) {
      repsByDeck.set(c.deckId, (repsByDeck.get(c.deckId) ?? 0) + c.reps)
    }

    const sortedDecks = [...sampleDecks].sort((a, b) => {
      const repsDiff = (repsByDeck.get(b.id) ?? 0) - (repsByDeck.get(a.id) ?? 0)
      if (repsDiff !== 0) return repsDiff
      if (a.id === SAMPLE_DECK_ID && b.id !== SAMPLE_DECK_ID) return -1
      if (b.id === SAMPLE_DECK_ID && a.id !== SAMPLE_DECK_ID) return 1
      return b.updatedAt - a.updatedAt
    })

    const keptDeck = sortedDecks[0]
    for (const extraDeck of sortedDecks.slice(1)) {
      removedDeckIds.push(extraDeck.id)
    }

    // Group concepts by normalized questionPrompt and keep the highest-progress copy
    const byPrompt = new Map<string, Concept[]>()
    for (const concept of sampleConcepts) {
      const key = normalizeSamplePrompt(concept.questionPrompt)
      const list = byPrompt.get(key) ?? []
      list.push(concept)
      byPrompt.set(key, list)
    }

    const conceptsToMove: Concept[] = []
    for (const group of byPrompt.values()) {
      const sorted = [...group].sort((a, b) => {
        if (b.reps !== a.reps) return b.reps - a.reps
        if (b.updatedAt !== a.updatedAt) return b.updatedAt - a.updatedAt
        if (b.stability !== a.stability) return b.stability - a.stability
        const aIsStatic = a.id.startsWith('sample-concept-ospf-')
        const bIsStatic = b.id.startsWith('sample-concept-ospf-')
        if (aIsStatic && !bIsStatic) return -1
        if (bIsStatic && !aIsStatic) return 1
        return a.id.localeCompare(b.id)
      })

      const winner = sorted[0]
      if (winner.deckId !== keptDeck.id) {
        conceptsToMove.push({
          ...winner,
          deckId: keptDeck.id,
          updatedAt: Math.max(winner.updatedAt, Date.now()),
        })
      }

      for (const duplicate of sorted.slice(1)) {
        removedConceptIds.push(duplicate.id)
      }
    }

    if (conceptsToMove.length > 0) {
      await db.concepts.bulkPut(conceptsToMove)
      for (const moved of conceptsToMove) {
        await db.reviewLogs
          .where('conceptId')
          .equals(moved.id)
          .modify({ deckId: keptDeck.id })
      }
    }

    if (removedConceptIds.length > 0) {
      await db.concepts.bulkDelete(removedConceptIds)
    }

    if (removedDeckIds.length > 0) {
      await db.decks.bulkDelete(removedDeckIds)
    }

    if (
      removedConceptIds.length > 0 ||
      removedDeckIds.length > 0 ||
      conceptsToMove.length > 0
    ) {
      await db.decks.update(keptDeck.id, { updatedAt: Date.now() })
    }
  })

  return { removedConceptIds, removedDeckIds }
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
  masteryStatus: z.enum(['new', 'learning', 'mastered']).optional(),
  lastMissedAt: z.number().finite().optional(),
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
  const deckIdsToClearCloudTombstones: string[] = []
  const remappedDecks: Deck[] = parsed.data.decks.map((deck, idx) => {
    const newId = createId('deck')
    deckIdMap.set(deck.id, newId)
    removeDeletedDeckTombstone(deck.id)
    removeDeletedDeckTombstone(newId)
    deckIdsToClearCloudTombstones.push(deck.id, newId)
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
  const candidateConceptIdsForTombstoneClear: string[] = []
  for (const concept of parsed.data.concepts) {
    const targetDeckId = deckIdMap.get(concept.deckId) ?? fallbackDeckId
    if (!targetDeckId) continue
    const newConceptId = createId('con')
    candidateConceptIdsForTombstoneClear.push(concept.id, newConceptId)
    remappedConcepts.push({
      id: newConceptId,
      deckId: targetDeckId,
      sourceDocHash: concept.sourceDocHash,
      coreTerm: concept.coreTerm.trim(),
      questionPrompt: concept.questionPrompt.trim(),
      idealAnswer: concept.idealAnswer.trim(),
      imageDataUrl: sanitizeImageDataUrl(concept.imageDataUrl),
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
      masteryStatus: concept.masteryStatus,
      lastMissedAt: concept.lastMissedAt,
      createdAt: concept.createdAt,
      updatedAt: now,
    })
  }
  const clearedLocalConceptTombstones = removeDeletedConceptTombstones(
    candidateConceptIdsForTombstoneClear,
  )

  await db.transaction('rw', db.decks, db.concepts, async () => {
    await db.decks.bulkAdd(remappedDecks)
    if (remappedConcepts.length > 0) {
      await db.concepts.bulkAdd(remappedConcepts)
    }
  })

  // Clear any matching cloud tombstones non-blockingly on explicit re-import
  const uniqueDeckIdsToClear = Array.from(new Set(deckIdsToClearCloudTombstones))
  if (
    uniqueDeckIdsToClear.length > 0 ||
    clearedLocalConceptTombstones.length > 0
  ) {
    void import('../platform/backupSync')
      .then(async ({ removeDeckTombstoneFromCloud, removeConceptTombstoneFromCloud }) => {
        await Promise.all([
          ...uniqueDeckIdsToClear.map((id) => removeDeckTombstoneFromCloud(id)),
          ...clearedLocalConceptTombstones.map((id) =>
            removeConceptTombstoneFromCloud(id),
          ),
        ])
      })
      .catch(() => {
        // Offline or signed out
      })
  }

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
  removeDeletedDeckTombstone(newDeck.id)

  const freshConcepts: Concept[] = input.concepts
    .filter(
      (c) => c.questionPrompt.trim().length > 0 && c.idealAnswer.trim().length > 0,
    )
    .map((c, idx) => ({
      ...buildNewConcept(
        {
          deckId: newDeck.id,
          coreTerm: c.coreTerm,
          questionPrompt: c.questionPrompt,
          idealAnswer: c.idealAnswer,
          imageDataUrl: sanitizeImageDataUrl(c.imageDataUrl),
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
      masteryStatus: 'new' as const,
      lastMissedAt: undefined,
    }))
  const clearedLocalConceptTombstones = removeDeletedConceptTombstones(
    freshConcepts.map((c) => c.id),
  )

  await db.transaction('rw', db.decks, db.concepts, async () => {
    await db.decks.add(newDeck)
    if (freshConcepts.length > 0) {
      await db.concepts.bulkAdd(freshConcepts)
    }
  })

  void import('../platform/backupSync')
    .then(async ({ removeDeckTombstoneFromCloud, removeConceptTombstoneFromCloud }) => {
      await Promise.all([
        removeDeckTombstoneFromCloud(newDeck.id),
        ...clearedLocalConceptTombstones.map((id) =>
          removeConceptTombstoneFromCloud(id),
        ),
      ])
    })
    .catch(() => {
      // Offline or signed out
    })

  return {
    deck: newDeck,
    importedConcepts: freshConcepts.length,
  }
}
