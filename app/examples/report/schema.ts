import { coerceFormValue } from '@conform-to/zod/v4/future'
import { z } from 'zod'

import { uploadedFile } from '@/lib/uploaded-file'

/** Shared by the client (instant validation) and the server action (the real check). */
export const reportSchema = coerceFormValue(
  z.object({
    title: z.string({ error: 'Give the report a title' }),
    avatar: uploadedFile.optional(), // single mode → object
    attachments: z.array(uploadedFile, { error: 'Add at least one file' }).min(1, 'Add at least one file'),
    photos: z.array(uploadedFile).max(6).optional(),
    notes: z.array(uploadedFile).optional(),
  }),
)
