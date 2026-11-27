import { useEffect, useRef, useState } from 'react'
import type { Concept } from '../db/schema'
import { updateConceptContent } from '../db/dexie'
import { CheckIcon, CloseIcon } from '../assets/purin'

interface InlineCardEditorModalProps {
  concept: Concept
  onClose: () => void
}

export function InlineCardEditorModal({
  concept,
  onClose,
}: InlineCardEditorModalProps) {
  const [coreTerm, setCoreTerm] = useState(concept.coreTerm)
  const [questionPrompt, setQuestionPrompt] = useState(concept.questionPrompt)
  const [idealAnswer, setIdealAnswer] = useState(concept.idealAnswer)
  const [clozeSentence, setClozeSentence] = useState(concept.clozeSentence)
  const [remediationNote, setRemediationNote] = useState(concept.remediationNote)
  const [saving, setSaving] = useState(false)
  const clozeRef = useRef<HTMLTextAreaElement | null>(null)

  const handleWrapCloze = () => {
    const el = clozeRef.current
    if (!el) return
    const start = el.selectionStart
    const end = el.selectionEnd
    if (start === end) return

    const selected = clozeSentence.slice(start, end)
    const wrapped = `{{c1::${selected}}}`
    const nextValue =
      clozeSentence.slice(0, start) + wrapped + clozeSentence.slice(end)
    setClozeSentence(nextValue)

    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(start, start + wrapped.length)
    })
  }

  const handleSave = async () => {
    if (!questionPrompt.trim() || !idealAnswer.trim() || saving) return
    setSaving(true)
    try {
      await updateConceptContent(concept.id, {
        coreTerm: coreTerm.trim() || questionPrompt.trim().slice(0, 60),
        questionPrompt: questionPrompt.trim(),
        idealAnswer: idealAnswer.trim(),
        clozeSentence: clozeSentence.trim(),
        remediationNote: remediationNote.trim(),
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault()
        void handleSave()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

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
      <div className="card-stationery modal-sheet anim-pop-in">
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
            Quick Edit Card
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

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div>
            <label className="field-label" htmlFor="edit-core-term">
              <span>Core Term</span>
            </label>
            <input
              id="edit-core-term"
              type="text"
              className="input-stationery"
              value={coreTerm}
              onChange={(e) => setCoreTerm(e.target.value)}
            />
          </div>

          <div>
            <label className="field-label" htmlFor="edit-prompt">
              <span>Front / Question Prompt</span>
            </label>
            <textarea
              id="edit-prompt"
              className="textarea-stationery"
              value={questionPrompt}
              onChange={(e) => setQuestionPrompt(e.target.value)}
            />
          </div>

          <div>
            <label className="field-label" htmlFor="edit-answer">
              <span>Ideal Answer</span>
            </label>
            <textarea
              id="edit-answer"
              className="textarea-stationery"
              value={idealAnswer}
              onChange={(e) => setIdealAnswer(e.target.value)}
            />
          </div>

          <div>
            <div className="field-label">
              <label htmlFor="edit-cloze">Cloze Sentence (optional)</label>
              <button
                type="button"
                className="btn-stationery"
                style={{ minHeight: '30px', padding: '0 10px', fontSize: 'var(--text-xs)' }}
                onClick={handleWrapCloze}
              >
                Wrap {'{{c1::word}}'}
              </button>
            </div>
            <textarea
              ref={clozeRef}
              id="edit-cloze"
              className="textarea-stationery"
              style={{ minHeight: '68px' }}
              value={clozeSentence}
              onChange={(e) => setClozeSentence(e.target.value)}
              placeholder="Highlight a word and click Wrap {{c1::word}}"
            />
          </div>

          <div>
            <label className="field-label" htmlFor="edit-remediation">
              <span>Pudding Break Hint</span>
            </label>
            <textarea
              id="edit-remediation"
              className="textarea-stationery"
              style={{ minHeight: '68px' }}
              value={remediationNote}
              onChange={(e) => setRemediationNote(e.target.value)}
              placeholder="1–2 sentence intuition shown when you miss this card"
            />
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 'var(--space-3)',
              marginTop: 'var(--space-2)',
            }}
          >
            <button type="button" className="btn-stationery" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-pudding"
              disabled={!questionPrompt.trim() || !idealAnswer.trim() || saving}
              onClick={() => void handleSave()}
            >
              <CheckIcon />
              <span>Save Changes</span>
              <span className="keycap">Ctrl+↵</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
