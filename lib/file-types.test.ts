import { describe, expect, it } from 'vitest'

import { acceptFor, IMAGE_TYPES, PDF_TYPES, sniffType, typeFromFilename } from './file-types'
import { SAMPLES } from './test-samples'

describe('sniffType', () => {
  it.each([
    ['jpeg', 'image/jpeg'],
    ['png', 'image/png'],
    ['gif', 'image/gif'],
    ['webp', 'image/webp'],
    ['avif', 'image/avif'],
    ['heic', 'image/heic'],
    ['heif', 'image/heif'],
    ['pdf', 'application/pdf'],
  ] as const)('detects %s', (sample, type) => {
    expect(sniffType(SAMPLES[sample])).toBe(type)
  })

  it.each(['html', 'svg', 'mp4'] as const)('refuses %s', (sample) => {
    expect(sniffType(SAMPLES[sample])).toBeUndefined()
  })

  it('refuses an empty or truncated file', () => {
    expect(sniffType(new Uint8Array())).toBeUndefined()
    expect(sniffType(SAMPLES.truncatedPng)).toBeUndefined()
  })
})

describe('typeFromFilename', () => {
  it('maps known extensions, case-insensitively', () => {
    expect(typeFromFilename('IMG_0001.HEIC')).toBe('image/heic')
    expect(typeFromFilename('scan.final.pdf')).toBe('application/pdf')
    expect(typeFromFilename('photo.jpeg')).toBe('image/jpeg')
  })

  it('returns undefined for anything else', () => {
    expect(typeFromFilename('logo.svg')).toBeUndefined()
    expect(typeFromFilename('README')).toBeUndefined()
  })
})

describe('acceptFor', () => {
  it('lists MIME types and extensions', () => {
    expect(acceptFor(PDF_TYPES)).toBe('application/pdf,.pdf')
    expect(acceptFor(IMAGE_TYPES)).toContain('image/heic,.heic')
    expect(acceptFor(IMAGE_TYPES)).not.toContain('svg')
  })
})
