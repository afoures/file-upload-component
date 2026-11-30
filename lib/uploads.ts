import { CopyObjectCommand, DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3'
import { z } from 'zod'

import {
  IMAGE_AND_PDF_TYPES,
  IMAGE_TYPES,
  SNIFF_BYTES,
  sniffType,
  typeFromFilename,
  type AllowedType,
} from './file-types'
import { Bucket, s3 } from './s3'
import type { UploadedFile } from './uploaded-file'

export type FieldRules = { maxSize: number; types: readonly AllowedType[] }

/**
 * Per-field rules, checked twice: before signing an upload (on what the browser declares) and when
 * promoting it (on the stored object itself). Unknown field names are refused.
 * `tiny` and `images-only` are deliberately stricter than their client-side props so the
 * "Failures" example can show the server refusing an upload.
 */
export const FIELD_RULES: Record<string, FieldRules> = {
  avatar: { maxSize: 5 * 1024 * 1024, types: IMAGE_TYPES },
  attachments: { maxSize: 20 * 1024 * 1024, types: IMAGE_AND_PDF_TYPES },
  photos: { maxSize: 15 * 1024 * 1024, types: IMAGE_TYPES },
  notes: { maxSize: 5 * 1024 * 1024, types: IMAGE_AND_PDF_TYPES },
  documents: { maxSize: 20 * 1024 * 1024, types: IMAGE_AND_PDF_TYPES },
  tiny: { maxSize: 100 * 1024, types: IMAGE_AND_PDF_TYPES },
  'images-only': { maxSize: 5 * 1024 * 1024, types: IMAGE_TYPES },
}

/** Stand-in for your auth: every request belongs to the same demo user. */
export async function requireUserId(): Promise<string> {
  return 'demo-user'
}

/**
 * Scoped per user: a policy only lets you write inside your own folder. Objects left here are
 * deleted by the bucket's lifecycle rule (scripts/setup-s3.mjs), so a form must be submitted
 * within a day of its uploads.
 */
export const quarantinePrefix = (userId: string) => `quarantine/upload/${userId}/`

/** Where promoted files live. Readable through /api/uploads/file. */
export const userPrefix = (userId: string) => `users/${userId}/`

const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${Math.round(bytes / 1024 / 1024)} MB` : `${Math.round(bytes / 1024)} KB`

const describeTypes = (types: readonly AllowedType[]) =>
  types.every((type) => type.startsWith('image/')) ? 'an image' : 'an image or a PDF'

/* -------------------------------------------------------------------------------------------------
 * Before upload: sign one file
 * -----------------------------------------------------------------------------------------------*/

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
  contentType: AllowedType
  size: number
  maxSize: number
}

/**
 * Checks one upload request against its field's rules and picks the object key. Returns an error
 * `Response` (400, with a message the component shows on the file's row) when the file is refused.
 * The browser's `contentType` and `size` are only claims: the signed POST policy or PUT URL makes
 * S3 hold the upload to them, and `promoteUploads` checks the stored bytes.
 */
export async function prepareUpload(request: Request, userId: string): Promise<PreparedUpload | Response> {
  const parsed = uploadRequest.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Invalid upload request' }, { status: 400 })
  const { field, filename, size } = parsed.data
  // Browsers send no type for some files (e.g. HEIC on Chrome): fall back to the extension.
  const declared = parsed.data.contentType.toLowerCase()
  const contentType = declared && declared !== 'application/octet-stream' ? declared : typeFromFilename(filename)

  const rules = FIELD_RULES[field]
  if (!rules) return Response.json({ error: `Unknown upload field "${field}"` }, { status: 400 })
  if (size < 1) return Response.json({ error: `${filename} is empty` }, { status: 400 })
  if (size > rules.maxSize) {
    return Response.json({ error: `${filename} is larger than ${formatSize(rules.maxSize)}` }, { status: 400 })
  }
  if (!contentType || !rules.types.includes(contentType as AllowedType)) {
    return Response.json({ error: `${filename} isn't ${describeTypes(rules.types)}` }, { status: 400 })
  }

  const ext = /\.([a-z0-9]{1,10})$/i.exec(filename)?.[1]?.toLowerCase()
  const key = `${quarantinePrefix(userId)}${crypto.randomUUID()}${ext ? `.${ext}` : ''}`
  return { key, contentType: contentType as AllowedType, size, maxSize: rules.maxSize }
}

/* -------------------------------------------------------------------------------------------------
 * On submit: check and promote the files a form refers to
 * -----------------------------------------------------------------------------------------------*/

/** A file from the submitted form, with the field whose rules apply to it. */
export type PromotionEntry = { field: string; file: UploadedFile }

/** Files the user has to replace, as messages per form field (ready for Conform's `fieldErrors`). */
export class UploadRejectedError extends Error {
  constructor(readonly fieldErrors: Record<string, string[]>) {
    super('Some uploads were refused')
    this.name = 'UploadRejectedError'
  }
}

export type Promotion = {
  /** The promoted files, in the order of the entries. `contentType` is the sniffed type. */
  files: UploadedFile[]
  /** Call once the files are saved: deletes the quarantined originals. */
  commit: () => Promise<void>
  /** Call if saving fails: deletes the copies, so the form can be submitted again as is. */
  rollback: () => Promise<void>
}

const isNotFound = (error: unknown) =>
  (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode === 404

/** Deletes keys, logging instead of throwing: leftovers in quarantine expire on their own. */
async function deleteKeys(keys: string[]) {
  if (keys.length === 0) return
  try {
    const { Errors } = await s3.send(
      new DeleteObjectsCommand({ Bucket, Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true } }),
    )
    if (Errors?.length) console.error('Could not delete uploads', Errors)
  } catch (error) {
    console.error('Could not delete uploads', error)
  }
}

/**
 * Checks one quarantined file against its field's rules. Never trusts the form: the key must sit in
 * this user's quarantine folder, the object must exist, and its size and real type (from its first
 * bytes, not the declared Content-Type) must be allowed. Returns a user-facing message on refusal.
 */
async function inspect(file: UploadedFile, userId: string, rules: FieldRules) {
  const source = quarantinePrefix(userId)
  const name = file.key.slice(source.length)
  if (!file.key.startsWith(source) || !/^[\w-]+(\.[a-z0-9]+)?$/i.test(name)) {
    return { error: `${file.filename} is not a valid upload` }
  }

  let size: number | undefined
  try {
    size = (await s3.send(new HeadObjectCommand({ Bucket, Key: file.key }))).ContentLength
  } catch (error) {
    if (isNotFound(error)) return { error: `${file.filename} has expired, please upload it again` }
    throw error
  }
  if (!size || size < 1) return { error: `${file.filename} is empty` }
  if (size > rules.maxSize) return { error: `${file.filename} is larger than ${formatSize(rules.maxSize)}` }

  const head = await s3.send(new GetObjectCommand({ Bucket, Key: file.key, Range: `bytes=0-${SNIFF_BYTES - 1}` }))
  const type = sniffType(await head.Body!.transformToByteArray())
  if (!type || !rules.types.includes(type)) {
    return { error: `${file.filename} isn't ${describeTypes(rules.types)}` }
  }
  return { name, type }
}

/**
 * Moves the files a form refers to out of quarantine, all or nothing:
 *  1. Every file is checked first (`inspect`). If any is refused, nothing is copied and an
 *     `UploadRejectedError` lists them per field.
 *  2. Files are copied to `destinationPrefix`, with the sniffed Content-Type. If a copy fails,
 *     the copies already made are deleted and the error is rethrown.
 *  3. The quarantined originals stay until `commit()`, so a failed save (`rollback()`) leaves the
 *     form's keys valid and the user can simply submit again.
 * Files already under `destinationPrefix` (restored from a saved record) are kept as they are.
 */
export async function promoteUploads(
  userId: string,
  destinationPrefix: string,
  entries: PromotionEntry[],
): Promise<Promotion> {
  const destination = destinationPrefix.replace(/\/?$/, '/')

  const checked = await Promise.all(
    entries.map(async (entry) => {
      if (entry.file.key.startsWith(destination)) {
        try {
          await s3.send(new HeadObjectCommand({ Bucket, Key: entry.file.key }))
          return { entry, kept: true as const }
        } catch (error) {
          if (isNotFound(error)) return { entry, error: `${entry.file.filename} no longer exists` }
          throw error
        }
      }
      const rules = FIELD_RULES[entry.field]
      if (!rules) throw new Error(`No upload rules for field "${entry.field}"`)
      return { entry, ...(await inspect(entry.file, userId, rules)) }
    }),
  )

  const fieldErrors: Record<string, string[]> = {}
  for (const result of checked) {
    if ('error' in result && result.error) (fieldErrors[result.entry.field] ??= []).push(result.error)
  }
  if (Object.keys(fieldErrors).length) throw new UploadRejectedError(fieldErrors)

  const copies = await Promise.allSettled(
    checked.map(async (result): Promise<{ file: UploadedFile; copied?: string; source?: string }> => {
      const { file } = result.entry
      if ('kept' in result) return { file }
      const { name, type } = result as { name: string; type: AllowedType }
      const key = `${destination}${name}`
      await s3.send(
        new CopyObjectCommand({
          Bucket,
          Key: key,
          CopySource: `${Bucket}/${file.key}`,
          MetadataDirective: 'REPLACE', // store the sniffed type, not the one the browser declared
          ContentType: type,
        }),
      )
      return { file: { key, filename: file.filename, contentType: type }, copied: key, source: file.key }
    }),
  )

  const done = copies.flatMap((copy) => (copy.status === 'fulfilled' ? [copy.value] : []))
  const copied = done.flatMap((copy) => (copy.copied ? [copy.copied] : []))
  const failed = copies.find((copy) => copy.status === 'rejected')
  if (failed) {
    await deleteKeys(copied)
    throw failed.reason
  }

  return {
    files: done.map((copy) => copy.file),
    commit: () => deleteKeys(done.flatMap((copy) => (copy.source ? [copy.source] : []))),
    rollback: () => deleteKeys(copied),
  }
}
