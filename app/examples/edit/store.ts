import { GetObjectCommand, NoSuchKey, PutObjectCommand } from '@aws-sdk/client-s3'

import { Bucket, s3 } from '@/lib/s3'
import type { UploadedFile } from '@/lib/uploaded-file'
import { userPrefix } from '@/lib/uploads'

/**
 * Stand-in for your database: the saved record lives as JSON next to the files,
 * so it survives restarts as long as the Floci volume does.
 */
export type DocumentsRecord = { documents: UploadedFile[]; savedAt: string | null }

const recordKey = (userId: string) => `${userPrefix(userId)}documents/record.json`

export const documentsPrefix = (userId: string) => `${userPrefix(userId)}documents/files`

export async function loadDocuments(userId: string): Promise<DocumentsRecord> {
  try {
    const res = await s3.send(new GetObjectCommand({ Bucket, Key: recordKey(userId) }))
    return JSON.parse(await res.Body!.transformToString())
  } catch (error) {
    if (error instanceof NoSuchKey) return { documents: [], savedAt: null }
    throw error
  }
}

export async function saveDocuments(userId: string, record: DocumentsRecord) {
  await s3.send(
    new PutObjectCommand({
      Bucket,
      Key: recordKey(userId),
      Body: JSON.stringify(record),
      ContentType: 'application/json',
    }),
  )
}
