import { createPresignedPost } from '@aws-sdk/s3-presigned-post'

import { Bucket, s3 } from '@/lib/s3'
import { prepareUpload, requireUserId } from '@/lib/uploads'

const EXPIRES_IN = 10 * 60 // S3 checks it when the upload starts, so slow uploads still finish

/** One presigned POST policy per file, for the key the server picked. */
export async function POST(request: Request) {
  const userId = await requireUserId()
  const upload = await prepareUpload(request, userId)
  if (upload instanceof Response) return upload

  const { url, fields } = await createPresignedPost(s3, {
    Bucket,
    Key: upload.key, // an exact key: the policy gets {"key": …}, so the browser can't change it
    // Every entry in `Fields` also becomes an exact-match condition.
    Fields: { 'Content-Type': upload.contentType },
    // The field's limit, not the declared size: S3 refuses anything bigger, whatever the browser claimed.
    Conditions: [['content-length-range', 1, upload.maxSize]],
    Expires: EXPIRES_IN,
  })

  return Response.json({ method: 'POST', url, fields, key: upload.key })
}
