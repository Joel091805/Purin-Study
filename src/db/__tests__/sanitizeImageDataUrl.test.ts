import { describe, expect, it } from 'vitest'
import { MAX_IMAGE_DATA_URL_LENGTH, sanitizeImageDataUrl } from '../dexie'

describe('sanitizeImageDataUrl', () => {
  it('accepts valid jpeg, png, and webp base64 data URLs', () => {
    const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD='
    const png =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    const webp = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA='

    expect(sanitizeImageDataUrl(jpeg)).toBe(jpeg)
    expect(sanitizeImageDataUrl(png)).toBe(png)
    expect(sanitizeImageDataUrl(webp)).toBe(webp)
    expect(sanitizeImageDataUrl(`  ${png}  `)).toBe(png)
  })

  it('rejects svg+xml, remote http(s), javascript:, malformed, oversized, and non-string values', () => {
    expect(
      sanitizeImageDataUrl(
        'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+',
      ),
    ).toBeUndefined()
    expect(
      sanitizeImageDataUrl('https://example.com/diagram.png'),
    ).toBeUndefined()
    expect(
      sanitizeImageDataUrl('http://example.com/diagram.jpg'),
    ).toBeUndefined()
    expect(sanitizeImageDataUrl('javascript:alert(1)')).toBeUndefined()
    expect(
      sanitizeImageDataUrl('data:image/png;base64,not valid base64!'),
    ).toBeUndefined()
    expect(
      sanitizeImageDataUrl('data:image/gif;base64,R0lGODlhAQABAAAAACw='),
    ).toBeUndefined()
    expect(sanitizeImageDataUrl('')).toBeUndefined()
    expect(sanitizeImageDataUrl(null)).toBeUndefined()
    expect(sanitizeImageDataUrl(undefined)).toBeUndefined()
    expect(sanitizeImageDataUrl(12345)).toBeUndefined()

    const prefix = 'data:image/png;base64,'
    const oversized = `${prefix}${'A'.repeat(MAX_IMAGE_DATA_URL_LENGTH - prefix.length + 1)}`
    expect(sanitizeImageDataUrl(oversized)).toBeUndefined()

    const maxAllowed = `${prefix}${'A'.repeat(MAX_IMAGE_DATA_URL_LENGTH - prefix.length)}`
    expect(sanitizeImageDataUrl(maxAllowed)).toBe(maxAllowed)
  })
})
