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
export {
  getStoragePersistenceStatus,
  requestPersistentStorage,
} from './storagePersist'
export type {
  StoragePersistenceInfo,
  StoragePersistResult,
} from './storagePersist'
export { compressCardImageToDataUrl } from './imageCompressor'
export type {
  CompressedImageResult,
  CompressImageOptions,
} from './imageCompressor'
export { applyTheme, getInitialTheme } from './theme'
export type { ThemeMode } from './theme'
export {
  DEFAULT_QUIZ_SETTINGS,
  getStudyFormatMeta,
  isValidStudyFormat,
  loadQuizSettings,
  sanitizeCardScope,
  sanitizeStudyFormat,
  saveQuizSettings,
  STUDY_FORMATS,
} from './quizSettings'
export type {
  CardScope,
  QuizSettings,
  StudyFormat,
  StudyFormatMeta,
} from './quizSettings'
export { useSheetDragDismiss } from './useSheetDragDismiss'
export type {
  SheetGrabZoneProps,
  UseSheetDragDismissOptions,
  UseSheetDragDismissResult,
} from './useSheetDragDismiss'
export {
  addDeletedConceptTombstone,
  addDeletedDeckTombstone,
  clearLastRedirectAuthError,
  clearPastedFirebaseConfig,
  cloneSharedDeckToDexie,
  completeFirebaseRedirectSignIn,
  deleteConceptFromCloud,
  deleteConceptsFromCloud,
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
  getDeletedConceptTombstoneMap,
  getDeletedDeckTombstoneMap,
  getDeletedDeckTombstones,
  getLastRedirectAuthError,
  getLastSyncState,
  getLastSyncTimestamp,
  importLibraryFromJson,
  importSharedDeckByCode,
  isNativeCapacitorApp,
  isValidFirebaseAuthDomain,
  MAX_FIRESTORE_IMAGE_BYTES,
  MAX_SHARED_DECK_IMAGE_BYTES,
  normalizeShareCode,
  publishDeckShareCode,
  readStoredFirebaseConfig,
  removeConceptTombstoneFromCloud,
  removeDeckTombstoneFromCloud,
  removeDeletedConceptTombstone,
  removeDeletedDeckTombstone,
  sanitizeImageDataUrl,
  savePastedFirebaseConfig,
  signInWithGoogle,
  signOutCloudUser,
  signOutFromFirebase,
  subscribeFirebaseAuth,
  subscribeRedirectAuthError,
  subscribeSyncStatus,
  syncLibraryWithFirestore,
  triggerJsonFileDownload,
  VALID_FIREBASE_AUTH_DOMAIN_RE,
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
