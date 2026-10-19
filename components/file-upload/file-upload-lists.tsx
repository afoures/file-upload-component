'use client'

import { CheckIcon } from 'lucide-react'

import { cn } from '@/lib/utils'
import { FileUpload } from './file-upload'

/**
 * 1. Rows: the "attachments" look. Thumbnail, name, size, progress bar, retry/remove.
 *    Best for documents and mixed file types, any list length.
 */
export function FileUploadRows({ className }: { className?: string }) {
  return (
    <FileUpload.List className={cn('flex flex-col gap-2', className)}>
      {(item) => (
        <FileUpload.Item
          item={item}
          className="flex items-center gap-3 rounded-lg border bg-card p-2 pr-1 data-[status=error]:border-destructive/50"
        >
          <FileUpload.ItemPreview className="size-10" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex min-w-0 items-baseline gap-2">
              <FileUpload.ItemName className="text-sm font-medium" />
              <FileUpload.ItemSize className="shrink-0 text-xs text-muted-foreground" />
            </div>
            <FileUpload.ItemProgress />
            <FileUpload.ItemError className="text-xs" />
          </div>
          <FileUpload.ItemStatus className="text-muted-foreground">
            <CheckIcon aria-hidden className="size-4 text-emerald-600" />
          </FileUpload.ItemStatus>
          <FileUpload.ItemRetry />
          <FileUpload.ItemRemove />
        </FileUpload.Item>
      )}
    </FileUpload.List>
  )
}

/**
 * 2. Grid: square thumbnails with the spinner overlaid on the image.
 *    Best for photo galleries / product images, pairs well with camera capture.
 */
export function FileUploadGrid({ className }: { className?: string }) {
  return (
    <FileUpload.List className={cn('grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-3', className)}>
      {(item) => (
        <FileUpload.Item item={item} className="group flex min-w-0 flex-col gap-1.5">
          <div className="relative">
            <FileUpload.ItemPreview className="aspect-square w-full rounded-lg border group-data-[status=error]:opacity-60" />
            {/* Uploading / error overlay; renders nothing once uploaded */}
            <FileUpload.ItemStatus className="absolute inset-0 rounded-lg bg-background/70 [&>svg]:size-6" />
            <FileUpload.ItemRemove className="absolute right-1 top-1 size-6 rounded-full bg-background/90 shadow-sm hover:bg-background" />
            <FileUpload.ItemRetry className="absolute bottom-1 right-1 size-6 rounded-full bg-background/90 shadow-sm hover:bg-background" />
          </div>
          <FileUpload.ItemName className="block text-xs text-muted-foreground" />
        </FileUpload.Item>
      )}
    </FileUpload.List>
  )
}

/**
 * 3. Chips: compact pills that wrap inline.
 *    Best when files are secondary to the form (e.g. "attach to message"), or inside tight layouts.
 */
export function FileUploadChips({ className }: { className?: string }) {
  return (
    <FileUpload.List className={cn('flex flex-wrap gap-2', className)}>
      {(item) => (
        <FileUpload.Item
          item={item}
          className={cn(
            'inline-flex max-w-64 items-center gap-1.5 rounded-full border bg-muted/40 py-0.5 pl-2.5 pr-0.5 text-sm',
            'data-[status=uploading]:text-muted-foreground',
            'data-[status=error]:border-destructive/50 data-[status=error]:text-destructive',
          )}
        >
          <FileUpload.ItemStatus>
            <FileUpload.ItemIcon />
          </FileUpload.ItemStatus>
          <FileUpload.ItemName />
          <FileUpload.ItemRetry className="size-6 rounded-full" />
          <FileUpload.ItemRemove className="size-6 rounded-full [&_svg]:size-3.5" />
        </FileUpload.Item>
      )}
    </FileUpload.List>
  )
}
