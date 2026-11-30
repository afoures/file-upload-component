'use client'

import * as React from 'react'
import { FormProvider, useForm } from '@conform-to/react/future'
import { coerceFormValue } from '@conform-to/zod/v4/future'
import { PaperclipIcon, SendIcon } from 'lucide-react'
import { z } from 'zod'

import { SubmittedValue } from '@/components/examples/example-page'
import { useUploadTarget } from '@/components/examples/upload-target'
import { FileUpload } from '@/components/file-upload/file-upload'
import { FileUploadChips } from '@/components/file-upload/file-upload-lists'
import { acceptFor, IMAGE_AND_PDF_TYPES } from '@/lib/file-types'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { uploadedFile } from '@/lib/uploaded-file'

const schema = coerceFormValue(
  z.object({
    message: z.string({ error: 'Write a message' }),
    notes: z.array(uploadedFile).optional(),
  }),
)

export function MessageForm() {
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
        <form {...form.props} className="flex flex-col gap-2">
          <FileUpload.Root
            name={fields.notes.name}
            getUploadTarget={uploadTarget('notes')}
            accept={acceptFor(IMAGE_AND_PDF_TYPES)}
            maxFiles={5}
            maxSize={5 * 1024 * 1024}
            onUploadingChange={setUploading}
          >
            {/* The whole composer accepts drops; `clickable={false}` keeps clicks for the textarea. */}
            <FileUpload.Dropzone
              clickable={false}
              className="items-stretch gap-2 rounded-xl border p-2 text-left text-foreground data-[dragging]:border-dashed"
            >
              <Textarea
                id={fields.message.id}
                name={fields.message.name}
                defaultValue={fields.message.defaultValue}
                aria-invalid={fields.message.ariaInvalid}
                aria-describedby={fields.message.ariaDescribedBy}
                placeholder="Write a message, drop images or PDFs here…"
                className="min-h-24 resize-none border-0 shadow-none focus-visible:ring-0 dark:bg-transparent"
              />
              <FileUploadChips className="px-1" />
              <div className="flex items-center justify-between">
                <FileUpload.Trigger variant="ghost" size="icon" aria-label="Attach files">
                  <PaperclipIcon aria-hidden />
                </FileUpload.Trigger>
                <Button type="submit" size="sm" disabled={uploading}>
                  <SendIcon aria-hidden /> {uploading ? 'Uploading…' : 'Send'}
                </Button>
              </div>
            </FileUpload.Dropzone>
            <FileUpload.Error />
          </FileUpload.Root>
          <p id={fields.message.errorId} className="text-sm text-destructive">
            {fields.message.errors}
          </p>
        </form>
      </FormProvider>
      <SubmittedValue value={submitted} />
    </>
  )
}
