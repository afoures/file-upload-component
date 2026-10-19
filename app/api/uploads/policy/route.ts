import { createPresignedPost } from '@aws-sdk/s3-presigned-post'

import { FIELD_RULES, quarantinePrefix, requireUserId } from '@/lib/uploads'
import { Bucket, s3 } from '@/lib/s3'

const EXPIRES_IN = 60 * 60 // 1h: long enough for someone filling a form; the client refetches anyway

export async function POST(request: Request) {
  const userId = await requireUserId()
  const { field } = (await request.json()) as { field: string }
  const rules = FIELD_RULES[field]
  if (!rules) return Response.json({ error: 'Unknown field' }, { status: 400 })

  const prefix = quarantinePrefix(userId)
  const { url, fields } = await createPresignedPost(s3, {
    Bucket,
    // A key ending in `${filename}` makes the SDK emit ["starts-with", "$key", prefix]
    // instead of an exact key, so one policy accepts any key the browser picks under `prefix`.
    Key: prefix + '${filename}',
    Conditions: [
      ['content-length-range', 1, rules.maxSize], // checked per file
      ['starts-with', '$Content-Type', rules.contentTypePrefix],
    ],
    Expires: EXPIRES_IN,
  })
  delete fields.key // set per file by the client

  return Response.json({
    url,
    fields,
    prefix,
    expiresAt: Date.now() + EXPIRES_IN * 1000,
  })
}
