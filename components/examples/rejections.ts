import { toast } from 'sonner'

import { formatBytes, type FileRejection } from '@/components/file-upload/file-upload'

const REASONS: Record<FileRejection['reason'], string> = {
  type: 'is not an accepted file type',
  size: 'is too large',
  count: 'was not added: too many files',
}

/** `onReject` handler: one toast per refused file. */
export const toastRejections = (rejections: FileRejection[]) => {
  for (const { file, reason } of rejections) {
    toast.error(`${file.name} ${REASONS[reason]}`, { description: formatBytes(file.size) })
  }
}
