/** The first bytes of each kind of file, for tests. */
const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(parts.flatMap((part) => (typeof part === 'string' ? [...part].map((c) => c.charCodeAt(0)) : part)))

export const SAMPLES = {
  jpeg: bytes([0xff, 0xd8, 0xff, 0xe0], 'JFIF'),
  png: bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'IHDR'),
  gif: bytes('GIF89a', [1, 0]),
  webp: bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8 '),
  avif: bytes([0, 0, 0, 0x20], 'ftypavif'),
  heic: bytes([0, 0, 0, 0x18], 'ftypheic'),
  heif: bytes([0, 0, 0, 0x18], 'ftypmif1'),
  pdf: bytes('%PDF-1.7\n'),
  html: bytes('<!doctype html><script>'),
  svg: bytes('<svg xmlns="http://www.w3.org/2000/svg">'),
  mp4: bytes([0, 0, 0, 0x18], 'ftypisom'),
  truncatedPng: bytes([0x89, 0x50]),
}
