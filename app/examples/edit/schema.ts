import { coerceFormValue } from '@conform-to/zod/v4/future'
import { z } from 'zod'

import { uploadedFile } from '@/lib/uploaded-file'

export const documentsSchema = coerceFormValue(
  z.object({
    // An empty list submits nothing at all, hence the default.
    documents: z.array(uploadedFile).max(8).default([]),
  }),
)
