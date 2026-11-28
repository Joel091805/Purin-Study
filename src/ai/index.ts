export {
  API_KEY_STORAGE_KEY,
  AVAILABLE_MODELS_STORAGE_KEY,
  clearApiKey,
  createGeminiClient,
  executeWithFreeTierModel,
  formatGeminiError,
  FREE_TIER_MODELS,
  getCachedAvailableModels,
  getDailyRpdUsage,
  getLocalDateKey,
  getStoredApiKey,
  hasApiKey,
  incrementRpdUsage,
  PER_ATTEMPT_TIMEOUT_MS,
  resolveCandidateModels,
  RPD_STORAGE_KEY,
  saveApiKey,
  validateGeminiApiKey,
  type CachedAvailableModels,
  type DailyRpdUsage,
  type ExecuteModelOptions,
  type FreeTierModel,
  type FreeTierModelMeta,
} from './modelRouter'

export {
  CONCURRENCY,
  isRateLimitError,
  runSingleWithRetry,
  runWorkerPool,
  type WorkerItemStatus,
  type WorkerPoolCallbacks,
  type WorkerPoolItem,
  type WorkerPoolOptions,
} from './workerPool'

export {
  EXTRACTION_LENSES,
  extractConceptsFromChunk,
  extractConceptsFromImage,
  type ExtractedConceptDraft,
  type ExtractionLensMeta,
} from './conceptExtractor'

export { enrichManualCard, type CardEnrichmentResult } from './cardEnricher'

export {
  gradeFeynmanTeachBack,
  pickRelatedDeckConcepts,
  type FeynmanGradeInput,
  type FeynmanGradeResult,
} from './feynmanGrader'

export {
  BOSS_ROUND_MAX_QUESTIONS,
  BOSS_ROUND_MIN_LIBRARY_CARDS,
  buildOfflineBossRoundQuestions,
  countWeakSpotConcepts,
  generateBossRound,
  selectBossRoundConcepts,
  type BossRoundGenerationResult,
  type BossRoundQuestion,
} from './bossRoundGenerator'
