import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { enrichManualCard, formatGeminiError, hasApiKey } from '../ai'
import type { CardFormat, Concept } from '../db/schema'
import {
  buildProgressiveAnswerPlan,
  CARD_FORMATS,
  getCardFormatMeta,
} from '../engine/testModes'
import {
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  ImageIcon,
  PlusIcon,
  PurinHighlighterIcon,
  SparklesIcon,
  TrashIcon,
} from '../assets/purin'
import {
  applyTextareaRangeToCloze,
  buildHighlightedPhrases,
  parseInitialCloze,
  tokenizeHighlightText,
  type SingleCardClozeOutput,
} from '../engine/clozeHighlighter'
import { HighlightNoteEditor } from './HighlightNoteEditor'
import { MobileSheetPortal } from './Portal'
import { compressCardImageToDataUrl, useSheetDragDismiss } from '../platform'

export interface PolymorphicCardValues {
  coreTerm: string
  questionPrompt: string
  idealAnswer: string
  imageDataUrl?: string
  cardFormat: CardFormat
  clozeSentence: string
  plausibleDistractors: string[]
  orderedItems?: string[]
  matchPairs?: Array<{ left: string; right: string }>
  isTrueAnswer?: boolean
  remediationNote?: string
}

export interface PolymorphicCardDraft {
  cardFormat: CardFormat
  questionPrompt: string
  idealAnswer: string
  clozeSentence: string
  imageDataUrl?: string
  plausibleDistractors?: string[]
  orderedItems?: string[]
  matchPairs?: Array<{ left: string; right: string }>
  isTrueAnswer?: boolean
  remediationNote?: string
}

interface PolymorphicCardFormProps {
  initialConcept?: Concept
  initialDraft?: PolymorphicCardDraft
  initialFormat?: CardFormat
  autoFocusQuestion?: boolean
  spacious?: boolean
  submitLabel: string
  submitIcon?: 'plus' | 'check'
  resetAfterSubmit?: boolean
  onSubmit: (values: PolymorphicCardValues) => Promise<void> | void
  onDraftChange?: (draft: PolymorphicCardDraft) => void
  onFormatChange?: (format: CardFormat) => void
  onOpenAiSettings?: () => void
  onCancel?: () => void
}

type InitialCardSeed = Partial<
  Pick<
    PolymorphicCardDraft,
    | 'cardFormat'
    | 'questionPrompt'
    | 'idealAnswer'
    | 'clozeSentence'
    | 'imageDataUrl'
    | 'plausibleDistractors'
    | 'orderedItems'
    | 'matchPairs'
    | 'isTrueAnswer'
    | 'remediationNote'
  >
>

function getInitialDistractors(seed?: InitialCardSeed): string[] {
  if (seed?.plausibleDistractors && seed.plausibleDistractors.length > 0) {
    const filled = [...seed.plausibleDistractors]
    while (filled.length < 3) filled.push('')
    return filled
  }
  return ['', '', '']
}

function getInitialOrderedItems(seed?: InitialCardSeed): string[] {
  if (seed?.orderedItems && seed.orderedItems.length >= 2) {
    return [...seed.orderedItems]
  }
  return ['', '', '']
}

function getInitialMatchPairs(
  seed?: InitialCardSeed,
): Array<{ left: string; right: string }> {
  if (seed?.matchPairs && seed.matchPairs.length >= 2) {
    return seed.matchPairs.map((p) => ({ left: p.left, right: p.right }))
  }
  return [
    { left: '', right: '' },
    { left: '', right: '' },
    { left: '', right: '' },
  ]
}

const CLOZE_MARKER_REGEX = /\{\{c\d+::([^}]+)\}\}/g

function getInitialQaAnswerState(seed?: InitialCardSeed): {
  initialText: string
  output: SingleCardClozeOutput
} {
  if (!seed) {
    return {
      initialText: '',
      output: { rawText: '', clozeSentence: '', phrases: [] },
    }
  }
  const ideal = (seed.idealAnswer ?? '').trim()
  const cloze = (seed.clozeSentence ?? '').trim()
  if (cloze) {
    const phrases: string[] = []
    for (const match of cloze.matchAll(CLOZE_MARKER_REGEX)) {
      const phrase = match[1]?.trim()
      if (phrase) phrases.push(phrase)
    }
    const stripped = cloze.replace(CLOZE_MARKER_REGEX, '$1').trim()
    if (phrases.length > 0 && (!ideal || stripped === ideal)) {
      return {
        initialText: cloze,
        output: {
          rawText: ideal || stripped,
          clozeSentence: cloze,
          phrases,
        },
      }
    }
  }
  return {
    initialText: ideal,
    output: { rawText: ideal, clozeSentence: '', phrases: [] },
  }
}

function getInitialClozeState(seed?: InitialCardSeed): {
  rawText: string
  output: SingleCardClozeOutput
} {
  if (!seed) {
    return {
      rawText: '',
      output: { rawText: '', clozeSentence: '', phrases: [], wordCount: 0 },
    }
  }
  const source = (seed.clozeSentence || seed.idealAnswer || '').trim()
  if (!source) {
    return {
      rawText: '',
      output: { rawText: '', clozeSentence: '', phrases: [], wordCount: 0 },
    }
  }
  const parsed = parseInitialCloze(source)
  const tokens = tokenizeHighlightText(parsed.rawText)
  const phrases = buildHighlightedPhrases(
    parsed.rawText,
    tokens,
    parsed.highlightedWordIndices,
  )
  return {
    rawText: parsed.rawText,
    output: {
      rawText: parsed.rawText.trim(),
      clozeSentence: phrases.length > 0 ? source : '',
      phrases: phrases.map((p) => p.phrase),
      wordCount: parsed.highlightedWordIndices.size,
    },
  }
}

export function PolymorphicCardForm({
  initialConcept,
  initialDraft,
  initialFormat,
  autoFocusQuestion = true,
  spacious = false,
  submitLabel,
  submitIcon = 'plus',
  resetAfterSubmit = false,
  onSubmit,
  onDraftChange,
  onFormatChange,
  onOpenAiSettings,
  onCancel,
}: PolymorphicCardFormProps) {
  const initialSeed: InitialCardSeed | undefined = initialConcept ?? initialDraft
  const [cardFormat, setCardFormat] = useState<CardFormat>(
    initialSeed?.cardFormat ?? initialFormat ?? 'qa',
  )
  const [formatMenuOpen, setFormatMenuOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [isDraggingImage, setIsDraggingImage] = useState(false)
  const [enriching, setEnriching] = useState(false)
  const [enrichFeedback, setEnrichFeedback] = useState<{
    tone: 'matcha' | 'apricot'
    message: string
  } | null>(null)
  const [enrichedRemediationNote, setEnrichedRemediationNote] = useState<
    string | undefined
  >(initialSeed?.remediationNote)
  const [enrichedClozeSentence, setEnrichedClozeSentence] = useState<string>(
    initialSeed?.clozeSentence ?? '',
  )

  // Shared & format-specific fields
  const [questionPrompt, setQuestionPrompt] = useState(
    initialSeed?.questionPrompt ?? '',
  )
  const [idealAnswer, setIdealAnswer] = useState(
    initialSeed?.idealAnswer ?? '',
  )
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(
    initialSeed?.imageDataUrl,
  )
  const [imageFeedback, setImageFeedback] = useState<{
    tone: 'info' | 'error'
    message: string
  } | null>(null)
  const [distractors, setDistractors] = useState<string[]>(() =>
    getInitialDistractors(initialSeed),
  )
  const [orderedItems, setOrderedItems] = useState<string[]>(() =>
    getInitialOrderedItems(initialSeed),
  )
  const [matchPairs, setMatchPairs] = useState<
    Array<{ left: string; right: string }>
  >(() => getInitialMatchPairs(initialSeed))
  const [isTrueAnswer, setIsTrueAnswer] = useState<boolean>(
    initialSeed?.isTrueAnswer ?? true,
  )
  const [clozeRawText, setClozeRawText] = useState<string>(
    () => getInitialClozeState(initialSeed).rawText,
  )
  const [clozeEditorKey, setClozeEditorKey] = useState(0)
  const [clozeClearHighlightsSignal, setClozeClearHighlightsSignal] =
    useState(0)
  const [clozeOutput, setClozeOutput] = useState<SingleCardClozeOutput>(
    () => getInitialClozeState(initialSeed).output,
  )
  const [isHighlightingCloze, setIsHighlightingCloze] = useState<boolean>(
    () => getInitialClozeState(initialSeed).output.phrases.length > 0,
  )
  const clozeTextareaRef = useRef<HTMLTextAreaElement | null>(null)

  const [qaAnswerEditorKey, setQaAnswerEditorKey] = useState(0)
  const [qaClearHighlightsSignal, setQaClearHighlightsSignal] = useState(0)
  const [qaAnswerOutput, setQaAnswerOutput] = useState<SingleCardClozeOutput>(
    () => getInitialQaAnswerState(initialSeed).output,
  )
  const [isHighlightingAnswer, setIsHighlightingAnswer] = useState<boolean>(
    () => getInitialQaAnswerState(initialSeed).output.phrases.length > 0,
  )
  const answerTextareaRef = useRef<HTMLTextAreaElement | null>(null)

  const clozeHighlightedWordCount = useMemo(() => {
    if (typeof clozeOutput.wordCount === 'number') {
      return clozeOutput.wordCount
    }
    return clozeOutput.phrases.reduce(
      (sum, phrase) => sum + phrase.trim().split(/\s+/).filter(Boolean).length,
      0,
    )
  }, [clozeOutput.phrases, clozeOutput.wordCount])

  const clozeStudyPreviewPlan = useMemo(() => {
    if (
      clozeHighlightedWordCount === 0 ||
      !clozeOutput.clozeSentence.trim()
    ) {
      return { enabled: false, tokens: [] }
    }
    const previewStub = {
      id: 'preview_cloze',
      deckId: 'preview',
      coreTerm: '',
      questionPrompt: '',
      idealAnswer: clozeOutput.rawText,
      clozeSentence: clozeOutput.clozeSentence,
      plausibleDistractors: [],
      remediationNote: '',
      cognitiveLevel: 'recall',
      tags: [],
      due: 0,
      stability: 0,
      difficulty: 0,
      elapsed_days: 0,
      scheduled_days: 0,
      reps: 0,
      lapses: 0,
      state: 0,
      createdAt: 0,
      updatedAt: 0,
    } as Concept
    return buildProgressiveAnswerPlan(previewStub)
  }, [
    clozeHighlightedWordCount,
    clozeOutput.clozeSentence,
    clozeOutput.rawText,
  ])

  const qaHighlightedWordCount = useMemo(() => {
    if (typeof qaAnswerOutput.wordCount === 'number') {
      return qaAnswerOutput.wordCount
    }
    return qaAnswerOutput.phrases.reduce(
      (sum, phrase) => sum + phrase.trim().split(/\s+/).filter(Boolean).length,
      0,
    )
  }, [qaAnswerOutput.phrases, qaAnswerOutput.wordCount])

  const qaStudyPreviewPlan = useMemo(() => {
    if (
      qaHighlightedWordCount === 0 ||
      !qaAnswerOutput.clozeSentence.trim()
    ) {
      return { enabled: false, tokens: [] }
    }
    const previewStub = {
      id: 'preview',
      deckId: 'preview',
      coreTerm: '',
      questionPrompt: '',
      idealAnswer: qaAnswerOutput.rawText,
      clozeSentence: qaAnswerOutput.clozeSentence,
      plausibleDistractors: [],
      remediationNote: '',
      cognitiveLevel: 'recall',
      tags: [],
      due: 0,
      stability: 0,
      difficulty: 0,
      elapsed_days: 0,
      scheduled_days: 0,
      reps: 0,
      lapses: 0,
      state: 0,
      createdAt: 0,
      updatedAt: 0,
    } as Concept
    return buildProgressiveAnswerPlan(previewStub)
  }, [
    qaAnswerOutput.clozeSentence,
    qaAnswerOutput.rawText,
    qaHighlightedWordCount,
  ])

  const questionInputRef = useRef<HTMLTextAreaElement | null>(null)
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const formatMenuRef = useRef<HTMLDivElement | null>(null)
  const initialAutoFocusRef = useRef(autoFocusQuestion)
  const initialFormatRef = useRef(cardFormat)

  const closeFormatMenu = useCallback(() => setFormatMenuOpen(false), [])
  const formatSheetDrag = useSheetDragDismiss({
    isOpen: formatMenuOpen,
    onClose: closeFormatMenu,
  })

  // Auto-focus Question/Passage on mount only when autoFocusQuestion is true (default in Studio/Edit; false on Empty Deck)
  useEffect(() => {
    if (!initialAutoFocusRef.current) return
    const frame = requestAnimationFrame(() => {
      if (initialFormatRef.current === 'cloze') {
        clozeTextareaRef.current?.focus()
      } else {
        questionInputRef.current?.focus()
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  const activeFormatMeta = getCardFormatMeta(cardFormat)

  // Notify parent of in-progress draft changes (e.g. lossless Quick Card -> Studio handoff)
  useEffect(() => {
    if (!onDraftChange) return
    const activeClozeSentence =
      cardFormat === 'qa' || cardFormat === 'image'
        ? qaAnswerOutput.phrases.length > 0
          ? qaAnswerOutput.clozeSentence
          : ''
        : cardFormat === 'cloze'
          ? clozeOutput.phrases.length > 0
            ? clozeOutput.clozeSentence
            : ''
          : cardFormat === 'mcq'
            ? enrichedClozeSentence
            : ''
    const activeIdealAnswer =
      cardFormat === 'cloze'
        ? clozeRawText || clozeOutput.rawText || idealAnswer
        : idealAnswer

    onDraftChange({
      cardFormat,
      questionPrompt,
      idealAnswer: activeIdealAnswer,
      clozeSentence: activeClozeSentence,
      imageDataUrl,
      plausibleDistractors: distractors,
      orderedItems,
      matchPairs,
      isTrueAnswer,
      remediationNote: enrichedRemediationNote,
    })
  }, [
    cardFormat,
    clozeOutput.clozeSentence,
    clozeOutput.phrases.length,
    clozeOutput.rawText,
    clozeRawText,
    distractors,
    enrichedClozeSentence,
    enrichedRemediationNote,
    idealAnswer,
    imageDataUrl,
    isTrueAnswer,
    matchPairs,
    onDraftChange,
    orderedItems,
    qaAnswerOutput.clozeSentence,
    qaAnswerOutput.phrases.length,
    questionPrompt,
  ])

  // Close format dropdown on outside click or Escape
  useEffect(() => {
    if (!formatMenuOpen) return
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (
        !formatMenuRef.current?.contains(target) &&
        !formatSheetDrag.sheetRef.current?.contains(target)
      ) {
        setFormatMenuOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setFormatMenuOpen(false)
      }
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [formatMenuOpen, formatSheetDrag.sheetRef])

  const handleClozeChange = useCallback((output: SingleCardClozeOutput) => {
    setClozeOutput(output)
    setClozeRawText((prev) =>
      prev.trim() === output.rawText ? prev : output.rawText,
    )
  }, [])

  const handleClozeTextareaChange = (nextValue: string) => {
    setClozeRawText(nextValue)
    setClozeOutput({
      rawText: nextValue.trim(),
      clozeSentence: '',
      phrases: [],
      wordCount: 0,
    })
  }

  const handleClozeTextareaDragSelect = () => {
    const el = clozeTextareaRef.current
    if (!el) return
    const start = el.selectionStart ?? 0
    const end = el.selectionEnd ?? 0
    if (end <= start) return
    if (!clozeRawText.slice(start, end).trim()) return

    const result = applyTextareaRangeToCloze(
      clozeRawText,
      clozeOutput.clozeSentence,
      start,
      end,
    )
    if (!result) return

    try {
      const collapsePos = Math.min(end, el.value.length)
      el.setSelectionRange(collapsePos, collapsePos)
    } catch {
      // Ignore selection collapse restrictions
    }
    window.getSelection?.()?.removeAllRanges()

    setClozeOutput(result)
    setIsHighlightingCloze(true)
  }

  const handleSwitchClozeToEditText = () => {
    setIsHighlightingCloze(false)
    requestAnimationFrame(() => {
      clozeTextareaRef.current?.focus()
    })
  }

  const handleClearClozeHighlights = () => {
    if (isHighlightingCloze) {
      setClozeClearHighlightsSignal((s) => s + 1)
    }
    setClozeOutput((prev) => ({
      rawText: prev.rawText || clozeRawText.trim(),
      clozeSentence: '',
      phrases: [],
      wordCount: 0,
    }))
  }

  const handleQaAnswerChange = useCallback((output: SingleCardClozeOutput) => {
    setQaAnswerOutput(output)
    setIdealAnswer((prev) =>
      prev.trim() === output.rawText ? prev : output.rawText,
    )
  }, [])

  const handleQaTextareaChange = (nextValue: string) => {
    setIdealAnswer(nextValue)
    setQaAnswerOutput({
      rawText: nextValue.trim(),
      clozeSentence: '',
      phrases: [],
      wordCount: 0,
    })
  }

  const handleQaTextareaDragSelect = () => {
    const el = answerTextareaRef.current
    if (!el) return
    const start = el.selectionStart ?? 0
    const end = el.selectionEnd ?? 0
    if (end <= start) return
    if (!idealAnswer.slice(start, end).trim()) return

    const result = applyTextareaRangeToCloze(
      idealAnswer,
      qaAnswerOutput.clozeSentence,
      start,
      end,
    )
    if (!result) return

    try {
      const collapsePos = Math.min(end, el.value.length)
      el.setSelectionRange(collapsePos, collapsePos)
    } catch {
      // Ignore selection collapse restrictions
    }
    window.getSelection?.()?.removeAllRanges()

    setQaAnswerOutput(result)
    setIsHighlightingAnswer(true)
  }

  const handleSwitchToEditText = () => {
    setIsHighlightingAnswer(false)
    requestAnimationFrame(() => {
      answerTextareaRef.current?.focus()
    })
  }

  const handleClearQaHighlights = () => {
    if (isHighlightingAnswer) {
      setQaClearHighlightsSignal((s) => s + 1)
    }
    setQaAnswerOutput((prev) => ({
      rawText: prev.rawText || idealAnswer.trim(),
      clozeSentence: '',
      phrases: [],
      wordCount: 0,
    }))
  }

  const attachImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setImageFeedback({
        tone: 'error',
        message: 'Please attach a PNG, JPG, WebP, or GIF image.',
      })
      return
    }
    setImageFeedback(null)
    try {
      const compressed = await compressCardImageToDataUrl(file)
      setImageDataUrl(compressed.dataUrl)
      if (compressed.wasCompressed) {
        setImageFeedback({
          tone: 'info',
          message: 'Optimized image for cloud sync',
        })
      }
    } catch {
      setImageFeedback({
        tone: 'error',
        message: 'Could not read image file. Try a different PNG, JPG, or WebP.',
      })
    }
  }

  const handleImageInputChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    await attachImageFile(file)
  }

  const handleImagePaste = (event: React.ClipboardEvent) => {
    const items = event.clipboardData?.items
    if (!items) return
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          event.preventDefault()
          void attachImageFile(file)
        }
        return
      }
    }
  }

  const handleChooseFormat = (nextFormat: CardFormat) => {
    const wasQaOrImage = cardFormat === 'qa' || cardFormat === 'image'
    const nextIsQaOrImage = nextFormat === 'qa' || nextFormat === 'image'
    if (
      !wasQaOrImage &&
      nextIsQaOrImage &&
      idealAnswer.trim() !== qaAnswerOutput.rawText.trim()
    ) {
      setQaAnswerOutput({
        rawText: idealAnswer.trim(),
        clozeSentence: '',
        phrases: [],
        wordCount: 0,
      })
      setIsHighlightingAnswer(false)
      setQaAnswerEditorKey((k) => k + 1)
    }
    setCardFormat(nextFormat)
    setFormatMenuOpen(false)
    onFormatChange?.(nextFormat)
  }

  const resetDraft = () => {
    setQuestionPrompt('')
    setIdealAnswer('')
    setImageDataUrl(undefined)
    setImageFeedback(null)
    setDistractors(['', '', ''])
    setOrderedItems(['', '', ''])
    setMatchPairs([
      { left: '', right: '' },
      { left: '', right: '' },
      { left: '', right: '' },
    ])
    setIsTrueAnswer(true)
    setClozeRawText('')
    setClozeOutput({ rawText: '', clozeSentence: '', phrases: [], wordCount: 0 })
    setIsHighlightingCloze(false)
    setClozeEditorKey((k) => k + 1)
    setQaAnswerOutput({ rawText: '', clozeSentence: '', phrases: [], wordCount: 0 })
    setIsHighlightingAnswer(false)
    setQaAnswerEditorKey((k) => k + 1)
    setEnrichedRemediationNote(undefined)
    setEnrichedClozeSentence('')
    setEnrichFeedback(null)
    if (autoFocusQuestion) {
      requestAnimationFrame(() => {
        if (cardFormat === 'cloze') {
          clozeTextareaRef.current?.focus()
        } else {
          questionInputRef.current?.focus()
        }
      })
    }
  }

  const handleAutoFillDistractors = async () => {
    if (enriching) return
    if (!questionPrompt.trim() || !idealAnswer.trim()) {
      setEnrichFeedback({
        tone: 'apricot',
        message: 'Enter both a Question and Correct Answer first.',
      })
      return
    }
    if (!hasApiKey()) {
      if (onOpenAiSettings) {
        onOpenAiSettings()
      } else {
        setEnrichFeedback({
          tone: 'apricot',
          message: 'Add a free Gemini AI key in Settings → AI Key first.',
        })
      }
      return
    }

    setEnriching(true)
    setEnrichFeedback(null)
    try {
      const result = await enrichManualCard({
        questionPrompt,
        idealAnswer,
      })
      setDistractors([...result.plausibleDistractors])
      setEnrichedRemediationNote(result.remediationNote)
      setEnrichedClozeSentence(result.clozeSentence)
      setEnrichFeedback({
        tone: 'matcha',
        message:
          'Auto-filled 3 distractors, Pudding Break hint & cloze highlight!',
      })
    } catch (err) {
      setEnrichFeedback({
        tone: 'apricot',
        message: formatGeminiError(err),
      })
    } finally {
      setEnriching(false)
    }
  }

  const hasDraft = Boolean(
    questionPrompt.trim() ||
      idealAnswer.trim() ||
      imageDataUrl ||
      distractors.some((d) => d.trim()) ||
      orderedItems.some((s) => s.trim()) ||
      matchPairs.some((p) => p.left.trim() || p.right.trim()) ||
      clozeRawText.trim() ||
      clozeOutput.rawText.trim(),
  )

  const canSubmit = (() => {
    if (saving) return false
    switch (cardFormat) {
      case 'qa':
        return Boolean(questionPrompt.trim() && idealAnswer.trim())
      case 'mcq':
        return Boolean(questionPrompt.trim() && idealAnswer.trim())
      case 'cloze':
        return Boolean(
          (clozeRawText.trim() || clozeOutput.rawText.trim()) &&
            clozeOutput.phrases.length > 0,
        )
      case 'order': {
        const filledSteps = orderedItems.filter((s) => s.trim().length > 0)
        return Boolean(questionPrompt.trim() && filledSteps.length >= 2)
      }
      case 'match': {
        const filledPairs = matchPairs.filter(
          (p) => p.left.trim().length > 0 && p.right.trim().length > 0,
        )
        return filledPairs.length >= 2
      }
      case 'true_false':
        return Boolean(questionPrompt.trim())
      case 'image':
        return Boolean(
          imageDataUrl && questionPrompt.trim() && idealAnswer.trim(),
        )
    }
  })()

  const buildPayload = (): PolymorphicCardValues => {
    switch (cardFormat) {
      case 'qa': {
        const cleanAnswer = qaAnswerOutput.rawText.trim() || idealAnswer.trim()
        const hasHighlights = qaAnswerOutput.phrases.length > 0
        return {
          coreTerm: questionPrompt.trim().slice(0, 60),
          questionPrompt: questionPrompt.trim(),
          idealAnswer: cleanAnswer,
          imageDataUrl,
          cardFormat: 'qa',
          clozeSentence: hasHighlights ? qaAnswerOutput.clozeSentence : '',
          plausibleDistractors: initialConcept?.plausibleDistractors ?? [],
          orderedItems: undefined,
          matchPairs: undefined,
          isTrueAnswer: undefined,
          remediationNote: initialConcept?.remediationNote,
        }
      }
      case 'mcq': {
        const cleanDistractors = distractors
          .map((d) => d.trim())
          .filter(Boolean)
        return {
          coreTerm: questionPrompt.trim().slice(0, 60),
          questionPrompt: questionPrompt.trim(),
          idealAnswer: idealAnswer.trim(),
          imageDataUrl,
          cardFormat: 'mcq',
          clozeSentence: enrichedClozeSentence.trim(),
          plausibleDistractors: cleanDistractors,
          orderedItems: undefined,
          matchPairs: undefined,
          isTrueAnswer: undefined,
          remediationNote: enrichedRemediationNote,
        }
      }
      case 'cloze': {
        const derivedPrompt = clozeOutput.clozeSentence.replace(
          /\{\{c\d+::([^}]+)\}\}/g,
          '___',
        )
        const derivedAnswer = clozeOutput.phrases.join(', ')
        return {
          coreTerm: (clozeOutput.phrases[0] ?? derivedPrompt).slice(0, 60),
          questionPrompt: derivedPrompt,
          idealAnswer: derivedAnswer,
          imageDataUrl,
          cardFormat: 'cloze',
          clozeSentence: clozeOutput.clozeSentence,
          plausibleDistractors: [],
          orderedItems: undefined,
          matchPairs: undefined,
          isTrueAnswer: undefined,
          remediationNote: initialConcept?.remediationNote,
        }
      }
      case 'order': {
        const cleanSteps = orderedItems.map((s) => s.trim()).filter(Boolean)
        return {
          coreTerm: questionPrompt.trim().slice(0, 60),
          questionPrompt: questionPrompt.trim(),
          idealAnswer: cleanSteps.join(' → '),
          imageDataUrl,
          cardFormat: 'order',
          clozeSentence: '',
          plausibleDistractors: [],
          orderedItems: cleanSteps,
          matchPairs: undefined,
          isTrueAnswer: undefined,
        }
      }
      case 'match': {
        const cleanPairs = matchPairs
          .map((p) => ({ left: p.left.trim(), right: p.right.trim() }))
          .filter((p) => p.left.length > 0 && p.right.length > 0)
        const prompt = questionPrompt.trim() || 'Match the pairs'
        return {
          coreTerm: prompt.slice(0, 60),
          questionPrompt: prompt,
          idealAnswer: cleanPairs.map((p) => `${p.left}: ${p.right}`).join(' · '),
          imageDataUrl,
          cardFormat: 'match',
          clozeSentence: '',
          plausibleDistractors: [],
          orderedItems: undefined,
          matchPairs: cleanPairs,
          isTrueAnswer: undefined,
        }
      }
      case 'true_false': {
        const answerLabel = isTrueAnswer ? 'True' : 'False'
        return {
          coreTerm: questionPrompt.trim().slice(0, 60),
          questionPrompt: questionPrompt.trim(),
          idealAnswer: answerLabel,
          imageDataUrl,
          cardFormat: 'true_false',
          clozeSentence: '',
          plausibleDistractors: [],
          orderedItems: undefined,
          matchPairs: undefined,
          isTrueAnswer,
          remediationNote: initialConcept?.remediationNote ?? '',
        }
      }
      case 'image': {
        const cleanAnswer = qaAnswerOutput.rawText.trim() || idealAnswer.trim()
        const hasHighlights = qaAnswerOutput.phrases.length > 0
        return {
          coreTerm: questionPrompt.trim().slice(0, 60),
          questionPrompt: questionPrompt.trim(),
          idealAnswer: cleanAnswer,
          imageDataUrl,
          cardFormat: 'image',
          clozeSentence: hasHighlights ? qaAnswerOutput.clozeSentence : '',
          plausibleDistractors: initialConcept?.plausibleDistractors ?? [],
          orderedItems: undefined,
          matchPairs: undefined,
          isTrueAnswer: undefined,
          remediationNote: initialConcept?.remediationNote,
        }
      }
    }
  }

  const handleSubmit = async () => {
    if (!canSubmit) return
    setSaving(true)
    try {
      await onSubmit(buildPayload())
      if (resetAfterSubmit) {
        resetDraft()
      }
    } finally {
      setSaving(false)
    }
  }

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      void handleSubmit()
    }
  }

  const moveOrderStep = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= orderedItems.length) return
    setOrderedItems((prev) => {
      const next = [...prev]
      const tmp = next[index]
      next[index] = next[target]
      next[target] = tmp
      return next
    })
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-4)',
      }}
      onKeyDown={handleKeyDown}
      onPaste={handleImagePaste}
    >
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => void handleImageInputChange(e)}
      />

      {/* Unified Gizmo-Style Stationery Card Box */}
      <div
        className={`unified-card-box${spacious ? ' unified-card-box--spacious' : ''}`}
      >
        {/* FORMAT: IMAGE QUESTION — Large Dropzone at Top */}
        {cardFormat === 'image' && (
          <>
            <div className="unified-card-section">
              <div className="unified-card-section-header">
                <span className="unified-card-label">Image</span>
                {imageDataUrl && (
                  <button
                    type="button"
                    className="btn-stationery"
                    style={{
                      minHeight: '30px',
                      padding: '0 var(--space-3)',
                      fontSize: 'var(--text-xs)',
                    }}
                    onClick={() => {
                      setImageDataUrl(undefined)
                      setImageFeedback(null)
                    }}
                  >
                    <CloseIcon size={13} />
                    <span>Remove</span>
                  </button>
                )}
              </div>

              {imageDataUrl ? (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 'var(--space-2)',
                  }}
                >
                  <img
                    src={imageDataUrl}
                    alt="Question visual preview"
                    className="card-attached-image"
                  />
                  <button
                    type="button"
                    className="btn-stationery"
                    style={{
                      minHeight: '34px',
                      padding: '0 var(--space-3)',
                      fontSize: 'var(--text-xs)',
                    }}
                    onClick={() => imageInputRef.current?.click()}
                  >
                    <ImageIcon size={15} />
                    <span>Replace Image</span>
                  </button>
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  className="image-dropzone"
                  data-dragging={isDraggingImage ? 'true' : 'false'}
                  onClick={() => imageInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      imageInputRef.current?.click()
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault()
                    setIsDraggingImage(true)
                  }}
                  onDragLeave={() => setIsDraggingImage(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setIsDraggingImage(false)
                    const file = e.dataTransfer.files?.[0]
                    if (file) void attachImageFile(file)
                  }}
                >
                  <ImageIcon size={28} />
                  <div
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontWeight: 800,
                      fontSize: 'var(--text-sm)',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    Click to upload, drag an image, or paste (Ctrl+V)
                  </div>
                  <div style={{ fontSize: 'var(--text-xs)' }}>
                    PNG, JPG, WebP, or GIF diagrams &amp; screenshots
                  </div>
                </div>
              )}

              {imageFeedback && (
                <p
                  className={
                    imageFeedback.tone === 'error'
                      ? 'card-image-feedback card-image-feedback--error'
                      : 'card-image-feedback'
                  }
                  role={imageFeedback.tone === 'error' ? 'alert' : 'status'}
                >
                  {imageFeedback.message}
                </p>
              )}
            </div>
            <hr className="unified-card-divider" />
          </>
        )}

        {/* FORMAT: Q&A OR IMAGE QUESTION */}
        {(cardFormat === 'qa' || cardFormat === 'image') && (
          <>
            <div className="unified-card-section">
              <div className="unified-card-section-header">
                <label
                  className="unified-card-label"
                  htmlFor="poly-card-question"
                >
                  Question
                </label>

                {cardFormat === 'qa' && (
                  <button
                    type="button"
                    className="btn-stationery"
                    style={{
                      minHeight: '32px',
                      padding: '0 var(--space-3)',
                      fontSize: 'var(--text-xs)',
                    }}
                    onClick={() => imageInputRef.current?.click()}
                  >
                    <ImageIcon size={15} />
                    <span>{imageDataUrl ? 'Replace Photo' : 'Photo'}</span>
                  </button>
                )}
              </div>

              {cardFormat === 'qa' && imageDataUrl && (
                <div className="image-upload-preview">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-3)',
                      minWidth: 0,
                    }}
                  >
                    <img
                      src={imageDataUrl}
                      alt="Attached question visual"
                      className="image-upload-thumb"
                    />
                    <span
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontWeight: 800,
                        fontSize: 'var(--text-xs)',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      Photo attached
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn-icon"
                    style={{ width: '32px', height: '32px', minWidth: '32px' }}
                    aria-label="Remove attached photo"
                    title="Remove photo"
                    onClick={() => {
                      setImageDataUrl(undefined)
                      setImageFeedback(null)
                    }}
                  >
                    <CloseIcon size={14} />
                  </button>
                </div>
              )}

              {cardFormat === 'qa' && imageFeedback && (
                <p
                  className={
                    imageFeedback.tone === 'error'
                      ? 'card-image-feedback card-image-feedback--error'
                      : 'card-image-feedback'
                  }
                  role={imageFeedback.tone === 'error' ? 'alert' : 'status'}
                >
                  {imageFeedback.message}
                </p>
              )}

              <textarea
                ref={questionInputRef}
                id="poly-card-question"
                className="unified-card-textarea"
                value={questionPrompt}
                onChange={(e) => setQuestionPrompt(e.target.value)}
                placeholder="Type or paste a question..."
              />
            </div>

            <hr className="unified-card-divider" />

            <div className="unified-card-section">
              <div className="highlighter-header-row">
                <div className="highlighter-header-left">
                  {idealAnswer.trim().length > 0 && qaHighlightedWordCount > 0 ? (
                    <>
                      <label htmlFor="poly-card-answer" className="sr-only">
                        Answer
                      </label>
                      <span
                        className="highlighter-header-label"
                        data-active="true"
                      >
                        {qaHighlightedWordCount}{' '}
                        {qaHighlightedWordCount === 1 ? 'word' : 'words'} blanked
                      </span>
                    </>
                  ) : (
                    <>
                      <label
                        htmlFor="poly-card-answer"
                        className="unified-card-label"
                      >
                        Answer
                      </label>
                      {idealAnswer.trim().length > 0 && (
                        <span
                          className="highlighter-desktop-hint-group"
                          aria-hidden="true"
                        >
                          <span className="highlighter-icon-pill">
                            <PurinHighlighterIcon size={15} />
                          </span>
                          <span className="highlighter-header-label">
                            Drag across words to blank
                          </span>
                        </span>
                      )}
                    </>
                  )}
                </div>
                {idealAnswer.trim().length > 0 && (
                  <div className="highlighter-header-actions">
                    <button
                      type="button"
                      className={`btn-ghost highlighter-mode-btn${
                        !isHighlightingAnswer
                          ? ' highlighter-mode-btn--promote'
                          : ''
                      }`}
                      onClick={() => {
                        if (isHighlightingAnswer) {
                          handleSwitchToEditText()
                        } else {
                          setIsHighlightingAnswer(true)
                        }
                      }}
                    >
                      {isHighlightingAnswer ? 'Edit Text' : 'Highlight Words'}
                    </button>
                    {qaHighlightedWordCount > 0 && (
                      <button
                        type="button"
                        className="btn-ghost highlighter-clear-btn"
                        onClick={handleClearQaHighlights}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}
              </div>

              {isHighlightingAnswer && idealAnswer.trim().length > 0 ? (
                <HighlightNoteEditor
                  key={qaAnswerEditorKey}
                  mode="answer"
                  externalAnswerHeader
                  canvasOnly
                  clearHighlightsSignal={qaClearHighlightsSignal}
                  initialText={qaAnswerOutput.clozeSentence || idealAnswer}
                  onRequestEditText={handleSwitchToEditText}
                  onClozeChange={handleQaAnswerChange}
                />
              ) : (
                <textarea
                  ref={answerTextareaRef}
                  id="poly-card-answer"
                  className={`unified-card-textarea${
                    idealAnswer.trim().length > 0
                      ? ' unified-card-textarea--highlighter'
                      : ''
                  }`}
                  value={idealAnswer}
                  onChange={(e) => handleQaTextareaChange(e.target.value)}
                  onMouseUp={handleQaTextareaDragSelect}
                  onTouchEnd={handleQaTextareaDragSelect}
                  placeholder="Type or paste an answer..."
                />
              )}

              {qaHighlightedWordCount > 0 && qaStudyPreviewPlan.enabled && (
                <div className="study-preview-strip" aria-label="Study preview">
                  <span className="study-preview-label">Study preview</span>
                  <div className="study-slot-row study-slot-row--compact">
                    {qaStudyPreviewPlan.tokens.map((tok) =>
                      tok.isBlankable ? (
                        <span
                          key={tok.id}
                          className="study-slot-pill study-slot-pill--blank"
                          aria-label="Blank slot"
                        >
                          _
                        </span>
                      ) : (
                        <span key={tok.id} className="study-slot-context">
                          {tok.text}
                        </span>
                      ),
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* FORMAT: MULTIPLE CHOICE */}
        {cardFormat === 'mcq' && (
          <>
            <div className="unified-card-section">
              <label
                className="unified-card-label"
                htmlFor="poly-mcq-question"
              >
                Question
              </label>
              <textarea
                ref={questionInputRef}
                id="poly-mcq-question"
                className="unified-card-textarea"
                value={questionPrompt}
                onChange={(e) => setQuestionPrompt(e.target.value)}
                placeholder="Type or paste a question..."
              />
            </div>

            <hr className="unified-card-divider" />

            <div className="unified-card-section">
              <label className="unified-card-label" htmlFor="poly-mcq-correct">
                Correct Answer
              </label>
              <input
                id="poly-mcq-correct"
                type="text"
                className="input-stationery"
                style={{ borderColor: 'var(--state-matcha)' }}
                value={idealAnswer}
                onChange={(e) => setIdealAnswer(e.target.value)}
                placeholder="Type or paste an answer..."
              />

              <div
                className="unified-card-section-header"
                style={{ marginTop: 'var(--space-2)', flexWrap: 'wrap', gap: 'var(--space-2)' }}
              >
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 'var(--space-2)',
                  }}
                >
                  <span className="unified-card-label">
                    Distractor Options (Optional)
                  </span>
                  <button
                    type="button"
                    className="ai-enrich-btn"
                    disabled={enriching}
                    onClick={() => void handleAutoFillDistractors()}
                    title="Auto-fill 3 distractors and a study hint"
                  >
                    <SparklesIcon size={13} />
                    <span>
                      {enriching ? 'Generating...' : 'Auto-Fill Distractors'}
                    </span>
                  </button>
                </div>
                <button
                  type="button"
                  className="btn-stationery"
                  style={{
                    minHeight: '30px',
                    padding: '0 10px',
                    fontSize: 'var(--text-xs)',
                  }}
                  onClick={() => setDistractors((prev) => [...prev, ''])}
                >
                  <PlusIcon size={14} />
                  <span>Add option</span>
                </button>
              </div>

              {enrichFeedback && (
                <div
                  className={
                    enrichFeedback.tone === 'matcha'
                      ? 'pill-matcha'
                      : 'pill-apricot'
                  }
                  style={{
                    whiteSpace: 'normal',
                    borderRadius: 'var(--radius-sm)',
                    padding: '6px 10px',
                    fontFamily: 'var(--font-body)',
                    fontWeight: 600,
                  }}
                  role="status"
                >
                  {enrichFeedback.message}
                </div>
              )}

              <p
                style={{
                  margin: '2px 0 var(--space-1)',
                  fontSize: 'var(--text-xs)',
                  color: 'var(--ink-secondary)',
                }}
              >
                Auto-fill distractors with AI, or leave blank to pull from your
                deck.
              </p>

              <div className="poly-row-list">
                {distractors.map((val, idx) => (
                  <div key={idx} className="poly-row">
                    <input
                      type="text"
                      className="input-stationery"
                      value={val}
                      onChange={(e) => {
                        const next = [...distractors]
                        next[idx] = e.target.value
                        setDistractors(next)
                      }}
                      placeholder={`Distractor ${idx + 1} (optional)...`}
                      aria-label={`Distractor option ${idx + 1} (optional)`}
                    />
                    {distractors.length > 1 && (
                      <button
                        type="button"
                        className="btn-icon"
                        style={{
                          width: '36px',
                          height: '36px',
                          minWidth: '36px',
                        }}
                        aria-label={`Remove distractor ${idx + 1}`}
                        onClick={() =>
                          setDistractors((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                      >
                        <CloseIcon size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* FORMAT: FILL THE BLANKS (Single-Box Unified Mode A / Mode B Highlighter) */}
        {cardFormat === 'cloze' && (
          <div className="unified-card-section">
            <div className="highlighter-header-row">
              <div className="highlighter-header-left">
                {clozeRawText.trim().length > 0 && clozeHighlightedWordCount > 0 ? (
                  <>
                    <label htmlFor="poly-cloze-passage" className="sr-only">
                      Passage
                    </label>
                    <span
                      className="highlighter-header-label"
                      data-active="true"
                    >
                      {clozeHighlightedWordCount}{' '}
                      {clozeHighlightedWordCount === 1 ? 'word' : 'words'}{' '}
                      blanked
                    </span>
                  </>
                ) : (
                  <>
                    <label
                      htmlFor="poly-cloze-passage"
                      className="unified-card-label"
                    >
                      Passage
                    </label>
                    {clozeRawText.trim().length > 0 && (
                      <span
                        className="highlighter-desktop-hint-group"
                        aria-hidden="true"
                      >
                        <span className="highlighter-icon-pill">
                          <PurinHighlighterIcon size={15} />
                        </span>
                        <span className="highlighter-header-label">
                          Drag across words to blank
                        </span>
                      </span>
                    )}
                  </>
                )}
              </div>
              {clozeRawText.trim().length > 0 && (
                <div className="highlighter-header-actions">
                  <button
                    type="button"
                    className={`btn-ghost highlighter-mode-btn${
                      !isHighlightingCloze
                        ? ' highlighter-mode-btn--promote'
                        : ''
                    }`}
                    onClick={() => {
                      if (isHighlightingCloze) {
                        handleSwitchClozeToEditText()
                      } else {
                        setIsHighlightingCloze(true)
                      }
                    }}
                  >
                    {isHighlightingCloze ? 'Edit Text' : 'Highlight Words'}
                  </button>
                  {clozeHighlightedWordCount > 0 && (
                    <button
                      type="button"
                      className="btn-ghost highlighter-clear-btn"
                      onClick={handleClearClozeHighlights}
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}
            </div>

            {isHighlightingCloze && clozeRawText.trim().length > 0 ? (
              <HighlightNoteEditor
                key={clozeEditorKey}
                mode="single_card"
                externalAnswerHeader
                canvasOnly
                clearHighlightsSignal={clozeClearHighlightsSignal}
                initialText={clozeOutput.clozeSentence || clozeRawText}
                onRequestEditText={handleSwitchClozeToEditText}
                onClozeChange={handleClozeChange}
              />
            ) : (
              <textarea
                ref={clozeTextareaRef}
                id="poly-cloze-passage"
                className={`unified-card-textarea${
                  clozeRawText.trim().length > 0
                    ? ' unified-card-textarea--highlighter'
                    : ''
                }`}
                style={{ minHeight: '110px' }}
                value={clozeRawText}
                onChange={(e) => handleClozeTextareaChange(e.target.value)}
                onMouseUp={handleClozeTextareaDragSelect}
                onTouchEnd={handleClozeTextareaDragSelect}
                placeholder="Type or paste a sentence or passage, then drag across words to blank them out..."
              />
            )}

            {clozeHighlightedWordCount > 0 && clozeStudyPreviewPlan.enabled && (
              <div className="study-preview-strip" aria-label="Study preview">
                <span className="study-preview-label">Study preview</span>
                <div className="study-slot-row study-slot-row--compact">
                  {clozeStudyPreviewPlan.tokens.map((tok) =>
                    tok.isBlankable ? (
                      <span
                        key={tok.id}
                        className="study-slot-pill study-slot-pill--blank"
                        aria-label="Blank slot"
                      >
                        _
                      </span>
                    ) : (
                      <span key={tok.id} className="study-slot-context">
                        {tok.text}
                      </span>
                    ),
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* FORMAT: ORDER ITEMS */}
        {cardFormat === 'order' && (
          <>
            <div className="unified-card-section">
              <label
                className="unified-card-label"
                htmlFor="poly-order-prompt"
              >
                Prompt
              </label>
              <textarea
                ref={questionInputRef}
                id="poly-order-prompt"
                className="unified-card-textarea"
                style={{ minHeight: '64px' }}
                value={questionPrompt}
                onChange={(e) => setQuestionPrompt(e.target.value)}
                placeholder="Type or paste a question (e.g., Put these steps in order)..."
              />
            </div>

            <hr className="unified-card-divider" />

            <div className="unified-card-section">
              <div className="unified-card-section-header">
                <span className="unified-card-label">
                  Correct Sequence Steps
                </span>
                <button
                  type="button"
                  className="btn-stationery"
                  style={{
                    minHeight: '30px',
                    padding: '0 10px',
                    fontSize: 'var(--text-xs)',
                  }}
                  onClick={() => setOrderedItems((prev) => [...prev, ''])}
                >
                  <PlusIcon size={14} />
                  <span>Add step</span>
                </button>
              </div>

              <div className="poly-row-list">
                {orderedItems.map((step, idx) => (
                  <div key={idx} className="poly-row">
                    <span className="mcq-index-badge">{idx + 1}.</span>
                    <input
                      type="text"
                      className="input-stationery"
                      value={step}
                      onChange={(e) => {
                        const next = [...orderedItems]
                        next[idx] = e.target.value
                        setOrderedItems(next)
                      }}
                      placeholder={`Step ${idx + 1}...`}
                      aria-label={`Step ${idx + 1}`}
                    />
                    <button
                      type="button"
                      className="btn-icon"
                      style={{
                        width: '34px',
                        height: '34px',
                        minWidth: '34px',
                        fontSize: 'var(--text-sm)',
                        fontWeight: 800,
                      }}
                      disabled={idx === 0}
                      aria-label={`Move step ${idx + 1} up`}
                      title="Move up"
                      onClick={() => moveOrderStep(idx, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn-icon"
                      style={{
                        width: '34px',
                        height: '34px',
                        minWidth: '34px',
                        fontSize: 'var(--text-sm)',
                        fontWeight: 800,
                      }}
                      disabled={idx === orderedItems.length - 1}
                      aria-label={`Move step ${idx + 1} down`}
                      title="Move down"
                      onClick={() => moveOrderStep(idx, 1)}
                    >
                      ↓
                    </button>
                    {orderedItems.length > 2 && (
                      <button
                        type="button"
                        className="btn-icon"
                        style={{
                          width: '34px',
                          height: '34px',
                          minWidth: '34px',
                        }}
                        aria-label={`Remove step ${idx + 1}`}
                        onClick={() =>
                          setOrderedItems((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                      >
                        <CloseIcon size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* FORMAT: MATCH PAIRS */}
        {cardFormat === 'match' && (
          <>
            <div className="unified-card-section">
              <label
                className="unified-card-label"
                htmlFor="poly-match-prompt"
              >
                Topic Prompt
              </label>
              <input
                id="poly-match-prompt"
                type="text"
                className="input-stationery"
                value={questionPrompt}
                onChange={(e) => setQuestionPrompt(e.target.value)}
                placeholder="Type a topic prompt (e.g., Match each term with its definition)..."
              />
            </div>

            <hr className="unified-card-divider" />

            <div className="unified-card-section">
              <div className="unified-card-section-header">
                <span className="unified-card-label">
                  Term ↔ Definition Pairs
                </span>
                <button
                  type="button"
                  className="btn-stationery"
                  style={{
                    minHeight: '30px',
                    padding: '0 10px',
                    fontSize: 'var(--text-xs)',
                  }}
                  onClick={() =>
                    setMatchPairs((prev) => [...prev, { left: '', right: '' }])
                  }
                >
                  <PlusIcon size={14} />
                  <span>Add pair</span>
                </button>
              </div>

              <div className="poly-row-list">
                {matchPairs.map((pair, idx) => (
                  <div key={idx} className="poly-pair-row">
                    <input
                      type="text"
                      className="input-stationery"
                      value={pair.left}
                      onChange={(e) => {
                        const next = [...matchPairs]
                        next[idx] = { ...next[idx], left: e.target.value }
                        setMatchPairs(next)
                      }}
                      placeholder={`Term ${idx + 1}...`}
                      aria-label={`Pair ${idx + 1} term`}
                    />
                    <span
                      className="poly-pair-arrow"
                      aria-hidden="true"
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontWeight: 800,
                        color: 'var(--ink-muted)',
                      }}
                    >
                      ↔
                    </span>
                    <input
                      type="text"
                      className="input-stationery"
                      value={pair.right}
                      onChange={(e) => {
                        const next = [...matchPairs]
                        next[idx] = { ...next[idx], right: e.target.value }
                        setMatchPairs(next)
                      }}
                      placeholder={`Definition ${idx + 1}...`}
                      aria-label={`Pair ${idx + 1} definition`}
                    />
                    {matchPairs.length > 2 ? (
                      <button
                        type="button"
                        className="btn-icon poly-pair-remove"
                        style={{
                          width: '34px',
                          height: '34px',
                          minWidth: '34px',
                        }}
                        aria-label={`Remove pair ${idx + 1}`}
                        onClick={() =>
                          setMatchPairs((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                      >
                        <CloseIcon size={14} />
                      </button>
                    ) : (
                      <span
                        className="poly-pair-spacer"
                        style={{ width: '34px' }}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* FORMAT: TRUE OR FALSE */}
        {cardFormat === 'true_false' && (
          <>
            <div className="unified-card-section">
              <label
                className="unified-card-label"
                htmlFor="poly-tf-statement"
              >
                Statement
              </label>
              <textarea
                ref={questionInputRef}
                id="poly-tf-statement"
                className="unified-card-textarea"
                value={questionPrompt}
                onChange={(e) => setQuestionPrompt(e.target.value)}
                placeholder="Type or paste a statement to judge as True or False..."
              />
            </div>

            <hr className="unified-card-divider" />

            <div className="unified-card-section">
              <span className="unified-card-label">Correct Answer</span>
              <div
                className="tf-toggle-grid"
                role="radiogroup"
                aria-label="Statement truth value"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={isTrueAnswer}
                  className="tf-toggle-pill"
                  data-value="true"
                  data-selected={isTrueAnswer ? 'true' : 'false'}
                  onClick={() => setIsTrueAnswer(true)}
                >
                  {isTrueAnswer && <CheckIcon size={16} />}
                  <span>True</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={!isTrueAnswer}
                  className="tf-toggle-pill"
                  data-value="false"
                  data-selected={!isTrueAnswer ? 'true' : 'false'}
                  onClick={() => setIsTrueAnswer(false)}
                >
                  {!isTrueAnswer && <CheckIcon size={16} />}
                  <span>False</span>
                </button>
              </div>
            </div>
          </>
        )}

        {/* Integrated Card Footer Bar: Left (Format + Ghost Clear) · Right (Cancel + Tier 1 Save) */}
        <div
          className={`unified-card-footer${formatMenuOpen ? ' dropdown-elevated' : ''}`}
        >
          <div className="unified-card-footer-left">
            <div
              className="mode-switcher-wrap"
              data-open={formatMenuOpen ? 'true' : 'false'}
              ref={formatMenuRef}
            >
              <button
                type="button"
                className="mode-switcher-pill"
                aria-haspopup="menu"
                aria-expanded={formatMenuOpen}
                aria-label={`Card format: ${activeFormatMeta.shortLabel}`}
                onClick={() => setFormatMenuOpen((v) => !v)}
              >
                <span>{activeFormatMeta.shortLabel}</span>
                <ChevronDownIcon size={14} />
              </button>

              {formatMenuOpen &&
                (() => {
                  const formatMenuContent = (
                    <>
                      <button
                        ref={formatSheetDrag.backdropRef}
                        type="button"
                        className="mode-switcher-backdrop"
                        aria-label="Close card format menu"
                        onClick={() => setFormatMenuOpen(false)}
                      />
                      <div
                        ref={formatSheetDrag.sheetRef}
                        className="mode-switcher-menu mode-switcher-menu--up anim-pop-in"
                        role="menu"
                        aria-label="Select card format"
                      >
                        <div
                          className="mode-switcher-sheet-title mode-switcher-sheet-header modal-sheet-grab-zone"
                          aria-hidden="true"
                          {...formatSheetDrag.grabZoneProps}
                        >
                          Card Format
                        </div>
                        <div className="mode-switcher-list">
                          {CARD_FORMATS.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              role="menuitemradio"
                              aria-checked={cardFormat === item.id}
                              className="mode-switcher-item"
                              data-active={cardFormat === item.id ? 'true' : 'false'}
                              onClick={() => handleChooseFormat(item.id)}
                            >
                              <span>{item.label}</span>
                              {cardFormat === item.id && <CheckIcon size={14} />}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  )
                  return (
                    <MobileSheetPortal>{formatMenuContent}</MobileSheetPortal>
                  )
                })()}
            </div>

            <button
              type="button"
              className="btn-icon--ghost"
              disabled={!hasDraft}
              onClick={resetDraft}
              aria-label="Clear card draft"
              title="Clear draft"
            >
              <TrashIcon size={16} />
            </button>
          </div>

          <div className="unified-card-footer-right">
            {onCancel && (
              <button
                type="button"
                className="btn-ghost"
                style={{ minHeight: '40px' }}
                onClick={onCancel}
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              className="btn-pudding unified-card-save-btn"
              disabled={!canSubmit}
              onClick={() => void handleSubmit()}
            >
              {submitIcon === 'check' ? (
                <CheckIcon size={17} />
              ) : (
                <PlusIcon size={17} />
              )}
              <span>{submitLabel}</span>
              <span className="keycap">Ctrl+↵</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
