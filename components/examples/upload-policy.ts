import type { GetUploadPolicy } from '@/components/file-upload/file-upload'

/** One policy per field: the server picks size/type rules from the field name (lib/uploads.ts). */
export const policyFor =
  (field: string): GetUploadPolicy =>
  async ({ signal }) => {
    const res = await fetch('/api/uploads/policy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ field }),
      signal,
    })
    if (!res.ok) throw new Error('Could not prepare the upload')
    return res.json() // { url, fields, prefix, expiresAt }
  }
