'use server'

import { DeleteObjectsCommand } from '@aws-sdk/client-s3'
import { parseSubmission, report, type SubmissionResult } from '@conform-to/react/future'
import { revalidatePath } from 'next/cache'

import { Bucket, s3 } from '@/lib/s3'
import { promoteUploads, requireUserId, UploadRejectedError } from '@/lib/uploads'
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
    // Restored files are already in place and kept as is; new ones come out of quarantine.
    const promotion = await promoteUploads(
      userId,
      documentsPrefix(userId),
      parsed.data.documents.map((file) => ({ field: 'documents', file })),
    )
    try {
      await saveDocuments(userId, { documents: promotion.files, savedAt: new Date().toISOString() })
    } catch (error) {
      await promotion.rollback() // the form still points at the quarantined files: resubmitting works
      throw error
    }
    await promotion.commit()

    // Files the user removed from the list are no longer referenced: delete them.
    const kept = new Set(promotion.files.map((file) => file.key))
    const removed = previous.documents.filter((file) => !kept.has(file.key))
    // Best effort: the record is already saved, so a failure here only leaves an unreferenced file.
    if (removed.length) {
      await s3
        .send(new DeleteObjectsCommand({ Bucket, Delete: { Objects: removed.map(({ key }) => ({ Key: key })) } }))
        .catch((error) => console.error('Could not delete removed documents', error))
    }
  } catch (error) {
    if (error instanceof UploadRejectedError) return report(submission, { error: { fieldErrors: error.fieldErrors } })
    console.error(error)
    return report(submission, { error: { formErrors: ['Some files could not be saved. Please try again.'] } })
  }

  // The page re-renders with the new record and remounts the form with it as default value.
  revalidatePath('/examples/edit')
  return report(submission, { error: null })
}
