import { PurinSticker } from './PurinSticker'

interface PurinBrandMarkProps {
  size?: number
}

/**
 * Crisp 34x34 circular custard Pompompurin brand emblem for the sidebar header
 * and mobile top bar, featuring the trimmed purin_studying sticker with hover wiggle.
 */
export function PurinBrandMark({ size = 34 }: PurinBrandMarkProps) {
  const innerSize = Math.max(20, size - 6)
  return (
    <span
      className="purin-brand-badge"
      style={{ width: `${size}px`, height: `${size}px` }}
      aria-hidden="true"
    >
      <PurinSticker
        name="studying"
        size={innerSize}
        animation="emblem"
        decorative
      />
    </span>
  )
}
