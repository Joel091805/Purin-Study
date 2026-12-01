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
  redactSensitiveSecrets,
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

export {
  countSavedSmartDistractors,
  enrichDeckDistractorsBatch,
  enrichManualCard,
  explainConceptInline,
  type BatchDistractorProgress,
  type CardEnrichmentResult,
  type EnrichDeckDistractorsOptions,
  type EnrichDeckDistractorsResult,
  type ExplainConceptInlineInput,
} from './cardEnricher'

export {
  buildFallbackFeynmanPrompt,
  buildFeynmanTopicClusters,
  FeynmanGradeSchema,
  generateFeynmanPrompt,
  gradeFeynmanTeachBack,
  pickRelatedDeckConcepts,
  prioritizeConceptualConcepts,
  reconstructConceptStatement,
  type FeynmanGradeInput,
  type FeynmanGradeResult,
  type FeynmanTargetMode,
  type FeynmanTopicCluster,
  type GenerateFeynmanPromptInput,
} from './feynmanGrader'
