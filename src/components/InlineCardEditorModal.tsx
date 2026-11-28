import { useEffect } from 'react'
import type { Concept } from '../db/schema'
import { updateConceptContent } from '../db/dexie'
import { CloseIcon } from '../assets/purin'
import {
  PolymorphicCardForm,
  type PolymorphicCardValues,
} from './PolymorphicCardForm'

interface InlineCardEditorModalProps {
  concept: Concept
  onClose: () => void
}

export function InlineCardEditorModal({
  concept,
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
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inline-editor-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="surface-panel modal-sheet anim-pop-in"
        style={{ maxWidth: '680px' }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 'var(--space-4)',
          }}
        >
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
            className="btn-icon"
            onClick={onClose}
            aria-label="Close editor"
          >
            <CloseIcon />
          </button>
        </div>

        <PolymorphicCardForm
          initialConcept={concept}
          submitLabel="Save Changes"
          submitIcon="check"
          onCancel={onClose}
          onSubmit={handleSave}
        />
      </div>
    </div>
  )
}
