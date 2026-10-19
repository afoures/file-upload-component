import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

import { Bucket, s3 } from '@/lib/s3'
import { quarantinePrefix, requireUserId, userPrefix } from '@/lib/uploads'

/** Redirects to a short-lived signed GET URL, for previews and download links. */
export async function GET(request: Request) {
  const userId = await requireUserId()
  const key = new URL(request.url).searchParams.get('key') ?? ''
  if (!key.startsWith(userPrefix(userId)) && !key.startsWith(quarantinePrefix(userId))) {
    return new Response('Not found', { status: 404 })
  }
  const url = await getSignedUrl(s3, new GetObjectCommand({ Bucket, Key: key }), { expiresIn: 300 })
  return Response.redirect(url, 302)
}
