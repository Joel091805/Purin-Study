import { Capacitor } from '@capacitor/core'
import {
  deleteApp,
  getApps,
  initializeApp,
  type FirebaseApp,
  type FirebaseOptions,
} from 'firebase/app'
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  setDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import { z } from 'zod'
import {
  addDeletedConceptTombstone,
  addDeletedDeckTombstone,
  cloneSharedDeckToDexie,
  db,
  deduplicateSampleDeckIfNeeded,
  exportDeckToJson,
  exportFullLibraryToJson,
  getDeletedConceptTombstoneMap,
  getDeletedDeckTombstoneMap,
  getDeletedDeckTombstones,
  importLibraryFromJson,
  markSampleDeckSeeded,
  removeDeletedConceptTombstone,
  removeDeletedDeckTombstone,
  sanitizeImageDataUrl,
  setDeletedConceptTombstoneMap,
  setDeletedDeckTombstoneMap,
  type CloneSharedDeckResult,
  type ExportJsonResult,
  type ImportLibraryResult,
  type SharedDeckConceptInput,
} from '../db/dexie'
import type { Concept, Deck } from '../db/schema'

export {
  addDeletedConceptTombstone,
  addDeletedDeckTombstone,
  cloneSharedDeckToDexie,
  exportDeckToJson,
  exportFullLibraryToJson,
  getDeletedConceptTombstoneMap,
  getDeletedDeckTombstoneMap,
  getDeletedDeckTombstones,
  importLibraryFromJson,
  removeDeletedConceptTombstone,
  removeDeletedDeckTombstone,
  sanitizeImageDataUrl,
  type CloneSharedDeckResult,
  type ExportJsonResult,
  type ImportLibraryResult,
}

export const FIREBASE_CONFIG_STORAGE_KEY = 'purin_firebase_config_v1'
export const FIREBASE_LAST_SYNC_KEY = 'purin_firebase_last_sync_v1'
export const MAX_FIRESTORE_IMAGE_BYTES = 500 * 1024 // 500 KB safety ceiling under Firestore's 1 MB doc limit
export const MAX_SHARED_DECK_IMAGE_BYTES = 400 * 1024 // 400 KB per-card image limit for sharedDecks/{code}
const MAX_SHARED_DECK_DOC_BYTES = 900 * 1024 // Keep full sharedDecks/{code} doc safely below Firestore's 1 MB cap

const PURIN_FIREBASE_APP_NAME = 'purin-study-cloud-sync'
const FIRESTORE_BATCH_LIMIT = 400
const SHARE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // Excludes ambiguous 0/O and 1/I
const SHARE_CODE_LENGTH = 6
const SHARE_CODE_MAX_ATTEMPTS = 8
const NATIVE_OAUTH_BLOCKED_MESSAGE =
  'Google sign-in popups are blocked inside this native app WebView. You can still import or transfer decks right now using a 6-character Share Code or a Local .json Backup above.'

export function isNativeCapacitorApp(): boolean {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

export interface FirebaseConfigSummary {
  configured: boolean
  source: 'localStorage' | 'env' | 'none'
  hasEnvDefault: boolean
  projectId?: string
  config: FirebaseOptions | null
}

export interface CloudUserSummary {
  uid: string
  displayName: string | null
  email: string | null
  photoURL: string | null
}

export type GoogleSignInResult =
  | { status: 'signed_in'; user: CloudUserSummary }
  | {
      status: 'redirecting'
      fallbackReason?: 'popup-blocked' | 'unsupported-environment'
    }
  | { status: 'cancelled' }

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'error'

export interface CloudSyncState {
  status: CloudSyncStatus
  lastSyncedAt: number | null
  error: string | null
}

export interface CloudSyncSummary {
  pushedDecks: number
  pulledDecks: number
  pushedConcepts: number
  pulledConcepts: number
  omittedLargeImages: number
  syncedAt: number
}

export interface SharedDeckSnapshot {
  code: string
  title: string
  subjectTag: string
  colorAccent: string
  ownerUid: string
  createdAt: number
  cardCount: number
  concepts: SharedDeckConceptInput[]
}

export interface PublishShareCodeResult {
  code: string
  shareUrl: string
  omittedImages: number
}

export interface ImportSharedDeckResult extends CloneSharedDeckResult {
  code: string
}

export const VALID_FIREBASE_AUTH_DOMAIN_RE =
  /^[a-z0-9-]+\.(firebaseapp\.com|web\.app)$/

export function isValidFirebaseAuthDomain(domain: unknown): boolean {
  return (
    typeof domain === 'string' &&
    VALID_FIREBASE_AUTH_DOMAIN_RE.test(domain.trim())
  )
}

const firebaseConfigSchema = z.object({
  apiKey: z.string().trim().min(1),
  authDomain: z
    .string()
    .trim()
    .refine((val) => VALID_FIREBASE_AUTH_DOMAIN_RE.test(val), {
      message: 'authDomain must be a valid *.firebaseapp.com or *.web.app host',
    }),
  projectId: z.string().trim().min(1),
  storageBucket: z.string().trim().optional(),
  messagingSenderId: z.string().trim().optional(),
  appId: z.string().trim().min(1),
  measurementId: z.string().trim().optional(),
})

/* ==========================================================================
   Local JSON File Download Helpers
   ========================================================================== */

export function triggerJsonFileDownload(filename: string, json: string): void {
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function downloadDeckBackup(
  deckId: string,
): Promise<ExportJsonResult> {
  const result = await exportDeckToJson(deckId)
  triggerJsonFileDownload(result.filename, result.json)
  return result
}

export async function downloadFullLibraryBackup(): Promise<ExportJsonResult> {
  const result = await exportFullLibraryToJson()
  triggerJsonFileDownload(result.filename, result.json)
  return result
}

/* ==========================================================================
   Optional Firebase Config Resolution (Env Vars or localStorage JSON)
   ========================================================================== */

function readEnvFirebaseConfig(): FirebaseOptions | null {
  const env = import.meta.env
  const apiKey = typeof env.VITE_FIREBASE_API_KEY === 'string' ? env.VITE_FIREBASE_API_KEY.trim() : ''
  const authDomain =
    typeof env.VITE_FIREBASE_AUTH_DOMAIN === 'string' ? env.VITE_FIREBASE_AUTH_DOMAIN.trim() : ''
  const projectId =
    typeof env.VITE_FIREBASE_PROJECT_ID === 'string' ? env.VITE_FIREBASE_PROJECT_ID.trim() : ''
  const appId = typeof env.VITE_FIREBASE_APP_ID === 'string' ? env.VITE_FIREBASE_APP_ID.trim() : ''

  if (!apiKey || !authDomain || !projectId || !appId) {
    return null
  }

  return {
    apiKey,
    authDomain,
    projectId,
    appId,
    storageBucket:
      typeof env.VITE_FIREBASE_STORAGE_BUCKET === 'string' &&
      env.VITE_FIREBASE_STORAGE_BUCKET.trim()
        ? env.VITE_FIREBASE_STORAGE_BUCKET.trim()
        : undefined,
    messagingSenderId:
      typeof env.VITE_FIREBASE_MESSAGING_SENDER_ID === 'string' &&
      env.VITE_FIREBASE_MESSAGING_SENDER_ID.trim()
        ? env.VITE_FIREBASE_MESSAGING_SENDER_ID.trim()
        : undefined,
  }
}

export function readStoredFirebaseConfig(): FirebaseOptions | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const raw = window.localStorage.getItem(FIREBASE_CONFIG_STORAGE_KEY)
    if (!raw) return null
    const parsedJson: unknown = JSON.parse(raw)
    const validated = firebaseConfigSchema.safeParse(parsedJson)
    return validated.success ? validated.data : null
  } catch {
    return null
  }
}

export function getActiveFirebaseConfigInfo(): FirebaseConfigSummary {
  try {
    const fromEnv = readEnvFirebaseConfig()
    const stored = readStoredFirebaseConfig()

    // Prioritize VITE_FIREBASE_* environment variables as the zero-config default.
    // Only use localStorage when the user explicitly saved a custom override.
    if (fromEnv && !stored) {
      return {
        configured: true,
        source: 'env',
        hasEnvDefault: true,
        projectId: fromEnv.projectId,
        config: fromEnv,
      }
    }

    if (stored) {
      return {
        configured: true,
        source: 'localStorage',
        hasEnvDefault: Boolean(fromEnv),
        projectId: stored.projectId,
        config: stored,
      }
    }
  } catch {
    // Fall through to unconfigured state if storage or env reads fail
  }

  return {
    configured: false,
    source: 'none',
    hasEnvDefault: false,
    config: null,
  }
}

let cachedApp: FirebaseApp | null = null
let cachedConfigFingerprint = ''
let cachedCloudUser: Readonly<CloudUserSummary> | null = null
let pendingRedirectCheck: Promise<CloudUserSummary | null> | null = null
let activeSyncPromise: Promise<CloudSyncSummary> | null = null
let lastRedirectAuthError: string | null = null
const redirectErrorListeners = new Set<(message: string | null) => void>()
let cachedSyncState: Readonly<CloudSyncState> = Object.freeze({
  status: 'idle',
  lastSyncedAt: getLastSyncTimestamp(),
  error: null,
})
const syncStatusListeners = new Set<(state: CloudSyncState) => void>()

function emitSyncState(next: CloudSyncState): void {
  if (
    cachedSyncState.status === next.status &&
    cachedSyncState.lastSyncedAt === next.lastSyncedAt &&
    cachedSyncState.error === next.error
  ) {
    return
  }
  const frozenNext: Readonly<CloudSyncState> = Object.freeze({
    status: next.status,
    lastSyncedAt: next.lastSyncedAt,
    error: next.error,
  })
  cachedSyncState = frozenNext
  for (const listener of syncStatusListeners) {
    try {
      listener(frozenNext)
    } catch {
      // Ignore listener errors
    }
  }
}

export function getLastSyncState(): CloudSyncState {
  return cachedSyncState
}

export function subscribeSyncStatus(
  listener: (state: CloudSyncState) => void,
): () => void {
  syncStatusListeners.add(listener)
  return () => {
    syncStatusListeners.delete(listener)
  }
}

function setLastRedirectAuthError(message: string | null): void {
  if (lastRedirectAuthError === message) return
  lastRedirectAuthError = message
  for (const listener of redirectErrorListeners) {
    try {
      listener(message)
    } catch {
      // Ignore listener errors
    }
  }
}

export function getLastRedirectAuthError(): string | null {
  return lastRedirectAuthError
}

export function clearLastRedirectAuthError(): void {
  setLastRedirectAuthError(null)
}

export function subscribeRedirectAuthError(
  callback: (message: string | null) => void,
): () => void {
  redirectErrorListeners.add(callback)
  return () => {
    redirectErrorListeners.delete(callback)
  }
}

async function resetFirebaseInstance(): Promise<void> {
  pendingRedirectCheck = null
  activeSyncPromise = null
  cachedCloudUser = null
  setLastRedirectAuthError(null)
  emitSyncState({
    status: 'idle',
    lastSyncedAt: getLastSyncTimestamp(),
    error: null,
  })
  if (cachedApp) {
    try {
      await deleteApp(cachedApp)
    } catch {
      // Ignore already-deleted app errors
    }
    cachedApp = null
    cachedConfigFingerprint = ''
  }
}

export async function savePastedFirebaseConfig(
  rawJsonText: string,
): Promise<FirebaseConfigSummary> {
  const trimmed = rawJsonText.trim()
  if (!trimmed) {
    throw new Error('Paste your Firebase web config JSON first.')
  }

  let parsedJson: unknown
  try {
    parsedJson = JSON.parse(trimmed)
  } catch (err) {
    throw new Error(
      `Invalid JSON: ${err instanceof Error ? err.message : 'check quotes and commas'}`,
      { cause: err },
    )
  }

  const validated = firebaseConfigSchema.safeParse(parsedJson)
  if (!validated.success) {
    const missing = validated.error.issues
      .slice(0, 3)
      .map((i) => `${i.path.join('.') || 'config'}: ${i.message}`)
      .join('; ')
    throw new Error(
      `Firebase config needs apiKey, authDomain, projectId, and appId (${missing}).`,
    )
  }

  await resetFirebaseInstance()
  try {
    window.localStorage.setItem(
      FIREBASE_CONFIG_STORAGE_KEY,
      JSON.stringify(validated.data),
    )
  } catch {
    throw new Error('Could not save Firebase config to localStorage.')
  }

  return getActiveFirebaseConfigInfo()
}

export async function clearPastedFirebaseConfig(): Promise<FirebaseConfigSummary> {
  await resetFirebaseInstance()
  try {
    window.localStorage.removeItem(FIREBASE_CONFIG_STORAGE_KEY)
  } catch {
    // Ignore storage errors
  }
  return getActiveFirebaseConfigInfo()
}

export function getLastSyncTimestamp(): number | null {
  try {
    const raw = window.localStorage.getItem(FIREBASE_LAST_SYNC_KEY)
    if (!raw) return null
    const parsed = Number(raw)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null
  } catch {
    return null
  }
}

function saveLastSyncTimestamp(ts: number): void {
  try {
    window.localStorage.setItem(FIREBASE_LAST_SYNC_KEY, String(ts))
  } catch {
    // Ignore storage errors
  }
}

/* ==========================================================================
   Modular Firebase App / Auth / Firestore Lifecycle
   ========================================================================== */

function ensureFirebaseServices(): {
  app: FirebaseApp
  auth: Auth
  firestore: Firestore
} | null {
  try {
    const info = getActiveFirebaseConfigInfo()
    if (!info.configured || !info.config) return null

    const fingerprint = JSON.stringify(info.config)
    if (!cachedApp || cachedConfigFingerprint !== fingerprint) {
      const existing = getApps().find((a) => a.name === PURIN_FIREBASE_APP_NAME)
      if (existing) {
        cachedApp = existing
      } else {
        cachedApp = initializeApp(info.config, PURIN_FIREBASE_APP_NAME)
      }
      cachedConfigFingerprint = fingerprint
    }

    return {
      app: cachedApp,
      auth: getAuth(cachedApp),
      firestore: getFirestore(cachedApp),
    }
  } catch (err) {
    console.warn('[PurinStudy] Firebase initialization unavailable:', err)
    cachedApp = null
    cachedConfigFingerprint = ''
    return null
  }
}

function toCloudUserSummary(user: User | null): CloudUserSummary | null {
  if (!user) {
    cachedCloudUser = null
    return null
  }
  const uid = user.uid
  const displayName = user.displayName ?? null
  const email = user.email ?? null
  const photoURL = user.photoURL ?? null
  if (
    cachedCloudUser &&
    cachedCloudUser.uid === uid &&
    cachedCloudUser.displayName === displayName &&
    cachedCloudUser.email === email &&
    cachedCloudUser.photoURL === photoURL
  ) {
    return cachedCloudUser
  }
  cachedCloudUser = Object.freeze({
    uid,
    displayName,
    email,
    photoURL,
  })
  return cachedCloudUser
}

export function subscribeFirebaseAuth(
  callback: (user: CloudUserSummary | null) => void,
): () => void {
  const services = ensureFirebaseServices()
  if (!services) {
    callback(null)
    return () => undefined
  }
  try {
    return onAuthStateChanged(
      services.auth,
      (user) => {
        callback(toCloudUserSummary(user))
      },
      () => {
        callback(null)
      },
    )
  } catch (err) {
    console.warn('[PurinStudy] Firebase auth listener unavailable:', err)
    callback(null)
    return () => undefined
  }
}

export function getCurrentCloudUser(): CloudUserSummary | null {
  try {
    const services = ensureFirebaseServices()
    if (!services) return null
    return toCloudUserSummary(services.auth.currentUser)
  } catch {
    return null
  }
}

function getFirebaseErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code?: unknown }).code ?? '')
  }
  return ''
}

function isPopupCancelledError(err: unknown): boolean {
  const code = getFirebaseErrorCode(err)
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  ) {
    return true
  }
  const msg = err instanceof Error ? err.message : String(err)
  return /auth\/popup-closed-by-user|auth\/cancelled-popup-request/i.test(msg)
}

function getPopupFallbackReason(
  err: unknown,
): 'popup-blocked' | 'unsupported-environment' | null {
  const code = getFirebaseErrorCode(err)
  if (code === 'auth/popup-blocked') {
    return 'popup-blocked'
  }
  if (code === 'auth/operation-not-supported-in-this-environment') {
    return 'unsupported-environment'
  }
  const msg = err instanceof Error ? err.message : String(err)
  if (/auth\/popup-blocked/i.test(msg)) {
    return 'popup-blocked'
  }
  if (/auth\/operation-not-supported-in-this-environment/i.test(msg)) {
    return 'unsupported-environment'
  }
  return null
}

/**
 * Completes any pending OAuth redirect sign-in on boot.
 * Safe to invoke multiple times (deduplicated across React StrictMode mounts)
 * and records any redirect auth error in a readable status string instead of
 * swallowing it silently.
 */
export async function completeFirebaseRedirectSignIn(): Promise<CloudUserSummary | null> {
  if (isNativeCapacitorApp()) return null
  const services = ensureFirebaseServices()
  if (!services) return null
  if (!pendingRedirectCheck) {
    pendingRedirectCheck = (async () => {
      try {
        const result = await getRedirectResult(services.auth)
        const summary = toCloudUserSummary(result?.user ?? null)
        if (summary) {
          setLastRedirectAuthError(null)
        }
        return summary
      } catch (err) {
        const readable = formatFirebaseSyncError(err)
        console.warn('[PurinStudy] Firebase redirect sign-in failed:', readable, err)
        setLastRedirectAuthError(readable)
        pendingRedirectCheck = null
        return null
      }
    })()
  }
  return pendingRedirectCheck
}

/**
 * Popup-first Google Sign-In across all platforms (including iOS Safari and
 * mobile standalone PWAs). Executes synchronously up to `signInWithPopup()`
 * with zero preceding `await` calls so iOS Safari preserves user-gesture
 * activation. Falls back to `signInWithRedirect()` only if the browser blocks
 * popups or does not support popups in the current environment.
 */
export async function signInWithGoogle(): Promise<GoogleSignInResult> {
  const services = ensureFirebaseServices()
  if (!services) {
    throw new Error(
      'Firebase is not configured yet. Set VITE_FIREBASE_* variables or paste a custom Firebase config in Advanced settings.',
    )
  }
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  setLastRedirectAuthError(null)

  const popupPromise = signInWithPopup(services.auth, provider)

  try {
    const credential = await popupPromise
    const summary = toCloudUserSummary(credential.user)
    if (!summary) {
      throw new Error('Google sign-in did not return an active user account.')
    }
    return { status: 'signed_in', user: summary }
  } catch (err) {
    if (isPopupCancelledError(err)) {
      return { status: 'cancelled' }
    }
    if (isNativeCapacitorApp()) {
      throw new Error(NATIVE_OAUTH_BLOCKED_MESSAGE, { cause: err })
    }
    const fallbackReason = getPopupFallbackReason(err)
    if (fallbackReason) {
      await signInWithRedirect(services.auth, provider)
      return { status: 'redirecting', fallbackReason }
    }
    throw err
  }
}

/**
 * Signs out of Firebase Auth cleanly without deleting or modifying any local
 * Dexie decks, concepts, or review logs.
 */
export async function signOutFromFirebase(): Promise<void> {
  cachedCloudUser = null
  setLastRedirectAuthError(null)
  emitSyncState({
    status: 'idle',
    lastSyncedAt: cachedSyncState.lastSyncedAt ?? getLastSyncTimestamp(),
    error: null,
  })
  const services = ensureFirebaseServices()
  if (!services) return
  await signOut(services.auth)
}

export const signOutCloudUser = signOutFromFirebase

/* ==========================================================================
   Non-Blocking Firestore Background Sync (updatedAt Last-Write-Wins)
   ========================================================================== */

function getUtf8ByteLength(value: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(value).byteLength
  }
  return value.length * 2
}

function stripUndefinedFields<T extends Record<string, unknown>>(
  obj: T,
): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      cleaned[key] = value
    }
  }
  return cleaned
}

function prepareConceptForFirestore(concept: Concept): {
  docData: Record<string, unknown>
  omittedImage: boolean
} {
  let omittedImage = false
  let imageDataUrl = sanitizeImageDataUrl(concept.imageDataUrl)
  if (
    typeof imageDataUrl === 'string' &&
    getUtf8ByteLength(imageDataUrl) > MAX_FIRESTORE_IMAGE_BYTES
  ) {
    imageDataUrl = undefined
    omittedImage = true
  }

  return {
    docData: stripUndefinedFields({
      ...concept,
      imageDataUrl,
    }),
    omittedImage,
  }
}

function parseRemoteDeck(
  docId: string,
  data: Record<string, unknown>,
): Deck | null {
  if (typeof data.title !== 'string' || !data.title.trim()) return null
  const now = Date.now()
  return {
    id: typeof data.id === 'string' && data.id ? data.id : docId,
    title: data.title.trim(),
    subjectTag:
      typeof data.subjectTag === 'string' && data.subjectTag.trim()
        ? data.subjectTag.trim()
        : 'General',
    colorAccent:
      typeof data.colorAccent === 'string' && data.colorAccent.trim()
        ? data.colorAccent.trim()
        : '#F6C445',
    createdAt: typeof data.createdAt === 'number' ? data.createdAt : now,
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : now,
  }
}

function parseRemoteConcept(
  docId: string,
  data: Record<string, unknown>,
): Concept | null {
  if (
    typeof data.deckId !== 'string' ||
    typeof data.questionPrompt !== 'string' ||
    typeof data.idealAnswer !== 'string'
  ) {
    return null
  }
  const now = Date.now()
  const rawState = data.state
  const safeState =
    rawState === 0 || rawState === 1 || rawState === 2 || rawState === 3
      ? rawState
      : 0

  const rawCog = data.cognitiveLevel
  const cognitiveLevel =
    rawCog === 'recall' || rawCog === 'application' || rawCog === 'comparison'
      ? rawCog
      : 'recall'

  const rawFormat = data.cardFormat
  const cardFormat =
    rawFormat === 'qa' ||
    rawFormat === 'mcq' ||
    rawFormat === 'cloze' ||
    rawFormat === 'order' ||
    rawFormat === 'match' ||
    rawFormat === 'true_false' ||
    rawFormat === 'image'
      ? rawFormat
      : undefined

  return {
    id: typeof data.id === 'string' && data.id ? data.id : docId,
    deckId: data.deckId,
    sourceDocHash:
      typeof data.sourceDocHash === 'string' ? data.sourceDocHash : undefined,
    coreTerm: typeof data.coreTerm === 'string' ? data.coreTerm : '',
    questionPrompt: data.questionPrompt,
    idealAnswer: data.idealAnswer,
    imageDataUrl: sanitizeImageDataUrl(data.imageDataUrl),
    cardFormat,
    orderedItems: Array.isArray(data.orderedItems)
      ? data.orderedItems.filter((x): x is string => typeof x === 'string')
      : undefined,
    matchPairs: Array.isArray(data.matchPairs)
      ? data.matchPairs.filter(
          (p): p is { left: string; right: string } =>
            typeof p === 'object' &&
            p !== null &&
            typeof (p as { left?: unknown }).left === 'string' &&
            typeof (p as { right?: unknown }).right === 'string',
        )
      : undefined,
    isTrueAnswer:
      typeof data.isTrueAnswer === 'boolean' ? data.isTrueAnswer : undefined,
    clozeSentence:
      typeof data.clozeSentence === 'string' ? data.clozeSentence : '',
    plausibleDistractors: Array.isArray(data.plausibleDistractors)
      ? data.plausibleDistractors.filter(
          (x): x is string => typeof x === 'string',
        )
      : [],
    remediationNote:
      typeof data.remediationNote === 'string' ? data.remediationNote : '',
    cognitiveLevel,
    tags: Array.isArray(data.tags)
      ? data.tags.filter((x): x is string => typeof x === 'string')
      : [],
    due: typeof data.due === 'number' ? data.due : now,
    stability: typeof data.stability === 'number' ? data.stability : 0,
    difficulty: typeof data.difficulty === 'number' ? data.difficulty : 0,
    elapsed_days: typeof data.elapsed_days === 'number' ? data.elapsed_days : 0,
    scheduled_days:
      typeof data.scheduled_days === 'number' ? data.scheduled_days : 0,
    learning_steps:
      typeof data.learning_steps === 'number' ? data.learning_steps : 0,
    reps: typeof data.reps === 'number' ? data.reps : 0,
    lapses: typeof data.lapses === 'number' ? data.lapses : 0,
    state: safeState,
    last_review:
      typeof data.last_review === 'number' ? data.last_review : undefined,
    masteryStatus:
      data.masteryStatus === 'new' ||
      data.masteryStatus === 'learning' ||
      data.masteryStatus === 'mastered'
        ? data.masteryStatus
        : undefined,
    lastMissedAt:
      typeof data.lastMissedAt === 'number' ? data.lastMissedAt : undefined,
    createdAt: typeof data.createdAt === 'number' ? data.createdAt : now,
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : now,
  }
}

async function commitBatchedWrites(
  firestore: Firestore,
  ops: Array<{ path: [string, string, string, string]; data: Record<string, unknown> }>,
): Promise<void> {
  for (let i = 0; i < ops.length; i += FIRESTORE_BATCH_LIMIT) {
    const chunk = ops.slice(i, i + FIRESTORE_BATCH_LIMIT)
    const batch = writeBatch(firestore)
    for (const op of chunk) {
      batch.set(doc(firestore, ...op.path), op.data, { merge: true })
    }
    await batch.commit()
  }
}

async function commitBatchedDeletes(
  firestore: Firestore,
  paths: Array<[string, string, string, string]>,
): Promise<void> {
  for (let i = 0; i < paths.length; i += FIRESTORE_BATCH_LIMIT) {
    const chunk = paths.slice(i, i + FIRESTORE_BATCH_LIMIT)
    const batch = writeBatch(firestore)
    for (const path of chunk) {
      batch.delete(doc(firestore, ...path))
    }
    await batch.commit()
  }
}

function parseRemoteTombstone(
  docId: string,
  data: Record<string, unknown>,
): { id: string; deletedAt: number } | null {
  const id =
    typeof data.id === 'string' && data.id.trim().length > 0
      ? data.id.trim()
      : docId.trim()
  if (!id) return null
  const deletedAt =
    typeof data.deletedAt === 'number' &&
    Number.isFinite(data.deletedAt) &&
    data.deletedAt > 0
      ? data.deletedAt
      : 0
  if (deletedAt <= 0) return null
  return { id, deletedAt }
}

function sanitizeTombstoneTime(deletedAt: number): number {
  return typeof deletedAt === 'number' &&
    Number.isFinite(deletedAt) &&
    deletedAt > 0
    ? deletedAt
    : Date.now()
}

/**
 * Records a cloud deletion tombstone (`users/{uid}/deletedDecks/{deckId}`) and
 * batch-deletes the deck document (`users/{uid}/decks/{deckId}`) plus all remote
 * concept documents belonging to that deck from Firestore. Safe no-op when
 * Firebase is unconfigured or the user is signed out.
 */
export async function deleteDeckFromCloud(
  deckId: string,
  deletedAt = Date.now(),
  uid?: string,
): Promise<void> {
  const trimmed = deckId.trim()
  if (!trimmed) return

  const services = ensureFirebaseServices()
  if (!services) return

  const activeUid = uid ?? services.auth.currentUser?.uid
  if (!activeUid) return

  const safeDeletedAt = sanitizeTombstoneTime(deletedAt)

  await setDoc(
    doc(services.firestore, 'users', activeUid, 'deletedDecks', trimmed),
    { id: trimmed, deletedAt: safeDeletedAt },
    { merge: true },
  )

  const conceptsCol = collection(
    services.firestore,
    'users',
    activeUid,
    'concepts',
  )
  const conceptsQuery = query(conceptsCol, where('deckId', '==', trimmed))
  const conceptsSnap = await getDocs(conceptsQuery)

  const deletePaths: Array<[string, string, string, string]> = [
    ['users', activeUid, 'decks', trimmed],
  ]
  conceptsSnap.forEach((docSnap) => {
    deletePaths.push(['users', activeUid, 'concepts', docSnap.id])
  })

  await commitBatchedDeletes(services.firestore, deletePaths)
}

/**
 * Records a cloud deletion tombstone (`users/{uid}/deletedConcepts/{conceptId}`)
 * and deletes `users/{uid}/concepts/{conceptId}` atomically in Firestore.
 * Safe no-op when Firebase is unconfigured or the user is signed out.
 */
export async function deleteConceptFromCloud(
  conceptId: string,
  deletedAt = Date.now(),
  uid?: string,
): Promise<void> {
  const trimmed = conceptId.trim()
  if (!trimmed) return

  const services = ensureFirebaseServices()
  if (!services) return

  const activeUid = uid ?? services.auth.currentUser?.uid
  if (!activeUid) return

  const safeDeletedAt = sanitizeTombstoneTime(deletedAt)
  const batch = writeBatch(services.firestore)
  batch.set(
    doc(services.firestore, 'users', activeUid, 'deletedConcepts', trimmed),
    { id: trimmed, deletedAt: safeDeletedAt },
    { merge: true },
  )
  batch.delete(doc(services.firestore, 'users', activeUid, 'concepts', trimmed))
  await batch.commit()
}

/**
 * Batch-records cloud deletion tombstones and deletes remote concept docs for
 * bulk card deletion (e.g. Clear All Cards in a deck). Safe no-op when Firebase
 * is unconfigured or the user is signed out.
 */
export async function deleteConceptsFromCloud(
  conceptIds: string[],
  deletedAt = Date.now(),
  uid?: string,
): Promise<void> {
  const uniqueIds = Array.from(
    new Set(conceptIds.map((id) => id.trim()).filter(Boolean)),
  )
  if (uniqueIds.length === 0) return

  const services = ensureFirebaseServices()
  if (!services) return

  const activeUid = uid ?? services.auth.currentUser?.uid
  if (!activeUid) return

  const safeDeletedAt = sanitizeTombstoneTime(deletedAt)
  const tombstoneOps: Array<{
    path: [string, string, string, string]
    data: Record<string, unknown>
  }> = uniqueIds.map((id) => ({
    path: ['users', activeUid, 'deletedConcepts', id],
    data: { id, deletedAt: safeDeletedAt },
  }))
  const deletePaths: Array<[string, string, string, string]> = uniqueIds.map(
    (id) => ['users', activeUid, 'concepts', id],
  )

  await commitBatchedWrites(services.firestore, tombstoneOps)
  await commitBatchedDeletes(services.firestore, deletePaths)
}

/**
 * Removes a deck tombstone doc (`users/{uid}/deletedDecks/{deckId}`) from
 * Firestore when a deck is explicitly re-imported or re-created. Safe no-op
 * when Firebase is unconfigured or the user is signed out.
 */
export async function removeDeckTombstoneFromCloud(
  deckId: string,
  uid?: string,
): Promise<void> {
  const trimmed = deckId.trim()
  if (!trimmed) return

  const services = ensureFirebaseServices()
  if (!services) return

  const activeUid = uid ?? services.auth.currentUser?.uid
  if (!activeUid) return

  await deleteDoc(
    doc(services.firestore, 'users', activeUid, 'deletedDecks', trimmed),
  )
}

/**
 * Removes a concept tombstone doc (`users/{uid}/deletedConcepts/{conceptId}`)
 * from Firestore when a card is explicitly re-imported or cloned. Safe no-op
 * when Firebase is unconfigured or the user is signed out.
 */
export async function removeConceptTombstoneFromCloud(
  conceptId: string,
  uid?: string,
): Promise<void> {
  const trimmed = conceptId.trim()
  if (!trimmed) return

  const services = ensureFirebaseServices()
  if (!services) return

  const activeUid = uid ?? services.auth.currentUser?.uid
  if (!activeUid) return

  await deleteDoc(
    doc(services.firestore, 'users', activeUid, 'deletedConcepts', trimmed),
  )
}

/**
 * Performs a non-blocking bidirectional merge between local IndexedDB (Dexie)
 * and Firestore `users/{uid}/decks`, `users/{uid}/concepts`,
 * `users/{uid}/deletedDecks`, and `users/{uid}/deletedConcepts` using
 * `updatedAt` last-write-wins semantics plus timestamped cross-device deletion
 * tombstones. Images > 500 KB are kept local-only so documents stay safely
 * below Firestore's 1 MB document limit.
 *
 * Protected by a module-level single-flight mutex (`activeSyncPromise`) so
 * overlapping triggers (initial sign-in, boot sync, `visibilitychange` resume,
 * and manual Sync Now clicks) coalesce onto the active sync without racing.
 */
async function executeSyncLibraryWithFirestore(
  firestore: Firestore,
  activeUid: string,
): Promise<CloudSyncSummary> {
  // Mark sample deck seeded BEFORE pulling remote decks so a returning user on
  // a brand-new device never triggers duplicate sample-deck creation mid-merge.
  markSampleDeckSeeded()

  const preDedup = await deduplicateSampleDeckIfNeeded()

  const decksCol = collection(firestore, 'users', activeUid, 'decks')
  const conceptsCol = collection(firestore, 'users', activeUid, 'concepts')
  const deletedDecksCol = collection(
    firestore,
    'users',
    activeUid,
    'deletedDecks',
  )
  const deletedConceptsCol = collection(
    firestore,
    'users',
    activeUid,
    'deletedConcepts',
  )

  const [
    localDecks,
    localConcepts,
    remoteDecksSnap,
    remoteConceptsSnap,
    remoteDeletedDecksSnap,
    remoteDeletedConceptsSnap,
  ] = await Promise.all([
    db.decks.toArray(),
    db.concepts.toArray(),
    getDocs(decksCol),
    getDocs(conceptsCol),
    getDocs(deletedDecksCol),
    getDocs(deletedConceptsCol),
  ])

  const localDeckMap = new Map<string, Deck>()
  for (const d of localDecks) localDeckMap.set(d.id, d)

  const remoteDeckMap = new Map<string, Deck>()
  remoteDecksSnap.forEach((docSnap) => {
    const parsed = parseRemoteDeck(
      docSnap.id,
      docSnap.data() as Record<string, unknown>,
    )
    if (parsed) remoteDeckMap.set(parsed.id, parsed)
  })

  const localConceptMap = new Map<string, Concept>()
  for (const c of localConcepts) localConceptMap.set(c.id, c)

  const remoteConceptMap = new Map<string, Concept>()
  remoteConceptsSnap.forEach((docSnap) => {
    const parsed = parseRemoteConcept(
      docSnap.id,
      docSnap.data() as Record<string, unknown>,
    )
    if (parsed) remoteConceptMap.set(parsed.id, parsed)
  })

  // 1. Merge remote & local deletion tombstones (Math.max per ID)
  const localDeckTombstones = getDeletedDeckTombstoneMap()
  const localConceptTombstones = getDeletedConceptTombstoneMap()

  const remoteDeckTombstones: Record<string, number> = {}
  remoteDeletedDecksSnap.forEach((docSnap) => {
    const parsed = parseRemoteTombstone(
      docSnap.id,
      docSnap.data() as Record<string, unknown>,
    )
    if (parsed) {
      remoteDeckTombstones[parsed.id] = Math.max(
        remoteDeckTombstones[parsed.id] ?? 0,
        parsed.deletedAt,
      )
    }
  })

  const remoteConceptTombstones: Record<string, number> = {}
  remoteDeletedConceptsSnap.forEach((docSnap) => {
    const parsed = parseRemoteTombstone(
      docSnap.id,
      docSnap.data() as Record<string, unknown>,
    )
    if (parsed) {
      remoteConceptTombstones[parsed.id] = Math.max(
        remoteConceptTombstones[parsed.id] ?? 0,
        parsed.deletedAt,
      )
    }
  })

  const mergedDeckTombstones: Record<string, number> = {
    ...localDeckTombstones,
  }
  for (const [id, remoteTs] of Object.entries(remoteDeckTombstones)) {
    mergedDeckTombstones[id] = Math.max(mergedDeckTombstones[id] ?? 0, remoteTs)
  }

  const mergedConceptTombstones: Record<string, number> = {
    ...localConceptTombstones,
  }
  for (const [id, remoteTs] of Object.entries(remoteConceptTombstones)) {
    mergedConceptTombstones[id] = Math.max(
      mergedConceptTombstones[id] ?? 0,
      remoteTs,
    )
  }

  const writeOps: Array<{
    path: [string, string, string, string]
    data: Record<string, unknown>
  }> = []
  const tombstoneDeletePaths: Array<[string, string, string, string]> = []
  const activeTombstonedDeckIds = new Set<string>()
  const activeTombstonedConceptIds = new Set<string>()
  const deckIdsToPurgeLocally: string[] = []
  const conceptIdsToPurgeLocally: string[] = []

  // Resolve deck tombstones: clear stale tombstones when updatedAt > deletedAt,
  // otherwise mark active for local purge, remote doc cleanup, and tombstone upload.
  for (const [deckId, deletedAt] of Object.entries({ ...mergedDeckTombstones })) {
    const localDeck = localDeckMap.get(deckId)
    const remoteDeck = remoteDeckMap.get(deckId)
    const localIsNewer = localDeck !== undefined && localDeck.updatedAt > deletedAt
    const remoteIsNewer =
      remoteDeck !== undefined && remoteDeck.updatedAt > deletedAt

    if (localIsNewer || remoteIsNewer) {
      delete mergedDeckTombstones[deckId]
      if (remoteDeckTombstones[deckId] !== undefined) {
        tombstoneDeletePaths.push(['users', activeUid, 'deletedDecks', deckId])
      }
      continue
    }

    activeTombstonedDeckIds.add(deckId)
    if (!localDeck || deletedAt >= localDeck.updatedAt) {
      deckIdsToPurgeLocally.push(deckId)
    }
    if (
      remoteDeckTombstones[deckId] === undefined ||
      remoteDeckTombstones[deckId] < deletedAt
    ) {
      writeOps.push({
        path: ['users', activeUid, 'deletedDecks', deckId],
        data: { id: deckId, deletedAt },
      })
    }
  }

  // Resolve concept tombstones similarly
  for (const [conceptId, deletedAt] of Object.entries({
    ...mergedConceptTombstones,
  })) {
    const localConcept = localConceptMap.get(conceptId)
    const remoteConcept = remoteConceptMap.get(conceptId)
    const parentDeckTombstoned =
      (localConcept !== undefined &&
        activeTombstonedDeckIds.has(localConcept.deckId)) ||
      (remoteConcept !== undefined &&
        activeTombstonedDeckIds.has(remoteConcept.deckId))

    const localIsNewer =
      localConcept !== undefined && localConcept.updatedAt > deletedAt
    const remoteIsNewer =
      remoteConcept !== undefined && remoteConcept.updatedAt > deletedAt

    if (!parentDeckTombstoned && (localIsNewer || remoteIsNewer)) {
      delete mergedConceptTombstones[conceptId]
      if (remoteConceptTombstones[conceptId] !== undefined) {
        tombstoneDeletePaths.push([
          'users',
          activeUid,
          'deletedConcepts',
          conceptId,
        ])
      }
      continue
    }

    activeTombstonedConceptIds.add(conceptId)
    if (!localConcept || deletedAt >= localConcept.updatedAt) {
      conceptIdsToPurgeLocally.push(conceptId)
    }
    if (
      remoteConceptTombstones[conceptId] === undefined ||
      remoteConceptTombstones[conceptId] < deletedAt
    ) {
      writeOps.push({
        path: ['users', activeUid, 'deletedConcepts', conceptId],
        data: { id: conceptId, deletedAt },
      })
    }
  }

  // Persist merged & pruned tombstone maps back to localStorage
  setDeletedDeckTombstoneMap(mergedDeckTombstones)
  setDeletedConceptTombstoneMap(mergedConceptTombstones)

  // 2. Purge tombstoned local decks, concepts, and review logs transactionally
  if (deckIdsToPurgeLocally.length > 0 || conceptIdsToPurgeLocally.length > 0) {
    await db.transaction(
      'rw',
      db.decks,
      db.concepts,
      db.reviewLogs,
      async () => {
        for (const deckId of deckIdsToPurgeLocally) {
          await db.concepts.where('deckId').equals(deckId).delete()
          await db.reviewLogs.where('deckId').equals(deckId).delete()
          await db.decks.delete(deckId)
        }
        if (conceptIdsToPurgeLocally.length > 0) {
          await db.concepts.bulkDelete(conceptIdsToPurgeLocally)
        }
      },
    )

    for (const deckId of deckIdsToPurgeLocally) {
      localDeckMap.delete(deckId)
    }
    for (const [conceptId, concept] of Array.from(localConceptMap.entries())) {
      if (
        activeTombstonedConceptIds.has(conceptId) ||
        activeTombstonedDeckIds.has(concept.deckId)
      ) {
        localConceptMap.delete(conceptId)
      }
    }
  }

  const decksToPull: Deck[] = []
  const conceptsToPull: Concept[] = []
  let pushedDecks = 0
  let pushedConcepts = 0
  let omittedLargeImages = 0

  // 3. Merge Decks (updatedAt last-write-wins, skipping & cleaning active tombstones)
  const allDeckIds = new Set<string>([
    ...localDeckMap.keys(),
    ...remoteDeckMap.keys(),
  ])
  for (const id of allDeckIds) {
    const local = localDeckMap.get(id)
    const remote = remoteDeckMap.get(id)
    if (activeTombstonedDeckIds.has(id)) {
      if (remote) {
        tombstoneDeletePaths.push(['users', activeUid, 'decks', id])
      }
      continue
    }
    if (local && (!remote || local.updatedAt > remote.updatedAt)) {
      writeOps.push({
        path: ['users', activeUid, 'decks', local.id],
        data: stripUndefinedFields({ ...local }),
      })
      pushedDecks++
    } else if (remote && (!local || remote.updatedAt > local.updatedAt)) {
      decksToPull.push(remote)
    }
  }

  // 4. Merge Concepts (updatedAt last-write-wins, skipping & cleaning tombstones, omitting > 500 KB images)
  const allConceptIds = new Set<string>([
    ...localConceptMap.keys(),
    ...remoteConceptMap.keys(),
  ])
  for (const id of allConceptIds) {
    const local = localConceptMap.get(id)
    const remote = remoteConceptMap.get(id)
    const isTombstoned =
      activeTombstonedConceptIds.has(id) ||
      (remote !== undefined && activeTombstonedDeckIds.has(remote.deckId)) ||
      (local !== undefined && activeTombstonedDeckIds.has(local.deckId))
    if (isTombstoned) {
      if (remote) {
        tombstoneDeletePaths.push(['users', activeUid, 'concepts', remote.id])
      }
      continue
    }
    if (local && (!remote || local.updatedAt > remote.updatedAt)) {
      const prepared = prepareConceptForFirestore(local)
      if (prepared.omittedImage) omittedLargeImages++
      writeOps.push({
        path: ['users', activeUid, 'concepts', local.id],
        data: prepared.docData,
      })
      pushedConcepts++
    } else if (remote && (!local || remote.updatedAt > local.updatedAt)) {
      // Preserve local large image if remote omitted it to stay under 1 MB
      const mergedRemote: Concept =
        !remote.imageDataUrl && local?.imageDataUrl
          ? { ...remote, imageDataUrl: local.imageDataUrl }
          : remote
      conceptsToPull.push(mergedRemote)
    }
  }

  // Apply remote pushes (decks, concepts, and local-only tombstones) & local Dexie pulls
  if (writeOps.length > 0) {
    await commitBatchedWrites(firestore, writeOps)
  }

  if (decksToPull.length > 0 || conceptsToPull.length > 0) {
    await db.transaction('rw', db.decks, db.concepts, async () => {
      if (decksToPull.length > 0) {
        await db.decks.bulkPut(decksToPull)
      }
      if (conceptsToPull.length > 0) {
        await db.concepts.bulkPut(conceptsToPull)
      }
    })
  }

  // Deduplicate sample deck copies immediately after merge completion and
  // clean up any tombstoned or stale duplicate docs remotely.
  const postDedup = await deduplicateSampleDeckIfNeeded()
  const staleConceptIds = new Set<string>([
    ...preDedup.removedConceptIds,
    ...postDedup.removedConceptIds,
  ])
  const staleDeckIds = new Set<string>([
    ...preDedup.removedDeckIds,
    ...postDedup.removedDeckIds,
  ])

  const deletePathMap = new Map<string, [string, string, string, string]>()
  for (const path of tombstoneDeletePaths) {
    deletePathMap.set(path.join('/'), path)
  }
  for (const id of staleConceptIds) {
    if (remoteConceptMap.has(id)) {
      const path: [string, string, string, string] = [
        'users',
        activeUid,
        'concepts',
        id,
      ]
      deletePathMap.set(path.join('/'), path)
    }
  }
  for (const id of staleDeckIds) {
    if (remoteDeckMap.has(id)) {
      const path: [string, string, string, string] = [
        'users',
        activeUid,
        'decks',
        id,
      ]
      deletePathMap.set(path.join('/'), path)
    }
  }
  const deletePaths = Array.from(deletePathMap.values())
  if (deletePaths.length > 0) {
    await commitBatchedDeletes(firestore, deletePaths)
  }

  const syncedAt = Date.now()
  saveLastSyncTimestamp(syncedAt)

  return {
    pushedDecks,
    pulledDecks: decksToPull.length,
    pushedConcepts,
    pulledConcepts: conceptsToPull.length,
    omittedLargeImages,
    syncedAt,
  }
}

export function syncLibraryWithFirestore(
  uid?: string,
): Promise<CloudSyncSummary> {
  if (activeSyncPromise) {
    return activeSyncPromise
  }

  const services = ensureFirebaseServices()
  if (!services) {
    return Promise.reject(new Error('Firebase is not configured yet.'))
  }

  const activeUid = uid ?? services.auth.currentUser?.uid
  if (!activeUid) {
    return Promise.reject(
      new Error('Sign in with Google first to sync your decks to the cloud.'),
    )
  }

  emitSyncState({
    status: 'syncing',
    lastSyncedAt: cachedSyncState.lastSyncedAt ?? getLastSyncTimestamp(),
    error: null,
  })

  const runPromise = executeSyncLibraryWithFirestore(
    services.firestore,
    activeUid,
  )
    .then((summary) => {
      emitSyncState({
        status: 'synced',
        lastSyncedAt: summary.syncedAt,
        error: null,
      })
      return summary
    })
    .catch((err: unknown) => {
      emitSyncState({
        status: 'error',
        lastSyncedAt: cachedSyncState.lastSyncedAt ?? getLastSyncTimestamp(),
        error: formatFirebaseSyncError(err),
      })
      throw err
    })
    .finally(() => {
      if (activeSyncPromise === runPromise) {
        activeSyncPromise = null
      }
    })

  activeSyncPromise = runPromise
  return runPromise
}

export function formatFirebaseSyncError(err: unknown): string {
  const code = getFirebaseErrorCode(err)
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : 'Unexpected cloud sync error.'
  const combined = `${code} ${message}`

  if (/auth\/popup-closed-by-user|auth\/cancelled-popup-request/i.test(combined)) {
    return 'Google sign-in popup was closed before completing.'
  }
  if (
    isNativeCapacitorApp() &&
    /auth\/popup-blocked|auth\/operation-not-supported-in-this-environment|auth\/unauthorized-domain|disallowed_useragent/i.test(
      combined,
    )
  ) {
    return NATIVE_OAUTH_BLOCKED_MESSAGE
  }
  if (/auth\/popup-blocked/i.test(combined)) {
    return 'Sign-in popup was blocked (auth/popup-blocked). Tap "Allow" if Safari prompts to open a popup, or allow popups for this site and try again.'
  }
  if (/auth\/unauthorized-domain/i.test(combined)) {
    return 'This domain is not authorized for Google sign-in yet (auth/unauthorized-domain). Add this domain under Firebase Authentication → Settings → Authorized domains.'
  }
  if (/auth\/operation-not-supported-in-this-environment/i.test(combined)) {
    return 'Sign-in popups are not supported in this browser environment (auth/operation-not-supported-in-this-environment). Try opening Purin Study directly in Safari or Chrome.'
  }
  if (/permission-denied|PERMISSION_DENIED/i.test(combined)) {
    return 'Firestore permission denied. Ensure your Firestore rules allow authenticated users to read/write users/{uid}/**.'
  }
  if (/network-request-failed|offline|unavailable/i.test(combined)) {
    return 'Could not reach Firebase. Your local decks are safe — try syncing again when online.'
  }
  return message
}

/* ==========================================================================
   Phase 4.5 — 1-Click Firestore Deck Share Codes (sharedDecks/{code})
   ========================================================================== */

const sharedConceptSchema = z.object({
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
})

const sharedDeckDocSchema = z.object({
  code: z.string().min(4).max(16),
  title: z.string().trim().min(1).max(200),
  subjectTag: z.string().trim().max(80).default('General'),
  colorAccent: z.string().trim().max(40).default('#F6C445'),
  ownerUid: z.string().default(''),
  createdAt: z.number().finite().default(() => Date.now()),
  cardCount: z.number().int().min(0).optional(),
  concepts: z.array(sharedConceptSchema).default([]),
})

function generateRandomShareCode(): string {
  const chars = SHARE_CODE_ALPHABET
  const out: string[] = []
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(SHARE_CODE_LENGTH)
    crypto.getRandomValues(bytes)
    for (let i = 0; i < SHARE_CODE_LENGTH; i++) {
      out.push(chars[bytes[i] % chars.length])
    }
    return out.join('')
  }
  for (let i = 0; i < SHARE_CODE_LENGTH; i++) {
    out.push(chars[Math.floor(Math.random() * chars.length)])
  }
  return out.join('')
}

/**
 * Extracts and normalizes a 6-character share code from either a raw code
 * (e.g. "pur-74k") or a full share link (e.g. "https://app.example/?deck=PUR74K").
 */
export function normalizeShareCode(rawInput: string): string {
  const trimmed = rawInput.trim()
  if (!trimmed) return ''

  let candidate = trimmed
  if (/^https?:\/\//i.test(trimmed) || trimmed.includes('?deck=')) {
    try {
      const parsed = new URL(
        /^https?:\/\//i.test(trimmed) ? trimmed : `https://purin.local/${trimmed.replace(/^\/+/, '')}`,
      )
      const deckParam = parsed.searchParams.get('deck')
      if (deckParam) {
        candidate = deckParam
      }
    } catch {
      // Fall through to raw cleanup
    }
  }

  return candidate.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
}

function serializeSharedDeckConcepts(concepts: Concept[]): {
  serialized: Array<Record<string, unknown>>
  omittedImages: number
} {
  let omittedImages = 0
  const serialized = concepts.map((concept) => {
    let imageDataUrl = sanitizeImageDataUrl(concept.imageDataUrl)
    if (
      typeof imageDataUrl === 'string' &&
      getUtf8ByteLength(imageDataUrl) > MAX_SHARED_DECK_IMAGE_BYTES
    ) {
      imageDataUrl = undefined
      omittedImages++
    }
    return stripUndefinedFields({
      coreTerm: concept.coreTerm,
      questionPrompt: concept.questionPrompt,
      idealAnswer: concept.idealAnswer,
      imageDataUrl,
      cardFormat: concept.cardFormat,
      orderedItems: concept.orderedItems,
      matchPairs: concept.matchPairs,
      isTrueAnswer: concept.isTrueAnswer,
      clozeSentence: concept.clozeSentence,
      plausibleDistractors: concept.plausibleDistractors,
      remediationNote: concept.remediationNote,
      cognitiveLevel: concept.cognitiveLevel,
      tags: concept.tags,
    })
  })

  // Also ensure the combined document stays safely under Firestore's 1 MB limit
  let estimatedBytes = getUtf8ByteLength(JSON.stringify(serialized))
  if (estimatedBytes > MAX_SHARED_DECK_DOC_BYTES) {
    const indexedWithImages = serialized
      .map((item, idx) => ({
        idx,
        bytes:
          typeof item.imageDataUrl === 'string'
            ? getUtf8ByteLength(item.imageDataUrl)
            : 0,
      }))
      .filter((entry) => entry.bytes > 0)
      .sort((a, b) => b.bytes - a.bytes)

    for (const entry of indexedWithImages) {
      if (estimatedBytes <= MAX_SHARED_DECK_DOC_BYTES) break
      delete serialized[entry.idx].imageDataUrl
      omittedImages++
      estimatedBytes -= entry.bytes
    }
  }

  return { serialized, omittedImages }
}

/**
 * Publishes a read-only snapshot of a local deck to Firestore `sharedDecks/{code}`
 * with a collision-checked 6-character uppercase alphanumeric code.
 */
export async function publishDeckShareCode(
  deckId: string,
): Promise<PublishShareCodeResult> {
  const services = ensureFirebaseServices()
  if (!services) {
    throw new Error(
      'Firebase is not configured yet. Open Backup / Sync to configure or sign in first.',
    )
  }

  const currentUser = services.auth.currentUser
  if (!currentUser) {
    throw new Error(
      'Sign in with Google via Backup / Sync first to publish a deck share code.',
    )
  }

  const deck = await db.decks.get(deckId)
  if (!deck) {
    throw new Error('Could not find that deck to share.')
  }

  const concepts = await db.concepts.where('deckId').equals(deckId).toArray()
  if (concepts.length === 0) {
    throw new Error('Add at least one card before sharing this deck.')
  }
  if (concepts.length > 500) {
    throw new Error(
      'Shared decks support up to 500 cards. Use Local JSON Export for larger decks.',
    )
  }

  const { serialized, omittedImages } = serializeSharedDeckConcepts(concepts)

  // Collision-check candidate codes before writing
  let chosenCode: string | null = null
  for (let attempt = 0; attempt < SHARE_CODE_MAX_ATTEMPTS; attempt++) {
    const candidate = generateRandomShareCode()
    const docRef = doc(services.firestore, 'sharedDecks', candidate)
    const existing = await getDoc(docRef)
    if (!existing.exists()) {
      chosenCode = candidate
      break
    }
  }

  if (!chosenCode) {
    throw new Error('Could not reserve a unique share code. Please try again.')
  }

  const safeTitle = deck.title.trim().slice(0, 160) || 'Shared Deck'
  const payload = {
    code: chosenCode,
    title: safeTitle,
    subjectTag: deck.subjectTag || 'General',
    colorAccent: deck.colorAccent || '#F6C445',
    ownerUid: currentUser.uid,
    createdAt: Date.now(),
    cardCount: serialized.length,
    concepts: serialized,
  }

  await setDoc(doc(services.firestore, 'sharedDecks', chosenCode), payload)

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : ''
  const shareUrl = `${origin}/?deck=${chosenCode}`

  return {
    code: chosenCode,
    shareUrl,
    omittedImages,
  }
}

/**
 * Reads a shared deck snapshot from Firestore `sharedDecks/{code}`.
 * Works for both signed-in and signed-out users when Firestore rules allow
 * public read on `sharedDecks/{code}`.
 */
export async function fetchSharedDeckByCode(
  rawCode: string,
): Promise<SharedDeckSnapshot> {
  const code = normalizeShareCode(rawCode)
  if (code.length !== SHARE_CODE_LENGTH) {
    throw new Error('Enter a valid 6-character deck share code (for example, PUR74K).')
  }

  const services = ensureFirebaseServices()
  if (!services) {
    throw new Error(
      'Cloud deck sharing is not configured on this device yet. Open Backup / Sync to add a Firebase config.',
    )
  }

  const docSnap = await getDoc(doc(services.firestore, 'sharedDecks', code))
  if (!docSnap.exists()) {
    throw new Error(
      `No shared deck found for code "${code}". Check the code and try again.`,
    )
  }

  const parsed = sharedDeckDocSchema.safeParse({
    code,
    ...(docSnap.data() as Record<string, unknown>),
  })
  if (!parsed.success) {
    throw new Error(
      `Shared deck "${code}" is corrupted or uses an unsupported format.`,
    )
  }

  return {
    code: parsed.data.code,
    title: parsed.data.title,
    subjectTag: parsed.data.subjectTag,
    colorAccent: parsed.data.colorAccent,
    ownerUid: parsed.data.ownerUid,
    createdAt: parsed.data.createdAt,
    cardCount: parsed.data.cardCount ?? parsed.data.concepts.length,
    concepts: parsed.data.concepts.map((concept) => ({
      ...concept,
      imageDataUrl: sanitizeImageDataUrl(concept.imageDataUrl),
    })),
  }
}

/**
 * Fetches a shared deck by code from Firestore and clones it into local Dexie
 * with fresh IDs and reset FSRS scheduling (`State.New`, `reps: 0`, `lapses: 0`).
 */
export async function importSharedDeckByCode(
  rawCode: string,
): Promise<ImportSharedDeckResult> {
  const snapshot = await fetchSharedDeckByCode(rawCode)
  const cloned = await cloneSharedDeckToDexie({
    title: snapshot.title,
    subjectTag: snapshot.subjectTag,
    colorAccent: snapshot.colorAccent,
    concepts: snapshot.concepts,
  })
  return {
    ...cloned,
    code: snapshot.code,
  }
}
