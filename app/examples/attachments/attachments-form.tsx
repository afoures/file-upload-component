'use client'

import * as React from 'react'
import { FormProvider, useForm } from '@conform-to/react/future'
import { coerceFormValue } from '@conform-to/zod/v4/future'
import { UploadIcon } from 'lucide-react'
import { z } from 'zod'

import { SubmittedValue } from '@/components/examples/example-page'
import { useUploadTarget } from '@/components/examples/upload-target'
import { FileUpload } from '@/components/file-upload/file-upload'
import { FileUploadRows } from '@/components/file-upload/file-upload-lists'
import { acceptFor, IMAGE_AND_PDF_TYPES } from '@/lib/file-types'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { uploadedFile } from '@/lib/uploaded-file'

const schema = coerceFormValue(
  z.object({
    attachments: z.array(uploadedFile, { error: 'Add at least one file' }).min(1, 'Add at least one file'),
  }),
)

export function AttachmentsForm() {
  const uploadTarget = useUploadTarget()
  const [uploading, setUploading] = React.useState(false)
  const [submitted, setSubmitted] = React.useState<unknown>()

  const { form, fields } = useForm(schema, {
    shouldValidate: 'onBlur',
    shouldRevalidate: 'onInput',
    onSubmit(event, { value }) {
      event.preventDefault()
      setSubmitted(value)
    },
  })

  return (
    <>
      <FormProvider context={form.context}>
        <form {...form.props} className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <Label>Attachments</Label>
            <FileUpload.Root
              name={fields.attachments.name}
              getUploadTarget={uploadTarget('attachments')}
              accept={acceptFor(IMAGE_AND_PDF_TYPES)}
              maxFiles={10}
              maxSize={20 * 1024 * 1024}
              onUploadingChange={setUploading}
            >
              <FileUpload.Dropzone>
                <UploadIcon aria-hidden className="size-6" />
                <p>
                  <span className="font-medium text-foreground">Drop files here</span> or click to browse
                </p>
                <p className="text-xs">Up to 10 images or PDFs, 20 MB each</p>
              </FileUpload.Dropzone>
              <FileUpload.Error />
              <FileUploadRows />
            </FileUpload.Root>
          </div>
          <Button type="submit" disabled={uploading} className="self-start">
            {uploading ? 'Waiting for uploads…' : 'Submit'}
          </Button>
        </form>
      </FormProvider>
      <SubmittedValue value={submitted} />
    </>
  )
}
