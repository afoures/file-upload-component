/**
 * The file types this app accepts: raster images and PDFs. Client-safe (no S3 or Node imports),
 * so forms can build their `accept` from the same lists the server checks.
 * SVG is left out on purpose: it can carry scripts.
 */
export const IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/heic',
  'image/heif',
] as const
export const PDF_TYPES = ['application/pdf'] as const
export const IMAGE_AND_PDF_TYPES = [...IMAGE_TYPES, ...PDF_TYPES] as const

export type AllowedType = (typeof IMAGE_AND_PDF_TYPES)[number]

const EXTENSIONS: Record<AllowedType, string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/gif': ['.gif'],
  'image/webp': ['.webp'],
  'image/avif': ['.avif'],
  'image/heic': ['.heic'],
  'image/heif': ['.heif'],
  'application/pdf': ['.pdf'],
}

/**
 * For `<FileUpload.Root accept>`. Lists extensions too: some browsers give HEIC files no type,
 * and the picker would grey them out with MIME types alone.
 */
export const acceptFor = (types: readonly AllowedType[]) =>
  types.flatMap((type) => [type, ...EXTENSIONS[type]]).join(',')

/** The type to sign when the browser sent none (e.g. HEIC on Chrome): guessed from the extension. */
export function typeFromFilename(filename: string): AllowedType | undefined {
  const ext = /\.[a-z0-9]+$/i.exec(filename)?.[0]?.toLowerCase()
  if (!ext) return undefined
  return (Object.keys(EXTENSIONS) as AllowedType[]).find((type) => EXTENSIONS[type].includes(ext))
}

/** How many leading bytes `sniffType` needs. */
export const SNIFF_BYTES = 32

const ascii = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end))

/**
 * The real type of a file, from its first bytes ("magic numbers"), or undefined if it is none of
 * the allowed types. This is what the server trusts, not the Content-Type the browser declared.
 */
export function sniffType(bytes: Uint8Array): AllowedType | undefined {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, i) => bytes[i] === byte)) {
    return 'image/png'
  }
  const head = ascii(bytes, 0, 6)
  if (head === 'GIF87a' || head === 'GIF89a') return 'image/gif'
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') return 'image/webp'
  if (ascii(bytes, 0, 5) === '%PDF-') return 'application/pdf'
  // ISO-BMFF ("ftyp" box at offset 4): the major brand tells AVIF from HEIC / HEIF.
  if (ascii(bytes, 4, 8) === 'ftyp') {
    const brand = ascii(bytes, 8, 12)
    if (brand === 'avif' || brand === 'avis') return 'image/avif'
    if (['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx'].includes(brand)) return 'image/heic'
    if (brand === 'mif1' || brand === 'msf1') return 'image/heif'
  }
  return undefined
}
