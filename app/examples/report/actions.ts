'use server'

import { parseSubmission, report, type SubmissionResult } from '@conform-to/react/future'

import type { UploadedFile } from '@/lib/uploaded-file'
import { promoteUpload, requireUserId, userPrefix } from '@/lib/uploads'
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
    const files = await Promise.all(
      [avatar, ...attachments, ...photos, ...notes]
        .filter((file) => file !== undefined)
        .map((file) => promoteUpload(file, userId, destination)),
    )
    return { result: report(submission, { reset: true }), report: { id: reportId, title, files } }
  } catch (error) {
    console.error(error)
    return {
      result: report(submission, {
        error: { formErrors: ['Some files could not be saved. Please upload them again.'] },
      }),
    }
  }
}
