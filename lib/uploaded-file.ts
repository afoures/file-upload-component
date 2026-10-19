import { z } from 'zod'

/** The form value of an upload field, as written by `<FileUpload.Root>`'s hidden inputs. Client-safe. */
export const uploadedFile = z.object({
  key: z.string(),
  filename: z.string(),
  contentType: z.string(),
})

export type UploadedFile = z.infer<typeof uploadedFile>

export const fileUrl = (key: string) => `/api/uploads/file?key=${encodeURIComponent(key)}`
