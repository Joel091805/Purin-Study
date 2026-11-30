export {
  isAudioMuted,
  setAudioMuted,
  toggleAudioMuted,
  playPaperFlip,
  playStreakChime,
  playPuddingBreakTap,
  playIntroChime,
} from './audio'
export { triggerHaptic } from './haptics'
export type { HapticKind } from './haptics'
export { requestPersistentStorage } from './storagePersist'
export type { StoragePersistResult } from './storagePersist'
export { applyTheme, getInitialTheme } from './theme'
export type { ThemeMode } from './theme'
export {
  DEFAULT_QUIZ_SETTINGS,
  loadQuizSettings,
  saveQuizSettings,
} from './quizSettings'
export type {
  CardScope,
  QuestionStylePreference,
  QuizSettings,
} from './quizSettings'
export {
  addDeletedDeckTombstone,
  clearLastRedirectAuthError,
  clearPastedFirebaseConfig,
  cloneSharedDeckToDexie,
  completeFirebaseRedirectSignIn,
  deleteDeckFromCloud,
  downloadDeckBackup,
  downloadFullLibraryBackup,
  exportDeckToJson,
  exportFullLibraryToJson,
  fetchSharedDeckByCode,
  FIREBASE_CONFIG_STORAGE_KEY,
  FIREBASE_LAST_SYNC_KEY,
  formatFirebaseSyncError,
  getActiveFirebaseConfigInfo,
  getCurrentCloudUser,
  getDeletedDeckTombstones,
  getLastRedirectAuthError,
  getLastSyncState,
  getLastSyncTimestamp,
  importLibraryFromJson,
  importSharedDeckByCode,
  isNativeCapacitorApp,
  MAX_FIRESTORE_IMAGE_BYTES,
  MAX_SHARED_DECK_IMAGE_BYTES,
  normalizeShareCode,
  publishDeckShareCode,
  readStoredFirebaseConfig,
  removeDeletedDeckTombstone,
  savePastedFirebaseConfig,
  signInWithGoogle,
  signOutCloudUser,
  signOutFromFirebase,
  subscribeFirebaseAuth,
  subscribeRedirectAuthError,
  subscribeSyncStatus,
  syncLibraryWithFirestore,
  triggerJsonFileDownload,
} from './backupSync'
export type {
  CloneSharedDeckResult,
  CloudSyncState,
  CloudSyncStatus,
  CloudSyncSummary,
  CloudUserSummary,
  ExportJsonResult,
  FirebaseConfigSummary,
  GoogleSignInResult,
  ImportLibraryResult,
  ImportSharedDeckResult,
  PublishShareCodeResult,
  SharedDeckSnapshot,
} from './backupSync'
