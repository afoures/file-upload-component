import { CopyObjectCommand, DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3'
import { z } from 'zod'

import { Bucket, s3 } from './s3'
import type { UploadedFile } from './uploaded-file'

/**
 * Per-field rules. The client asks for an upload target by field name; unknown names are refused.
 * `tiny` and `images-only` are deliberately stricter than their client-side props so the
 * "Failures" example can show the server refusing an upload.
 */
export const FIELD_RULES: Record<string, { maxSize: number; contentTypePrefix: string }> = {
  avatar: { maxSize: 5 * 1024 * 1024, contentTypePrefix: 'image/' },
  attachments: { maxSize: 20 * 1024 * 1024, contentTypePrefix: '' },
  photos: { maxSize: 15 * 1024 * 1024, contentTypePrefix: 'image/' },
  notes: { maxSize: 5 * 1024 * 1024, contentTypePrefix: '' },
  documents: { maxSize: 20 * 1024 * 1024, contentTypePrefix: '' },
  tiny: { maxSize: 100 * 1024, contentTypePrefix: '' },
  'images-only': { maxSize: 5 * 1024 * 1024, contentTypePrefix: 'image/' },
}

/** Stand-in for your auth: every request belongs to the same demo user. */
export async function requireUserId(): Promise<string> {
  return 'demo-user'
}

/** Scoped per user: a policy only lets you write inside your own folder. */
export const quarantinePrefix = (userId: string) => `quarantine/upload/${userId}/`

/** Where promoted files live. Readable through /api/uploads/file. */
export const userPrefix = (userId: string) => `users/${userId}/`

/** What the browser sends to /api/uploads/post and /api/uploads/put before each upload. */
const uploadRequest = z.object({
  field: z.string(),
  filename: z.string().max(1024),
  contentType: z.string().max(255),
  size: z.number().int(),
})

export type PreparedUpload = {
  /** Chosen by the server: the browser never picks where its file lands. */
  key: string
  contentType: string
  size: number
  maxSize: number
}

/**
 * Checks one upload request against its field's rules and picks the object key. Returns an error
 * `Response` (400, with a message the component shows on the file's row) when the file is refused.
 * The browser's `contentType` and `size` are only claims: the signed POST policy or PUT URL makes
 * S3 hold the upload to them.
 */
export async function prepareUpload(request: Request, userId: string): Promise<PreparedUpload | Response> {
  const parsed = uploadRequest.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Invalid upload request' }, { status: 400 })
  const { field, filename, size } = parsed.data
  const contentType = parsed.data.contentType || 'application/octet-stream'

  const rules = FIELD_RULES[field]
  if (!rules) return Response.json({ error: `Unknown upload field "${field}"` }, { status: 400 })
  if (size < 1) return Response.json({ error: `${filename} is empty` }, { status: 400 })
  if (size > rules.maxSize) {
    return Response.json({ error: `${filename} is larger than ${formatSize(rules.maxSize)}` }, { status: 400 })
  }
  if (!contentType.startsWith(rules.contentTypePrefix)) {
    return Response.json({ error: `${filename} isn't an accepted file type` }, { status: 400 })
  }

  const ext = /\.([a-z0-9]{1,10})$/i.exec(filename)?.[1]?.toLowerCase()
  const key = `${quarantinePrefix(userId)}${crypto.randomUUID()}${ext ? `.${ext}` : ''}`
  return { key, contentType, size, maxSize: rules.maxSize }
}

const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${Math.round(bytes / 1024 / 1024)} MB` : `${Math.round(bytes / 1024)} KB`

/**
 * Moves a file out of quarantine. Never trust the key from the form: it must sit in this
 * user's quarantine folder and must exist. Use S3's metadata, not the client's contentType.
 */
export async function promoteUpload(file: UploadedFile, userId: string, destinationPrefix: string) {
  const source = quarantinePrefix(userId)
  const name = file.key.slice(source.length)
  if (!file.key.startsWith(source) || !/^[\w-]+(\.[a-z0-9]+)?$/i.test(name)) {
    throw new Error('Invalid upload key')
  }

  const head = await s3.send(new HeadObjectCommand({ Bucket, Key: file.key })) // throws if missing
  // Check head.ContentLength / head.ContentType against your rules here; run a virus scan if needed.

  const key = `${destinationPrefix.replace(/\/?$/, '/')}${name}`
  await s3.send(new CopyObjectCommand({ Bucket, Key: key, CopySource: `${Bucket}/${file.key}` }))
  await s3.send(new DeleteObjectCommand({ Bucket, Key: file.key }))

  return { key, filename: file.filename, contentType: head.ContentType ?? 'application/octet-stream' }
}

/** Files restored from a saved record are already promoted: keep them if they belong to this user. */
export async function keepOrPromote(file: UploadedFile, userId: string, destinationPrefix: string) {
  if (file.key.startsWith(destinationPrefix.replace(/\/?$/, '/'))) {
    await s3.send(new HeadObjectCommand({ Bucket, Key: file.key })) // throws if it was forged
    return file
  }
  return promoteUpload(file, userId, destinationPrefix)
}
