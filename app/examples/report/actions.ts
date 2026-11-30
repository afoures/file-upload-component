'use server'

import { parseSubmission, report, type SubmissionResult } from '@conform-to/react/future'

import type { UploadedFile } from '@/lib/uploaded-file'
import { promoteUploads, requireUserId, UploadRejectedError, userPrefix } from '@/lib/uploads'
import { reportSchema } from './schema'

export type ReportState = {
  result?: SubmissionResult
  report?: { id: string; title: string; files: UploadedFile[] }
}

export async function submitReport(_prev: ReportState, formData: FormData): Promise<ReportState> {
  const submission = parseSubmission(formData)
  const parsed = reportSchema.safeParse(submission.payload)
  if (!parsed.success) return { result: report(submission, { error: { issues: parsed.error.issues } }) }

  const userId = await requireUserId()
  const reportId = crypto.randomUUID()
  const destination = `${userPrefix(userId)}reports/${reportId}`
  const { title, avatar, attachments, photos = [], notes = [] } = parsed.data

  try {
    // Files only leave quarantine once the whole form is valid. Anything left behind
    // (abandoned forms, removed files) can be cleaned up by a lifecycle rule on `quarantine/`.
    const promotion = await promoteUploads(userId, destination, [
      ...(avatar ? [{ field: 'avatar', file: avatar }] : []),
      ...attachments.map((file) => ({ field: 'attachments', file })),
      ...photos.map((file) => ({ field: 'photos', file })),
      ...notes.map((file) => ({ field: 'notes', file })),
    ])
    // Save the report to your database here; on failure, call `promotion.rollback()` and rethrow.
    await promotion.commit()
    return {
      result: report(submission, { reset: true }),
      report: { id: reportId, title, files: promotion.files },
    }
  } catch (error) {
    // Nothing was promoted: the form keeps its keys, so the user can fix the listed files and resubmit.
    if (error instanceof UploadRejectedError) {
      return { result: report(submission, { error: { fieldErrors: error.fieldErrors } }) }
    }
    console.error(error)
    return {
      result: report(submission, { error: { formErrors: ['Some files could not be saved. Please try again.'] } }),
    }
  }
}
