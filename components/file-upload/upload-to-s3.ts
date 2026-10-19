export class S3UploadError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message)
    this.name = 'S3UploadError'
  }
}

/** S3 escapes its error messages, e.g. `[&quot;starts-with&quot;, …]`. */
const decodeXml = (text: string) =>
  text.replace(/&(quot|apos|lt|gt|amp);/g, (_, entity: string) => XML_ENTITIES[entity])
const XML_ENTITIES: Record<string, string> = { quot: '"', apos: "'", lt: '<', gt: '>', amp: '&' }

type UploadToS3Options = {
  url: string
  /** Policy fields + per-file `key` and `Content-Type`. */
  fields: Record<string, string>
  file: File
  signal?: AbortSignal
  onProgress?: (progress: number) => void
}

/**
 * Uploads a file with an S3 POST policy. Uses XHR instead of fetch because
 * fetch still has no upload progress events.
 */
export function uploadToS3({ url, fields, file, signal, onProgress }: UploadToS3Options) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Upload aborted', 'AbortError'))

    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total)
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve()
      // S3 answers with <Error><Code>…</Code><Message>…</Message></Error>
      const code = /<Code>(.*?)<\/Code>/.exec(xhr.responseText)?.[1]
      const message = /<Message>(.*?)<\/Message>/.exec(xhr.responseText)?.[1]
      reject(new S3UploadError(message ? decodeXml(message) : `Upload failed (${xhr.status})`, xhr.status, code))
    }
    xhr.onerror = () => reject(new Error('Network error during upload'))
    xhr.onabort = () => reject(new DOMException('Upload aborted', 'AbortError'))
    signal?.addEventListener('abort', () => xhr.abort(), { once: true })

    const body = new FormData()
    for (const [name, value] of Object.entries(fields)) body.append(name, value)
    // S3 ignores every field after `file`, so it must be appended last.
    body.append('file', file)
    xhr.send(body)
  })
}
