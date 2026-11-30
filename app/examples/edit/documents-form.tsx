'use client'

import * as React from 'react'
import { FormProvider, useForm } from '@conform-to/react/future'
import { UploadIcon } from 'lucide-react'

import { useUploadTarget } from '@/components/examples/upload-target'
import { FileUpload } from '@/components/file-upload/file-upload'
import { FileUploadGrid } from '@/components/file-upload/file-upload-lists'
import { acceptFor, IMAGE_AND_PDF_TYPES } from '@/lib/file-types'
import { Button } from '@/components/ui/button'
import { fileUrl, type UploadedFile } from '@/lib/uploaded-file'
import { saveDocumentsAction } from './actions'
import { documentsSchema } from './schema'

/** Restored files have no `File` to make a blob preview from: build one from the key instead. */
const getPreviewUrl = (file: UploadedFile) => (file.contentType.startsWith('image/') ? fileUrl(file.key) : undefined)

export function DocumentsForm({ documents }: { documents: UploadedFile[] }) {
  const uploadTarget = useUploadTarget()
  const [lastResult, formAction, pending] = React.useActionState(saveDocumentsAction, undefined)
  const [uploading, setUploading] = React.useState(false)

  const { form, fields, intent } = useForm(documentsSchema, {
    lastResult,
    defaultValue: { documents },
    shouldValidate: 'onBlur',
    shouldRevalidate: 'onInput',
  })

  return (
    <FormProvider context={form.context}>
      <form {...form.props} action={formAction} className="flex flex-col gap-6">
        <FileUpload.Root
          name={fields.documents.name}
          getUploadTarget={uploadTarget('documents')}
          accept={acceptFor(IMAGE_AND_PDF_TYPES)}
          getPreviewUrl={getPreviewUrl}
          maxFiles={8}
          maxSize={20 * 1024 * 1024}
          onUploadingChange={setUploading}
        >
          <FileUpload.Dropzone>
            <UploadIcon aria-hidden className="size-6" />
            <p>
              <span className="font-medium text-foreground">Drop files here</span> or click to browse
            </p>
            <p className="text-xs">Up to 8 images or PDFs</p>
          </FileUpload.Dropzone>
          <FileUpload.Error />
          <FileUploadGrid />
        </FileUpload.Root>

        <p id={form.errorId} className="text-sm text-destructive">
          {form.errors}
        </p>
        <div className="flex gap-2">
          <Button type="submit" disabled={uploading || pending}>
            {uploading ? 'Waiting for uploads…' : pending ? 'Saving…' : 'Save'}
          </Button>
          {/* Back to the saved list; FileUpload cancels in-flight uploads. A native type="reset"
              wouldn't do: Conform only tracks resets made through its intents. */}
          <Button type="button" variant="outline" disabled={pending} onClick={() => intent.reset()}>
            Discard changes
          </Button>
        </div>
      </form>
    </FormProvider>
  )
}
