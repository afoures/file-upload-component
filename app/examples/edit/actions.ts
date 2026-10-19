'use server'

import { DeleteObjectsCommand } from '@aws-sdk/client-s3'
import { parseSubmission, report, type SubmissionResult } from '@conform-to/react/future'
import { revalidatePath } from 'next/cache'

import { Bucket, s3 } from '@/lib/s3'
import { keepOrPromote, requireUserId } from '@/lib/uploads'
import { documentsSchema } from './schema'
import { documentsPrefix, loadDocuments, saveDocuments } from './store'

export async function saveDocumentsAction(
  _prev: SubmissionResult | undefined,
  formData: FormData,
): Promise<SubmissionResult> {
  const submission = parseSubmission(formData)
  const parsed = documentsSchema.safeParse(submission.payload)
  if (!parsed.success) return report(submission, { error: { issues: parsed.error.issues } })

  const userId = await requireUserId()
  const previous = await loadDocuments(userId)

  try {
    // Restored files are already in place; new ones come out of quarantine.
    const documents = await Promise.all(
      parsed.data.documents.map((file) => keepOrPromote(file, userId, documentsPrefix(userId))),
    )
    await saveDocuments(userId, { documents, savedAt: new Date().toISOString() })

    // Files the user removed from the list are no longer referenced: delete them.
    const kept = new Set(documents.map((file) => file.key))
    const removed = previous.documents.filter((file) => !kept.has(file.key))
    if (removed.length) {
      await s3.send(new DeleteObjectsCommand({ Bucket, Delete: { Objects: removed.map(({ key }) => ({ Key: key })) } }))
    }
  } catch (error) {
    console.error(error)
    return report(submission, {
      error: { formErrors: ['Some files could not be saved. Please upload them again.'] },
    })
  }

  // The page re-renders with the new record and remounts the form with it as default value.
  revalidatePath('/examples/edit')
  return report(submission, { error: null })
}
