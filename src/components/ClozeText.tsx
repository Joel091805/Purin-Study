import { Fragment } from 'react'

interface ClozeTextProps {
  text: string
  reveal: boolean
}

const CLOZE_REGEX = /\{\{c\d+::([^}]+)\}\}/g

/**
 * Renders text containing {{c1::target}} cloze markers using .pill-cloze.
 */
export function ClozeText({ text, reveal }: ClozeTextProps) {
  const parts: Array<{ type: 'text' | 'cloze'; value: string }> = []
  let lastIndex = 0

  for (const match of text.matchAll(CLOZE_REGEX)) {
    const matchIndex = match.index ?? 0
    if (matchIndex > lastIndex) {
      parts.push({ type: 'text', value: text.slice(lastIndex, matchIndex) })
    }
    parts.push({ type: 'cloze', value: match[1] })
    lastIndex = matchIndex + match[0].length
  }

  if (lastIndex < text.length) {
    parts.push({ type: 'text', value: text.slice(lastIndex) })
  }

  return (
    <>
      {parts.map((part, idx) =>
        part.type === 'cloze' ? (
          <span key={idx} className="pill-cloze">
            {reveal ? part.value : '•••••'}
          </span>
        ) : (
          <Fragment key={idx}>{part.value}</Fragment>
        ),
      )}
    </>
  )
}
