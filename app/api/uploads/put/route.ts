import { PutObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

import { Bucket, s3 } from '@/lib/s3'
import { prepareUpload, requireUserId } from '@/lib/uploads'

const EXPIRES_IN = 10 * 60 // S3 checks it when the upload starts, so slow uploads still finish

/**
 * One presigned PUT URL per file, for the key the server picked. Content-Type and Content-Length
 * are signed headers: S3 refuses the upload (SignatureDoesNotMatch) if the browser sends a
 * different type or a file of a different size than it declared.
 */
export async function POST(request: Request) {
  const userId = await requireUserId()
  const upload = await prepareUpload(request, userId)
  if (upload instanceof Response) return upload

  const url = await getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket, Key: upload.key, ContentType: upload.contentType, ContentLength: upload.size }),
    { expiresIn: EXPIRES_IN, signableHeaders: new Set(['content-type', 'content-length']) },
  )

  // The browser sets Content-Length itself; it must send exactly these headers.
  return Response.json({ method: 'PUT', url, headers: { 'Content-Type': upload.contentType }, key: upload.key })
}
