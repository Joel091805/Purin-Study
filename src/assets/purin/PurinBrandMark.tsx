import { PurinSticker } from './PurinSticker'

interface PurinBrandMarkProps {
  /** Outer diameter of the circular crest in px (defaults to 34 for nav headers; 136 for hero splash). */
  size?: number
  /** Disable hover wiggle when mounted inside choreographed splash animations. */
  disableHoverWiggle?: boolean
  className?: string
}

/**
 * Scalable circular custard Pompompurin brand emblem for the sidebar header,
 * mobile top bar (34px), and hero cold-launch intro crest (136px).
 */
export function PurinBrandMark({
  size = 34,
  disableHoverWiggle = false,
  className,
}: PurinBrandMarkProps) {
  const isHero = size >= 96
  const borderPx = isHero ? 3 : 2
  const paddingPx = isHero ? Math.round(size * 0.065) : 2
  const innerSize = Math.max(
    20,
    isHero ? Math.round(size * 0.78) : size - 6,
  )

  const badgeClasses = [
    'purin-brand-badge',
    isHero ? 'purin-brand-badge--hero' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <span
      className={badgeClasses}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderWidth: `${borderPx}px`,
        padding: `${paddingPx}px`,
      }}
      aria-hidden="true"
    >
      <PurinSticker
        name="studying"
        size={innerSize}
        animation={disableHoverWiggle ? 'none' : 'emblem'}
        decorative
        style={{ maxWidth: '100%', maxHeight: '100%' }}
      />
    </span>
  )
}
