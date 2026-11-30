import { useEffect, useRef, useState } from 'react'
import {
  EXTRACTION_LENSES,
  extractConceptsFromChunk,
  extractConceptsFromImage,
  formatGeminiError,
  hasApiKey,
  runSingleWithRetry,
  type ExtractedConceptDraft,
  type WorkerItemStatus,
} from '../ai'
import { addConceptsBulk, createId, type NewConceptDraft } from '../db/dexie'
import type { Concept, Deck, ExtractionLens } from '../db/schema'
import { parseInitialCloze } from '../engine/clozeHighlighter'
import {
  filterCleanStudyTags,
  isBooleanAnswerText,
  isExamFormatNoiseTag,
} from '../engine/testModes'
import type {
  DocumentSection,
  ParsedDocumentResult,
  SemanticChunk,
} from '../parsers'
import {
  CheckIcon,
  CloseIcon,
  PurinHighlighterIcon,
  PurinSticker,
  QaModeIcon,
  ResetIcon,
  SparklesIcon,
  StudioIcon,
  TrashIcon,
  UploadIcon,
} from '../assets/purin'
import { HighlightNoteEditor } from './HighlightNoteEditor'

type ImportMode = 'verbatim' | 'ai'

const SUPPORTED_UPLOAD_ACCEPT =
  '.pdf,.docx,.pptx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp'

type ParsersModule = typeof import('../parsers')
let parsersModulePromise: Promise<ParsersModule> | null = null

function loadParsersModule(): Promise<ParsersModule> {
  if (!parsersModulePromise) {
    parsersModulePromise = import('../parsers').catch((err) => {
      parsersModulePromise = null
      throw err
    })
  }
  return parsersModulePromise
}

interface StagedCard extends ExtractedConceptDraft {
  stagingId: string
  chunkSectionLabel: string
  chunkId: string
}

interface SectionTaskState {
  id: string
  label: string
  status: WorkerItemStatus
  error?: string
  cardCount: number
  chunk?: SemanticChunk
}

interface FileImportTabProps {
  deck: Deck
  aiKeyConfigured?: boolean
  onOpenAiSettings?: () => void
  onCardsSaved: (created: Concept[]) => void
}

const CLOZE_MARKER_RE = /\{\{c\d+::([^}]+)\}\}/g

function getStagedBlankInfo(card: StagedCard): {
  initialText: string
  wordCount: number
} {
  const ideal = card.idealAnswer.trim()
  const cloze = card.clozeSentence.trim()
  if (cloze && CLOZE_MARKER_RE.test(cloze)) {
    CLOZE_MARKER_RE.lastIndex = 0
    const stripped = cloze.replace(CLOZE_MARKER_RE, '$1').trim()
    if (!ideal || stripped === ideal) {
      const parsed = parseInitialCloze(cloze)
      return {
        initialText: cloze,
        wordCount: parsed.highlightedWordIndices.size,
      }
    }
  }
  CLOZE_MARKER_RE.lastIndex = 0
  return { initialText: card.idealAnswer, wordCount: 0 }
}

const GENERIC_SECTION_LABEL_RE =
  /^(?:reviewer|document|image capture|table data|section\s+\d+|page\s+\d+(?:\s*[-–—]\s*page\s+\d+)?)$/i

function deriveCleanImportTags(card: StagedCard): string[] {
  const fromCardTags = filterCleanStudyTags(card.tags)
    .filter((t) => t.length <= 40)
    .slice(0, 4)
  if (fromCardTags.length > 0) return fromCardTags

  // Fall back to a clean chapter/part label from sectionLabel if present (e.g., "Chapter 5" or "Part 1")
  const labelParts = card.sectionLabel
    .split(/[•|]/)
    .map((part) => part.trim())
    .filter(
      (part) =>
        part.length > 0 &&
        part.length <= 40 &&
        !isExamFormatNoiseTag(part) &&
        !GENERIC_SECTION_LABEL_RE.test(part),
    )

  return filterCleanStudyTags(labelParts).slice(0, 2)
}

function wrapDraftsAsStagedCards(
  taskId: string,
  fallbackSectionLabel: string,
  drafts: ExtractedConceptDraft[],
): StagedCard[] {
  return drafts.map((draft) => ({
    ...draft,
    stagingId: createId('stage'),
    sectionLabel: draft.sectionLabel.trim() || fallbackSectionLabel,
    chunkSectionLabel: fallbackSectionLabel,
    chunkId: taskId,
  }))
}

function buildQueuedTasks(
  doc: ParsedDocumentResult,
  chunkDocumentSections: (
    fileName: string,
    sections: DocumentSection[],
  ) => SemanticChunk[],
): SectionTaskState[] {
  if (doc.imagePayload) {
    return [
      {
        id: 'image_1',
        label: 'Image Capture',
        status: 'queued',
        cardCount: 0,
      },
    ]
  }
  const chunks = chunkDocumentSections(doc.fileName, doc.sections)
  return chunks.map((chunk) => ({
    id: chunk.id,
    label: chunk.sectionLabel,
    status: 'queued',
    cardCount: 0,
    chunk,
  }))
}

export function FileImportTab({
  deck,
  aiKeyConfigured,
  onOpenAiSettings,
  onCardsSaved,
}: FileImportTabProps) {
  const [importMode, setImportMode] = useState<ImportMode>('verbatim')
  const [lens, setLens] = useState<ExtractionLens>('exam_prep')
  const [isDragging, setIsDragging] = useState(false)
  const [parsingFile, setParsingFile] = useState(false)
  const [parseError, setParseError] = useState<string | null>(null)
  const [parsedDoc, setParsedDoc] = useState<ParsedDocumentResult | null>(null)
  const [verbatimMatchCount, setVerbatimMatchCount] = useState(0)
  const [tasks, setTasks] = useState<SectionTaskState[]>([])
  const [stagedCards, setStagedCards] = useState<StagedCard[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [blankingId, setBlankingId] = useState<string | null>(null)
  const [blankClearSignal, setBlankClearSignal] = useState(0)
  const [extracting, setExtracting] = useState(false)
  const [partStartedAt, setPartStartedAt] = useState<number | null>(null)
  const [nowTs, setNowTs] = useState<number>(() => Date.now())
  const [savingAll, setSavingAll] = useState(false)
  const [rateLimitNotice, setRateLimitNotice] = useState<string | null>(null)
  const keyConfigured = aiKeyConfigured ?? hasApiKey()

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    if (!extracting) return
    const timer = window.setInterval(() => {
      setNowTs(Date.now())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [extracting])

  const markPartTimerStart = () => {
    const ts = Date.now()
    setPartStartedAt(ts)
    setNowTs(ts)
  }

  const updateTask = (
    taskId: string,
    updater: (prev: SectionTaskState) => SectionTaskState,
  ) => {
    setTasks((prev) =>
      prev.map((task) => (task.id === taskId ? updater(task) : task)),
    )
  }

  const handleFileSelected = async (file: File) => {
    abortRef.current?.abort()
    setExtracting(false)
    setPartStartedAt(null)
    setParseError(null)
    setRateLimitNotice(null)
    setParsingFile(true)
    setStagedCards([])
    setEditingId(null)
    setBlankingId(null)
    setTasks([])
    setVerbatimMatchCount(0)

    try {
      const parsers = await loadParsersModule()
      const result = await parsers.parseUploadedFile(file)
      setParsedDoc(result)
      setTasks(buildQueuedTasks(result, parsers.chunkDocumentSections))

      if (result.imagePayload) {
        setImportMode('ai')
        setVerbatimMatchCount(0)
        setStagedCards([])
      } else {
        const verbatimDrafts = parsers.parseVerbatimReviewer(result.sections)
        setVerbatimMatchCount(verbatimDrafts.length)
        if (verbatimDrafts.length > 0) {
          setImportMode('verbatim')
          setStagedCards(
            wrapDraftsAsStagedCards('verbatim', 'Reviewer', verbatimDrafts),
          )
        } else {
          setImportMode('ai')
          setStagedCards([])
        }
      }
    } catch (err) {
      setParsedDoc(null)
      setVerbatimMatchCount(0)
      setParseError(
        err instanceof Error ? err.message : 'Could not parse the selected file.',
      )
    } finally {
      setParsingFile(false)
    }
  }

  const handleSwitchImportMode = async (nextMode: ImportMode) => {
    if (nextMode === importMode || extracting) return
    abortRef.current?.abort()
    setImportMode(nextMode)
    setEditingId(null)
    setBlankingId(null)
    setRateLimitNotice(null)
    setParseError(null)

    if (!parsedDoc) return

    try {
      const parsers = await loadParsersModule()
      if (nextMode === 'verbatim') {
        if (parsedDoc.imagePayload) {
          setStagedCards([])
          setVerbatimMatchCount(0)
        } else {
          const verbatimDrafts = parsers.parseVerbatimReviewer(
            parsedDoc.sections,
          )
          setVerbatimMatchCount(verbatimDrafts.length)
          setStagedCards(
            wrapDraftsAsStagedCards('verbatim', 'Reviewer', verbatimDrafts),
          )
        }
      } else {
        setTasks(buildQueuedTasks(parsedDoc, parsers.chunkDocumentSections))
        setStagedCards([])
      }
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : 'Could not load local document parser.',
      )
    }
  }

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    void handleFileSelected(file)
  }

  const appendExtractedCards = (
    taskId: string,
    fallbackSectionLabel: string,
    drafts: ExtractedConceptDraft[],
  ) => {
    const wrapped = wrapDraftsAsStagedCards(taskId, fallbackSectionLabel, drafts)
    setStagedCards((prev) => [
      ...prev.filter((c) => c.chunkId !== taskId),
      ...wrapped,
    ])
    updateTask(taskId, (t) => ({ ...t, cardCount: wrapped.length }))
  }

  const handleStartExtraction = async () => {
    if (!parsedDoc || extracting) return
    if (!hasApiKey()) {
      onOpenAiSettings?.()
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setExtracting(true)
    markPartTimerStart()
    setRateLimitNotice(null)
    setParseError(null)
    setStagedCards([])
    setEditingId(null)
    setBlankingId(null)

    try {
      const parsers = await loadParsersModule()
      if (parsedDoc.imagePayload) {
        const imagePayload = parsedDoc.imagePayload
        const taskId = 'image_1'
        setTasks(buildQueuedTasks(parsedDoc, parsers.chunkDocumentSections))
        await runSingleWithRetry(
          { id: taskId, payload: imagePayload },
          (payload) =>
            extractConceptsFromImage(
              parsedDoc.fileName,
              payload,
              lens,
              controller.signal,
            ),
          {
            signal: controller.signal,
            onStatusChange: (id, status, errorMessage) => {
              if (status === 'processing') markPartTimerStart()
              updateTask(id, (t) => ({ ...t, status, error: errorMessage }))
            },
            onResult: (id, drafts) => {
              appendExtractedCards(id, 'Image Capture', drafts)
            },
            onRateLimitPause: (_id, waitMs) => {
              const sec = Math.max(1, Math.round(waitMs / 1000))
              setRateLimitNotice(
                `Purin needs a quick ${sec}-second breather before reading the image...`,
              )
            },
          },
        )
        return
      }

      const chunks = parsers.chunkDocumentSections(
        parsedDoc.fileName,
        parsedDoc.sections,
      )
      setTasks(
        chunks.map((chunk) => ({
          id: chunk.id,
          label: chunk.sectionLabel,
          status: 'queued',
          cardCount: 0,
          chunk,
        })),
      )

      const accumulatedTerms: string[] = []
      for (const chunk of chunks) {
        if (controller.signal.aborted) break
        const existingTerms =
          chunks.length > 1 && accumulatedTerms.length > 0
            ? [...accumulatedTerms]
            : undefined

        const outcome = await runSingleWithRetry(
          { id: chunk.id, payload: chunk },
          (payload) =>
            extractConceptsFromChunk(
              payload,
              lens,
              existingTerms,
              controller.signal,
            ),
          {
            signal: controller.signal,
            onStatusChange: (id, status, errorMessage) => {
              if (status === 'processing') markPartTimerStart()
              updateTask(id, (t) => ({ ...t, status, error: errorMessage }))
            },
            onResult: (id, drafts) => {
              for (const draft of drafts) {
                const term = draft.coreTerm.trim()
                if (term) accumulatedTerms.push(term)
              }
              appendExtractedCards(id, chunk.sectionLabel, drafts)
            },
            onRateLimitPause: (_id, waitMs) => {
              const sec = Math.max(1, Math.round(waitMs / 1000))
              setRateLimitNotice(
                chunks.length === 1
                  ? `Purin needs a quick ${sec}-second breather before generating your flashcards...`
                  : `Purin needs a quick ${sec}-second breather before reading the next part...`,
              )
            },
          },
        )
        if (!outcome.ok && controller.signal.aborted) {
          break
        }
      }
    } finally {
      setExtracting(false)
      setPartStartedAt(null)
      setRateLimitNotice(null)
    }
  }

  const handleRetryFailedTasks = async () => {
    if (!parsedDoc || extracting) return
    const failed = tasks.filter((t) => t.status === 'error')
    if (failed.length === 0) return
    if (!hasApiKey()) {
      onOpenAiSettings?.()
      return
    }

    const controller = new AbortController()
    abortRef.current = controller
    setExtracting(true)
    markPartTimerStart()
    setRateLimitNotice(null)

    try {
      if (parsedDoc.imagePayload) {
        const imageTask = failed[0]
        await runSingleWithRetry(
          { id: imageTask.id, payload: parsedDoc.imagePayload },
          (payload) =>
            extractConceptsFromImage(
              parsedDoc.fileName,
              payload,
              lens,
              controller.signal,
            ),
          {
            signal: controller.signal,
            onStatusChange: (id, status, errorMessage) => {
              if (status === 'processing') markPartTimerStart()
              updateTask(id, (t) => ({ ...t, status, error: errorMessage }))
            },
            onResult: (id, drafts) => {
              appendExtractedCards(id, imageTask.label, drafts)
            },
            onRateLimitPause: (_id, waitMs) => {
              const sec = Math.max(1, Math.round(waitMs / 1000))
              setRateLimitNotice(
                `Purin needs a quick ${sec}-second breather before retrying...`,
              )
            },
          },
        )
        return
      }

      const failedIds = new Set(failed.map((t) => t.id))
      const accumulatedTerms = stagedCards
        .filter((c) => !failedIds.has(c.chunkId))
        .map((c) => c.coreTerm.trim())
        .filter(Boolean)

      for (const task of failed) {
        if (controller.signal.aborted) break
        if (!task.chunk) continue
        const existingTerms =
          tasks.length > 1 && accumulatedTerms.length > 0
            ? [...accumulatedTerms]
            : undefined

        const outcome = await runSingleWithRetry(
          { id: task.id, payload: task.chunk },
          (chunk) =>
            extractConceptsFromChunk(
              chunk,
              lens,
              existingTerms,
              controller.signal,
            ),
          {
            signal: controller.signal,
            onStatusChange: (id, status, errorMessage) => {
              if (status === 'processing') markPartTimerStart()
              updateTask(id, (t) => ({ ...t, status, error: errorMessage }))
            },
            onResult: (id, drafts) => {
              for (const draft of drafts) {
                const term = draft.coreTerm.trim()
                if (term) accumulatedTerms.push(term)
              }
              appendExtractedCards(id, task.label, drafts)
            },
            onRateLimitPause: (_id, waitMs) => {
              const sec = Math.max(1, Math.round(waitMs / 1000))
              setRateLimitNotice(
                `Purin needs a quick ${sec}-second breather before retrying...`,
              )
            },
          },
        )
        if (!outcome.ok && controller.signal.aborted) {
          break
        }
      }
    } finally {
      setExtracting(false)
      setPartStartedAt(null)
      setRateLimitNotice(null)
    }
  }

  const handleUpdateStagedCard = (
    stagingId: string,
    patch: Partial<
      Pick<
        StagedCard,
        | 'questionPrompt'
        | 'idealAnswer'
        | 'clozeSentence'
        | 'remediationNote'
        | 'isTrueAnswer'
      >
    >,
  ) => {
    setStagedCards((prev) => {
      let changed = false
      const next = prev.map((card) => {
        if (card.stagingId !== stagingId) return card
        const hasDiff = (
          Object.keys(patch) as Array<keyof typeof patch>
        ).some((key) => card[key] !== patch[key])
        if (!hasDiff) return card
        changed = true
        return { ...card, ...patch }
      })
      return changed ? next : prev
    })
  }

  const handleRemoveStagedCard = (stagingId: string) => {
    setStagedCards((prev) => prev.filter((c) => c.stagingId !== stagingId))
    if (editingId === stagingId) setEditingId(null)
    if (blankingId === stagingId) setBlankingId(null)
  }

  const handleSaveApprovedCards = async () => {
    if (!parsedDoc || stagedCards.length === 0 || savingAll) return
    setSavingAll(true)
    try {
      const drafts: NewConceptDraft[] = stagedCards.map((card) => ({
        deckId: deck.id,
        sourceDocHash: parsedDoc.sha256,
        coreTerm: card.coreTerm.trim() || card.questionPrompt.trim().slice(0, 60),
        questionPrompt: card.questionPrompt.trim(),
        idealAnswer: card.idealAnswer.trim(),
        isTrueAnswer: card.isTrueAnswer,
        clozeSentence: card.clozeSentence.trim(),
        plausibleDistractors: card.plausibleDistractors,
        remediationNote: card.remediationNote.trim(),
        cognitiveLevel: card.cognitiveLevel,
        cardFormat: card.cardFormat,
        tags: deriveCleanImportTags(card),
      }))
      const created = await addConceptsBulk(drafts)
      onCardsSaved(created)
      setStagedCards([])
      setEditingId(null)
      setBlankingId(null)
    } finally {
      setSavingAll(false)
    }
  }

  const handleResetFile = () => {
    abortRef.current?.abort()
    setParsedDoc(null)
    setVerbatimMatchCount(0)
    setTasks([])
    setStagedCards([])
    setEditingId(null)
    setBlankingId(null)
    setParseError(null)
    setRateLimitNotice(null)
    setExtracting(false)
    setPartStartedAt(null)
  }

  const isSinglePass = tasks.length === 1
  const completedSections = tasks.filter((t) => t.status === 'done').length
  const processingIndex = tasks.findIndex((t) => t.status === 'processing')
  const activePartNumber =
    processingIndex >= 0
      ? processingIndex + 1
      : Math.min(completedSections + 1, Math.max(1, tasks.length))
  const elapsedSeconds =
    extracting && partStartedAt !== null
      ? Math.max(0, Math.floor((nowTs - partStartedAt) / 1000))
      : 0
  const failedTasks =
    importMode === 'ai'
      ? tasks.filter((t) => t.status === 'error' && t.error)
      : []
  const firstFailedTask = failedTasks[0]
  const firstFailedPartNumber = firstFailedTask
    ? tasks.findIndex((t) => t.id === firstFailedTask.id) + 1
    : 0
  const showStagingDrawer =
    stagedCards.length > 0 ||
    (importMode === 'ai' && (extracting || failedTasks.length > 0))
  const progressPercent =
    tasks.length === 0
      ? 0
      : Math.min(
          100,
          Math.max(
            12,
            Math.round(
              ((completedSections + (processingIndex >= 0 ? 0.5 : 0)) /
                tasks.length) *
                100,
            ),
          ),
        )
  const extractionStatusLabel =
    rateLimitNotice ??
    (tasks.length > 1
      ? `Generating flashcards (Part ${activePartNumber} of ${tasks.length} • ${elapsedSeconds}s)...`
      : `Generating flashcards from your reviewer (${elapsedSeconds}s)...`)

  return (
    <div
      className="card-stationery"
      style={{
        padding: 'var(--space-6)',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-4)',
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={SUPPORTED_UPLOAD_ACCEPT}
        hidden
        onChange={handleInputChange}
      />

      {/* Top Row: Import Title + Compact AI Key Pill */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-2)',
        }}
      >
        <h2
          style={{
            margin: 0,
            fontFamily: 'var(--font-display)',
            fontWeight: 900,
            fontSize: 'var(--text-lg)',
          }}
        >
          Import Any Study File
        </h2>

        <button
          type="button"
          className="ai-key-pill"
          data-connected={keyConfigured ? 'true' : 'false'}
          onClick={() => onOpenAiSettings?.()}
        >
          <SparklesIcon size={14} />
          <span>AI Key</span>
        </button>
      </div>

      {/* Tactile 2-Option Import Mode Switcher */}
      <div>
        <div
          style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 800,
            fontSize: 'var(--text-xs)',
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
            color: 'var(--ink-secondary)',
            marginBottom: 'var(--space-2)',
          }}
        >
          Import Mode
        </div>
        <div
          className="import-mode-grid"
          role="radiogroup"
          aria-label="Import mode"
        >
          <button
            type="button"
            role="radio"
            aria-checked={importMode === 'verbatim'}
            className="import-mode-card"
            data-active={importMode === 'verbatim' ? 'true' : 'false'}
            disabled={extracting}
            onClick={() => void handleSwitchImportMode('verbatim')}
          >
            <div className="import-mode-header">
              <span className="import-mode-title">
                <span className="import-mode-icon" aria-hidden="true">
                  <QaModeIcon size={15} />
                </span>
                <span>Exact Reviewer (Verbatim)</span>
              </span>
              {parsedDoc && !parsedDoc.imagePayload && verbatimMatchCount > 0 && (
                <span
                  className="pill-matcha"
                  style={{ padding: '1px 8px', fontSize: '0.68rem' }}
                >
                  {importMode === 'verbatim' ? stagedCards.length : verbatimMatchCount}{' '}
                  verbatim
                </span>
              )}
            </div>
            <span className="import-mode-desc">
              Word-for-word Q&amp;A &amp; True/False reviewers
            </span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={importMode === 'ai'}
            className="import-mode-card"
            data-active={importMode === 'ai' ? 'true' : 'false'}
            disabled={extracting}
            onClick={() => void handleSwitchImportMode('ai')}
          >
            <div className="import-mode-header">
              <span className="import-mode-title">
                <span className="import-mode-icon" aria-hidden="true">
                  <SparklesIcon size={15} />
                </span>
                <span>Generate from Notes / Slides (AI)</span>
              </span>
            </div>
            <span className="import-mode-desc">
              Generate cards from notes, slides, or photos
            </span>
          </button>
        </div>
      </div>

      {/* Extraction Lens Selector Pills (AI Mode Only) */}
      {importMode === 'ai' && (
        <div>
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 800,
              fontSize: 'var(--text-xs)',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              color: 'var(--ink-secondary)',
              marginBottom: 'var(--space-2)',
            }}
          >
            Extraction Lens
          </div>
          <div
            className="lens-pill-grid"
            role="radiogroup"
            aria-label="Extraction lens"
          >
            {EXTRACTION_LENSES.map((option) => {
              const active = lens === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className="lens-pill"
                  data-active={active ? 'true' : 'false'}
                  disabled={extracting}
                  onClick={() => setLens(option.id)}
                >
                  <span className="lens-pill-title">{option.label}</span>
                  <span className="lens-pill-desc">{option.description}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Warm Custard Notice Banner when in AI Mode and no API key is configured */}
      {importMode === 'ai' && !keyConfigured && (
        <div className="ai-key-notice-banner" role="note">
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              minWidth: 0,
            }}
          >
            <span
              style={{
                flexShrink: 0,
                marginTop: '2px',
                color: 'var(--ink-primary)',
              }}
            >
              <SparklesIcon size={16} />
            </span>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontWeight: 900,
                  fontSize: 'var(--text-sm)',
                  color: 'var(--ink-primary)',
                }}
              >
                Connect your free Google AI Studio key
              </div>
              <div
                style={{
                  fontSize: 'var(--text-xs)',
                  color: 'var(--ink-secondary)',
                  marginTop: '2px',
                  lineHeight: 1.4,
                }}
              >
                Add a free Google AI Studio key to generate cards from notes or
                slides.
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn-pudding"
            style={{
              minHeight: '36px',
              padding: '0 var(--space-3)',
              fontSize: 'var(--text-xs)',
              flexShrink: 0,
            }}
            onClick={() => onOpenAiSettings?.()}
          >
            <span>Add AI Key</span>
          </button>
        </div>
      )}

      {/* File Dropzone or Loaded File Summary */}
      {!parsedDoc ? (
        <div
          role="button"
          tabIndex={0}
          className="image-dropzone file-dropzone"
          data-dragging={isDragging ? 'true' : 'false'}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              fileInputRef.current?.click()
            }
          }}
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setIsDragging(false)
            const file = e.dataTransfer.files?.[0]
            if (file) void handleFileSelected(file)
          }}
        >
          <span className="dropzone-icon-badge" aria-hidden="true">
            <UploadIcon size={24} />
          </span>
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 900,
              fontSize: 'var(--text-base)',
              color: 'var(--ink-primary)',
            }}
          >
            {parsingFile
              ? 'Reading file...'
              : 'Drop a file or tap to browse'}
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}>
            PDF · DOCX · PPTX · TXT · Image
          </div>
        </div>
      ) : (
        <div
          className="surface-panel"
          style={{
            padding: 'var(--space-4)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-3)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 'var(--space-3)',
            }}
          >
            <div style={{ display: 'flex', gap: 'var(--space-3)', minWidth: 0 }}>
              {parsedDoc.imagePayload && (
                <img
                  src={parsedDoc.imagePayload.dataUrl}
                  alt={parsedDoc.fileName}
                  className="image-upload-thumb"
                />
              )}
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontWeight: 900,
                    fontSize: 'var(--text-base)',
                    wordBreak: 'break-word',
                  }}
                >
                  {parsedDoc.fileName}
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '6px',
                    marginTop: '6px',
                  }}
                >
                  <span className="pill-caramel">
                    {parsedDoc.imagePayload
                      ? `Image (${parsedDoc.imagePayload.width}×${parsedDoc.imagePayload.height})`
                      : importMode === 'verbatim'
                        ? `${parsedDoc.sections.length} ${parsedDoc.sections.length === 1 ? 'section' : 'sections'} • Offline Verbatim`
                        : isSinglePass
                          ? `${parsedDoc.sections.length} ${parsedDoc.sections.length === 1 ? 'section' : 'sections'} → Single-pass`
                          : `${parsedDoc.sections.length} ${parsedDoc.sections.length === 1 ? 'section' : 'sections'} → ${tasks.length} parts`}
                  </span>
                  {importMode === 'verbatim' && stagedCards.length > 0 && (
                    <span className="pill-matcha">
                      <CheckIcon size={12} />
                      <span>
                        {stagedCards.length} verbatim{' '}
                        {stagedCards.length === 1 ? 'card' : 'cards'} ready
                      </span>
                    </span>
                  )}
                  {parsedDoc.fromCache && (
                    <span className="pill-matcha">
                      <CheckIcon size={12} />
                      <span>Loaded from cache</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="btn-icon--ghost"
              style={{ width: '34px', height: '34px', minWidth: '34px' }}
              aria-label="Choose a different file"
              title="Choose a different file"
              onClick={handleResetFile}
            >
              <CloseIcon size={15} />
            </button>
          </div>

          {importMode === 'verbatim' ? (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 'var(--space-2)',
              }}
            >
              {parsedDoc.imagePayload ? (
                <>
                  <span
                    style={{
                      fontSize: 'var(--text-xs)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    Photos &amp; screenshots require AI mode to read text and
                    diagrams.
                  </span>
                  <button
                    type="button"
                    className="btn-pudding"
                    style={{ minHeight: '38px', padding: '0 var(--space-3)' }}
                    onClick={() => void handleSwitchImportMode('ai')}
                  >
                    <SparklesIcon size={14} />
                    <span>Switch to AI Mode</span>
                  </button>
                </>
              ) : verbatimMatchCount > 0 ? (
                <span
                  style={{
                    fontSize: 'var(--text-xs)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  Extracted word-for-word. Review or edit cards below before
                  saving.
                </span>
              ) : (
                <>
                  <span
                    style={{
                      fontSize: 'var(--text-xs)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    No numbered Q&amp;A, True/False, or Matching blocks were
                    detected. Use AI mode for raw lecture notes or slides.
                  </span>
                  <button
                    type="button"
                    className="btn-pudding"
                    style={{ minHeight: '38px', padding: '0 var(--space-3)' }}
                    onClick={() => void handleSwitchImportMode('ai')}
                  >
                    <SparklesIcon size={14} />
                    <span>Switch to AI Mode</span>
                  </button>
                </>
              )}
            </div>
          ) : (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 'var(--space-2)',
              }}
            >
              {extracting ? (
                <span
                  className="pill-sky"
                  style={{ whiteSpace: 'normal', borderRadius: 'var(--radius-md)' }}
                >
                  <SparklesIcon size={13} />
                  <span>{extractionStatusLabel}</span>
                </span>
              ) : (
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-secondary)' }}>
                  {keyConfigured
                    ? 'Ready to generate cards.'
                    : 'Add your free Google AI Studio key to extract cards.'}
                </span>
              )}

              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                {extracting && (
                  <button
                    type="button"
                    className="btn-stationery"
                    style={{ minHeight: '40px', padding: '0 var(--space-3)' }}
                    onClick={() => abortRef.current?.abort()}
                  >
                    Stop
                  </button>
                )}
                <button
                  type="button"
                  className="btn-pudding"
                  style={{ minHeight: '42px', padding: '0 var(--space-4)' }}
                  disabled={extracting}
                  onClick={() => void handleStartExtraction()}
                >
                  <SparklesIcon size={15} />
                  <span>
                    {extracting
                      ? 'Extracting...'
                      : stagedCards.length > 0
                        ? 'Re-Extract Cards'
                        : 'Extract Cards'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {parseError && (
        <div
          className="pill-apricot"
          style={{
            whiteSpace: 'normal',
            borderRadius: 'var(--radius-md)',
            padding: 'var(--space-3)',
            fontFamily: 'var(--font-body)',
            fontWeight: 600,
          }}
          role="alert"
        >
          {parseError}
        </div>
      )}

      {/* Unified Staging Drawer (Verbatim & AI Modes) */}
      {showStagingDrawer && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-3)',
            paddingTop: 'var(--space-2)',
            borderTop: '1.5px dashed var(--border-caramel)',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 'var(--space-2)',
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <h3
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 900,
                  fontSize: 'var(--text-base)',
                }}
              >
                Staging Drawer
              </h3>
              {stagedCards.length > 0 && (
                <span className="pill-matcha">
                  {stagedCards.length}{' '}
                  {importMode === 'verbatim' ? 'verbatim ' : ''}
                  {stagedCards.length === 1 ? 'card' : 'cards'} ready
                </span>
              )}
            </div>

            {stagedCards.length > 0 && (
              <button
                type="button"
                className="btn-pudding"
                style={{ minHeight: '42px', padding: '0 var(--space-4)' }}
                disabled={savingAll || extracting}
                onClick={() => void handleSaveApprovedCards()}
              >
                <CheckIcon size={17} />
                <span>
                  {savingAll
                    ? 'Saving...'
                    : `Save ${stagedCards.length} ${stagedCards.length === 1 ? 'Card' : 'Cards'} to Deck`}
                </span>
              </button>
            )}
          </div>

          {/* Unified Extraction Progress Bar (AI Mode) */}
          {importMode === 'ai' && extracting && (
            <div
              className="surface-panel anim-pop-in"
              style={{
                padding: 'var(--space-4)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-3)',
              }}
              role="status"
              aria-live="polite"
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--space-3)',
                }}
              >
                <PurinSticker
                  name="quiz-loading"
                  size={60}
                  animation="megaphone"
                  decorative
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontWeight: 900,
                      fontSize: 'var(--text-sm)',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    {extractionStatusLabel}
                  </div>
                  <div
                    style={{
                      marginTop: '2px',
                      fontSize: 'var(--text-xs)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    {tasks.length > 1
                      ? stagedCards.length > 0
                        ? `${stagedCards.length} cards ready — reading Part ${activePartNumber} of ${tasks.length}.`
                        : `Reading Part ${activePartNumber} of ${tasks.length}...`
                      : 'Reading your file...'}
                  </div>
                </div>
              </div>

              <div
                className="stability-track"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPercent}
                aria-label={extractionStatusLabel}
              >
                <div
                  className="stability-fill"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* Unified Inline Error Banner + Retry Button (AI Mode) */}
          {importMode === 'ai' &&
            !extracting &&
            firstFailedTask &&
            firstFailedTask.error && (
              <div
                className="pill-apricot"
                style={{
                  whiteSpace: 'normal',
                  borderRadius: 'var(--radius-md)',
                  padding: 'var(--space-3)',
                  fontFamily: 'var(--font-body)',
                  fontWeight: 600,
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 'var(--space-2)',
                }}
                role="alert"
              >
                <span style={{ flex: '1 1 220px' }}>
                  {tasks.length > 1
                    ? `Part ${firstFailedPartNumber} of ${tasks.length}: ${formatGeminiError(firstFailedTask.error)}`
                    : formatGeminiError(firstFailedTask.error)}
                </span>
                <button
                  type="button"
                  className="btn-stationery"
                  style={{
                    minHeight: '34px',
                    padding: '0 var(--space-3)',
                    fontSize: 'var(--text-xs)',
                    flexShrink: 0,
                  }}
                  onClick={() => void handleRetryFailedTasks()}
                >
                  <ResetIcon size={13} />
                  <span>Retry</span>
                </button>
              </div>
            )}

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-2)',
            }}
          >
            {stagedCards.map((card) => {
              const isEditing = editingId === card.stagingId
              const isTrueFalse = card.cardFormat === 'true_false'
              const isBooleanCard =
                isTrueFalse || isBooleanAnswerText(card.idealAnswer)
              const isBlanking = !isBooleanCard && blankingId === card.stagingId
              const blankInfo = !isBooleanCard
                ? getStagedBlankInfo(card)
                : { initialText: card.idealAnswer, wordCount: 0 }
              return (
                <article
                  key={card.stagingId}
                  className="staging-card anim-pop-in"
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 'var(--space-2)',
                      marginBottom: 'var(--space-2)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <span
                        className="pill-caramel"
                        style={{ padding: '1px 8px', fontSize: '0.68rem' }}
                      >
                        {card.sectionLabel || card.chunkSectionLabel}
                      </span>
                      {isTrueFalse ? (
                        <span
                          className={
                            card.isTrueAnswer === false
                              ? 'pill-apricot'
                              : 'pill-matcha'
                          }
                          style={{ padding: '1px 8px', fontSize: '0.68rem' }}
                        >
                          True / False • {card.isTrueAnswer === false ? 'False' : 'True'}
                        </span>
                      ) : (
                        <span
                          className="pill-sky"
                          style={{ padding: '1px 8px', fontSize: '0.68rem' }}
                        >
                          {importMode === 'verbatim'
                            ? 'Verbatim Q&A'
                            : card.cognitiveLevel}
                        </span>
                      )}
                      {!isBooleanCard && blankInfo.wordCount > 0 && (
                        <span
                          className="pill-cloze"
                          style={{
                            padding: '1px 8px',
                            fontSize: '0.68rem',
                            margin: 0,
                          }}
                        >
                          {blankInfo.wordCount}{' '}
                          {blankInfo.wordCount === 1 ? 'blank' : 'blanks'}
                        </span>
                      )}
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                        flexShrink: 0,
                      }}
                    >
                      {!isBooleanCard && card.idealAnswer.trim().length > 0 && (
                        <button
                          type="button"
                          className="btn-ghost staging-blank-btn"
                          data-active={isBlanking ? 'true' : 'false'}
                          onClick={() => {
                            if (isBlanking) {
                              setBlankingId(null)
                            } else {
                              if (isEditing) setEditingId(null)
                              setBlankingId(card.stagingId)
                            }
                          }}
                        >
                          <PurinHighlighterIcon size={13} />
                          <span>{isBlanking ? 'Done' : 'Blank Words'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-icon--ghost"
                        style={{ width: '30px', height: '30px', minWidth: '30px' }}
                        aria-label={isEditing ? 'Done editing card' : 'Edit staged card'}
                        title={isEditing ? 'Done editing' : 'Edit staged card'}
                        onClick={() => {
                          if (!isEditing && blankingId === card.stagingId) {
                            setBlankingId(null)
                          }
                          setEditingId((prev) =>
                            prev === card.stagingId ? null : card.stagingId,
                          )
                        }}
                      >
                        {isEditing ? <CheckIcon size={14} /> : <StudioIcon size={14} />}
                      </button>
                      <button
                        type="button"
                        className="btn-icon--ghost"
                        style={{ width: '30px', height: '30px', minWidth: '30px' }}
                        aria-label="Remove staged card"
                        title="Remove card"
                        onClick={() => handleRemoveStagedCard(card.stagingId)}
                      >
                        <TrashIcon size={14} />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 'var(--space-2)',
                      }}
                    >
                      <textarea
                        className="textarea-stationery"
                        style={{ minHeight: '60px', fontSize: 'var(--text-sm)' }}
                        value={card.questionPrompt}
                        onChange={(e) =>
                          handleUpdateStagedCard(card.stagingId, {
                            questionPrompt: e.target.value,
                          })
                        }
                        aria-label={isTrueFalse ? 'Statement' : 'Question'}
                      />
                      {isTrueFalse ? (
                        <div className="tf-toggle-grid">
                          <button
                            type="button"
                            className="tf-toggle-pill"
                            style={{ minHeight: '40px', fontSize: 'var(--text-sm)' }}
                            data-value="true"
                            data-selected={
                              card.isTrueAnswer !== false ? 'true' : 'false'
                            }
                            onClick={() =>
                              handleUpdateStagedCard(card.stagingId, {
                                isTrueAnswer: true,
                                idealAnswer: 'True',
                              })
                            }
                          >
                            True
                          </button>
                          <button
                            type="button"
                            className="tf-toggle-pill"
                            style={{ minHeight: '40px', fontSize: 'var(--text-sm)' }}
                            data-value="false"
                            data-selected={
                              card.isTrueAnswer === false ? 'true' : 'false'
                            }
                            onClick={() =>
                              handleUpdateStagedCard(card.stagingId, {
                                isTrueAnswer: false,
                                idealAnswer: 'False',
                              })
                            }
                          >
                            False
                          </button>
                        </div>
                      ) : (
                        <textarea
                          className="textarea-stationery"
                          style={{ minHeight: '60px', fontSize: 'var(--text-sm)' }}
                          value={card.idealAnswer}
                          onChange={(e) =>
                            handleUpdateStagedCard(card.stagingId, {
                              idealAnswer: e.target.value,
                              clozeSentence: '',
                            })
                          }
                          aria-label="Answer"
                        />
                      )}
                      <input
                        type="text"
                        className="input-stationery"
                        style={{ fontSize: 'var(--text-xs)' }}
                        value={card.remediationNote}
                        onChange={(e) =>
                          handleUpdateStagedCard(card.stagingId, {
                            remediationNote: e.target.value,
                          })
                        }
                        placeholder="Pudding Break hint..."
                        aria-label="Pudding Break remediation note"
                      />
                    </div>
                  ) : (
                    <>
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: 'var(--text-sm)',
                          color: 'var(--ink-primary)',
                          lineHeight: 'var(--leading-snug)',
                        }}
                      >
                        {card.questionPrompt}
                      </div>
                      {isBlanking ? (
                        <div className="staging-blank-editor">
                          <div className="staging-blank-meta">
                            <span
                              className="highlighter-header-label"
                              data-active={
                                blankInfo.wordCount > 0 ? 'true' : 'false'
                              }
                            >
                              {blankInfo.wordCount > 0 ? (
                                `${blankInfo.wordCount} ${
                                  blankInfo.wordCount === 1 ? 'slot' : 'slots'
                                } blanked`
                              ) : (
                                <>
                                  <span className="desktop-only-hint">
                                    Drag or tap words to blank
                                  </span>
                                  <span className="touch-only-hint">
                                    Slide finger across words to blank
                                  </span>
                                </>
                              )}
                            </span>
                            {blankInfo.wordCount > 0 && (
                              <button
                                type="button"
                                className="btn-ghost highlighter-clear-btn"
                                onClick={() => {
                                  setBlankClearSignal((s) => s + 1)
                                  handleUpdateStagedCard(card.stagingId, {
                                    clozeSentence: '',
                                  })
                                }}
                              >
                                Clear
                              </button>
                            )}
                          </div>
                          <HighlightNoteEditor
                            key={`staging_blank_${card.stagingId}`}
                            mode="answer"
                            externalAnswerHeader
                            canvasOnly
                            clearHighlightsSignal={blankClearSignal}
                            initialText={blankInfo.initialText}
                            onClozeChange={(output) =>
                              handleUpdateStagedCard(card.stagingId, {
                                clozeSentence:
                                  output.phrases.length > 0
                                    ? output.clozeSentence
                                    : '',
                              })
                            }
                          />
                        </div>
                      ) : (
                        <div
                          style={{
                            marginTop: '4px',
                            fontSize: 'var(--text-xs)',
                            color: 'var(--ink-secondary)',
                            lineHeight: 'var(--leading-snug)',
                          }}
                        >
                          {card.idealAnswer}
                        </div>
                      )}
                      {card.remediationNote && (
                        <div
                          style={{
                            marginTop: '6px',
                            fontSize: '0.72rem',
                            color: 'var(--state-apricot)',
                            lineHeight: 'var(--leading-snug)',
                          }}
                        >
                          Hint: {card.remediationNote}
                        </div>
                      )}
                    </>
                  )}
                </article>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
