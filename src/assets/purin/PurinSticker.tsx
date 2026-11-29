import type { CSSProperties } from 'react'
import {
  PURIN_STICKERS,
  type PurinStickerAnimation,
  type PurinStickerName,
} from './stickers'

const ANIMATION_CLASS_MAP: Record<PurinStickerAnimation, string> = {
  megaphone: 'anim-sticker-megaphone',
  relax: 'anim-sticker-relax',
  graduate: 'anim-sticker-graduate',
  march: 'anim-sticker-march',
  float: 'anim-sticker-float',
  emblem: 'anim-sticker-emblem',
  none: '',
}

const DEFAULT_ALT_MAP: Record<PurinStickerName, string> = {
  'quiz-loading': 'Pompompurin cheering with a megaphone',
  relaxing: 'Pompompurin relaxing with headphones',
  school: 'Pompompurin walking with a school backpack',
  graduate: 'Pompompurin celebrating graduation with a bouquet',
  'study-icon': 'Pompompurin studying with books and snacks',
  studying: 'Pompompurin writing study notes',
}

export interface PurinStickerProps {
  name: PurinStickerName
  /** Height of the sticker (number in px or CSS length like clamp(...)). Width scales naturally. */
  size?: number | string
  width?: number | string
  height?: number | string
  animation?: PurinStickerAnimation
  /** Horizontally mirror the artwork cleanly without conflicting with keyframe transforms. */
  flipX?: boolean
  /** Accessible alt text. Omit or set decorative=true for purely decorative placements. */
  alt?: string
  decorative?: boolean
  className?: string
  style?: CSSProperties
}

export function PurinSticker({
  name,
  size,
  width,
  height,
  animation = 'none',
  flipX = false,
  alt,
  decorative = false,
  className,
  style,
}: PurinStickerProps) {
  const src = PURIN_STICKERS[name]
  const animClass = ANIMATION_CLASS_MAP[animation]
  const isDecorative = decorative || alt === ''
  const resolvedAlt = isDecorative ? '' : (alt ?? DEFAULT_ALT_MAP[name])

  const resolvedHeight =
    height !== undefined
      ? height
      : size !== undefined
        ? typeof size === 'number'
          ? `${size}px`
          : size
        : undefined
  const resolvedWidth =
    width !== undefined
      ? typeof width === 'number'
        ? `${width}px`
        : width
      : 'auto'

  const imgStyle: CSSProperties = {
    height: resolvedHeight,
    width: resolvedWidth,
    ...(!flipX ? style : undefined),
    ...(flipX ? { transform: 'scaleX(-1)' } : undefined),
  }

  if (flipX) {
    const wrapClasses = ['purin-sticker-wrap', animClass, className]
      .filter(Boolean)
      .join(' ')
    return (
      <span
        className={wrapClasses}
        style={style}
        aria-hidden={isDecorative ? true : undefined}
      >
        <img
          src={src}
          alt={resolvedAlt}
          aria-hidden={isDecorative ? true : undefined}
          decoding="async"
          draggable={false}
          className="purin-sticker"
          style={imgStyle}
        />
      </span>
    )
  }

  const imgClasses = ['purin-sticker', animClass, className]
    .filter(Boolean)
    .join(' ')

  return (
    <img
      src={src}
      alt={resolvedAlt}
      aria-hidden={isDecorative ? true : undefined}
      decoding="async"
      draggable={false}
      className={imgClasses}
      style={imgStyle}
    />
  )
}
