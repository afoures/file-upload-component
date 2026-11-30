import {
  CopyObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SAMPLES } from './test-samples'
import { prepareUpload, promoteUploads, UploadRejectedError } from './uploads'

/* An in-memory bucket standing in for S3: just the commands lib/uploads.ts sends. */
const bucket = new Map<string, { body: Uint8Array; contentType?: string }>()
const failingCopies = new Set<string>()

vi.mock('./s3', () => ({
  Bucket: 'uploads',
  s3: {
    async send(command: { input: Record<string, unknown> }) {
      const input = command.input
      const notFound = () => Object.assign(new Error('NotFound'), { $metadata: { httpStatusCode: 404 } })
      if (command instanceof HeadObjectCommand) {
        const object = bucket.get(input.Key as string)
        if (!object) throw notFound()
        return { ContentLength: object.body.length, ContentType: object.contentType }
      }
      if (command instanceof GetObjectCommand) {
        const object = bucket.get(input.Key as string)
        if (!object) throw notFound()
        const [, start, end] = /bytes=(\d+)-(\d+)/.exec(input.Range as string)!.map(Number)
        return { Body: { transformToByteArray: async () => object.body.slice(start, end + 1) } }
      }
      if (command instanceof CopyObjectCommand) {
        const source = (input.CopySource as string).replace(/^uploads\//, '')
        if (failingCopies.has(source)) throw new Error('InternalError')
        const object = bucket.get(source)
        if (!object) throw notFound()
        bucket.set(input.Key as string, { body: object.body, contentType: input.ContentType as string })
        return {}
      }
      if (command instanceof DeleteObjectsCommand) {
        for (const { Key } of (input.Delete as { Objects: { Key: string }[] }).Objects) bucket.delete(Key)
        return {}
      }
      throw new Error(`Unexpected command ${command.constructor.name}`)
    },
  },
}))

const USER = 'demo-user'
const Q = `quarantine/upload/${USER}/`
const DEST = `users/${USER}/reports/r1`

/** Puts `body` (padded to `size` bytes) in quarantine and returns the form value pointing at it. */
function upload(name: string, body: Uint8Array, { size = body.length, contentType = 'image/png', filename = name } = {}) {
  const padded = new Uint8Array(size)
  padded.set(body.subarray(0, size))
  bucket.set(`${Q}${name}`, { body: padded, contentType })
  return { key: `${Q}${name}`, filename, contentType }
}

const request = (body: unknown) =>
  new Request('http://test/api/uploads/post', { method: 'POST', body: JSON.stringify(body) })

beforeEach(() => {
  bucket.clear()
  failingCopies.clear()
})

describe('prepareUpload', () => {
  it('picks a key in the user quarantine, keeping the extension', async () => {
    const result = await prepareUpload(
      request({ field: 'attachments', filename: 'Scan.PDF', contentType: 'application/pdf', size: 1000 }),
      USER,
    )
    expect(result).toMatchObject({ contentType: 'application/pdf', size: 1000, maxSize: 20 * 1024 * 1024 })
    expect((result as { key: string }).key).toMatch(new RegExp(`^${Q}[0-9a-f-]{36}\\.pdf$`))
  })

  it('guesses the type from the extension when the browser sent none', async () => {
    const result = await prepareUpload(
      request({ field: 'photos', filename: 'IMG_1.heic', contentType: '', size: 10 }),
      USER,
    )
    expect(result).toMatchObject({ contentType: 'image/heic' })
  })

  it.each([
    [{ field: 'attachments', filename: 'logo.svg', contentType: 'image/svg+xml', size: 10 }, "logo.svg isn't an image or a PDF"],
    [{ field: 'attachments', filename: 'a.docx', contentType: '', size: 10 }, "a.docx isn't an image or a PDF"],
    [{ field: 'avatar', filename: 'cv.pdf', contentType: 'application/pdf', size: 10 }, "cv.pdf isn't an image"],
    [{ field: 'tiny', filename: 'big.png', contentType: 'image/png', size: 200 * 1024 }, 'big.png is larger than 100 KB'],
    [{ field: 'tiny', filename: 'empty.png', contentType: 'image/png', size: 0 }, 'empty.png is empty'],
    [{ field: 'nope', filename: 'a.png', contentType: 'image/png', size: 1 }, 'Unknown upload field "nope"'],
    ['not json', 'Invalid upload request'],
  ])('refuses %j', async (body, message) => {
    const result = await prepareUpload(request(body), USER)
    expect(result).toBeInstanceOf(Response)
    expect((result as Response).status).toBe(400)
    expect(await (result as Response).json()).toEqual({ error: message })
  })
})

describe('promoteUploads', () => {
  it('copies files out of quarantine with their sniffed type, and deletes the originals on commit', async () => {
    const photo = upload('a.png', SAMPLES.png, { contentType: 'image/jpeg' }) // declared type is wrong
    const scan = upload('b.pdf', SAMPLES.pdf, { contentType: 'application/pdf' })

    const promotion = await promoteUploads(USER, DEST, [
      { field: 'photos', file: photo },
      { field: 'attachments', file: scan },
    ])

    expect(promotion.files).toEqual([
      { key: `${DEST}/a.png`, filename: 'a.png', contentType: 'image/png' },
      { key: `${DEST}/b.pdf`, filename: 'b.pdf', contentType: 'application/pdf' },
    ])
    expect(bucket.get(`${DEST}/a.png`)?.contentType).toBe('image/png')
    expect(bucket.has(photo.key)).toBe(true) // still there until commit

    await promotion.commit()
    expect(bucket.has(photo.key)).toBe(false)
    expect(bucket.has(scan.key)).toBe(false)
    expect(bucket.has(`${DEST}/b.pdf`)).toBe(true)
  })

  it('refuses everything that fails a check, per field, and copies nothing', async () => {
    const good = upload('good.png', SAMPLES.png)
    const disguised = upload('page.pdf', SAMPLES.html, { contentType: 'application/pdf' })
    const tooBig = upload('big.png', SAMPLES.png, { size: 6 * 1024 * 1024 }) // over avatar's 5 MB
    const pdfAsAvatar = upload('cv.pdf', SAMPLES.pdf, { contentType: 'application/pdf' })

    const error = await promoteUploads(USER, DEST, [
      { field: 'attachments', file: good },
      { field: 'attachments', file: disguised },
      { field: 'avatar', file: tooBig },
      { field: 'photos', file: pdfAsAvatar },
      { field: 'notes', file: { key: `${Q}gone.png`, filename: 'gone.png', contentType: 'image/png' } },
      { field: 'notes', file: { key: `quarantine/upload/someone-else/x.png`, filename: 'x.png', contentType: 'image/png' } },
    ]).catch((error) => error)

    expect(error).toBeInstanceOf(UploadRejectedError)
    expect(error.fieldErrors).toEqual({
      attachments: ["page.pdf isn't an image or a PDF"],
      avatar: ['big.png is larger than 5 MB'],
      photos: ["cv.pdf isn't an image"],
      notes: ['gone.png has expired, please upload it again', 'x.png is not a valid upload'],
    })
    expect([...bucket.keys()].filter((key) => key.startsWith('users/'))).toEqual([])
    expect(bucket.has(good.key)).toBe(true)
  })

  it('undoes the copies when one copy fails, leaving the quarantine as it was', async () => {
    const first = upload('1.png', SAMPLES.png)
    const second = upload('2.png', SAMPLES.png)
    failingCopies.add(second.key)

    await expect(
      promoteUploads(USER, DEST, [
        { field: 'photos', file: first },
        { field: 'photos', file: second },
      ]),
    ).rejects.toThrow('InternalError')

    expect([...bucket.keys()].sort()).toEqual([first.key, second.key])
  })

  it('rollback deletes the copies so the same form can be submitted again', async () => {
    const photo = upload('a.png', SAMPLES.png)
    const entries = [{ field: 'photos', file: photo }]

    const promotion = await promoteUploads(USER, DEST, entries)
    await promotion.rollback()
    expect([...bucket.keys()]).toEqual([photo.key])

    const retry = await promoteUploads(USER, DEST, entries)
    await retry.commit()
    expect([...bucket.keys()]).toEqual([`${DEST}/a.png`])
  })

  it('keeps files already under the destination, and refuses them once deleted', async () => {
    bucket.set(`${DEST}/old.pdf`, { body: SAMPLES.pdf, contentType: 'application/pdf' })
    const saved = { key: `${DEST}/old.pdf`, filename: 'old.pdf', contentType: 'application/pdf' }

    const promotion = await promoteUploads(USER, DEST, [{ field: 'documents', file: saved }])
    expect(promotion.files).toEqual([saved])
    await promotion.commit()
    expect(bucket.has(saved.key)).toBe(true)

    bucket.delete(saved.key)
    await expect(promoteUploads(USER, DEST, [{ field: 'documents', file: saved }])).rejects.toMatchObject({
      fieldErrors: { documents: ['old.pdf no longer exists'] },
    })
  })
})
