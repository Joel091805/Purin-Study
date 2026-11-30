import { useEffect } from 'react'
import type { Concept } from '../db/schema'
import { updateConceptContent } from '../db/dexie'
import { CloseIcon } from '../assets/purin'
import {
  PolymorphicCardForm,
  type PolymorphicCardValues,
} from './PolymorphicCardForm'
import { Portal } from './Portal'

interface InlineCardEditorModalProps {
  concept: Concept
  onOpenAiSettings?: () => void
  onClose: () => void
}

export function InlineCardEditorModal({
  concept,
  onOpenAiSettings,
  onClose,
}: InlineCardEditorModalProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const handleSave = async (values: PolymorphicCardValues) => {
    await updateConceptContent(concept.id, {
      coreTerm: values.coreTerm || concept.coreTerm,
      questionPrompt: values.questionPrompt,
      idealAnswer: values.idealAnswer,
      imageDataUrl: values.imageDataUrl,
      cardFormat: values.cardFormat,
      clozeSentence: values.clozeSentence,
      plausibleDistractors: values.plausibleDistractors,
      orderedItems: values.orderedItems,
      matchPairs: values.matchPairs,
      isTrueAnswer: values.isTrueAnswer,
      remediationNote:
        values.remediationNote !== undefined
          ? values.remediationNote
          : concept.remediationNote,
      sourceDocHash: concept.sourceDocHash,
    })
    onClose()
  }

  return (
    <Portal>
      <div
        className="modal-backdrop quiz-settings-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="inline-editor-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose()
        }}
      >
        <div
          className="card-stationery stationery-modal stationery-modal--sheet anim-pop-in"
          style={{ maxWidth: '680px' }}
        >
          <div className="modal-header">
            <h2
              id="inline-editor-title"
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 900,
                fontSize: 'var(--text-xl)',
              }}
            >
              Edit Card
            </h2>
            <button
              type="button"
              className="btn-icon--ghost"
              onClick={onClose}
              aria-label="Close editor"
            >
              <CloseIcon />
            </button>
          </div>

          <div className="modal-body">
            <PolymorphicCardForm
              initialConcept={concept}
              submitLabel="Save Changes"
              submitIcon="check"
              onOpenAiSettings={onOpenAiSettings}
              onSubmit={handleSave}
            />
          </div>
        </div>
      </div>
    </Portal>
  )
}
