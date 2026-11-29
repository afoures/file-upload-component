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

/**
 * Where and how one file goes, as returned by your server for that file. The server picks `key`.
 *  - POST: a presigned POST policy. `fields` are sent as form fields before the file.
 *  - PUT: a presigned URL. `headers` must be sent as-is (they are part of the signature).
 */
export type UploadTarget =
  | { method: 'POST'; url: string; fields: Record<string, string>; key: string }
  | { method: 'PUT'; url: string; headers?: Record<string, string>; key: string }

type UploadToS3Options = {
  target: UploadTarget
  file: File
  signal?: AbortSignal
  onProgress?: (progress: number) => void
}

/**
 * Uploads a file to a presigned POST policy or PUT URL. Uses XHR instead of fetch because
 * fetch still has no upload progress events.
 */
export function uploadToS3({ target, file, signal, onProgress }: UploadToS3Options) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Upload aborted', 'AbortError'))

    const xhr = new XMLHttpRequest()
    xhr.open(target.method, target.url)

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

    if (target.method === 'PUT') {
      for (const [name, value] of Object.entries(target.headers ?? {})) xhr.setRequestHeader(name, value)
      xhr.send(file) // raw body; the browser sets Content-Length
      return
    }

    const body = new FormData()
    for (const [name, value] of Object.entries(target.fields)) body.append(name, value)
    // S3 ignores every field after `file`, so it must be appended last.
    body.append('file', file)
    xhr.send(body)
  })
}
