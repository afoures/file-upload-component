'use client'

import * as React from 'react'
import { FormProvider, useForm } from '@conform-to/react/future'
import { coerceFormValue } from '@conform-to/zod/v4/future'
import { CameraIcon, ImagePlusIcon } from 'lucide-react'
import { z } from 'zod'

import { SubmittedValue } from '@/components/examples/example-page'
import { toastRejections } from '@/components/examples/rejections'
import { policyFor } from '@/components/examples/upload-policy'
import { FileUpload } from '@/components/file-upload/file-upload'
import { FileUploadGrid } from '@/components/file-upload/file-upload-lists'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { uploadedFile } from '@/lib/uploaded-file'

const schema = coerceFormValue(
  z.object({
    photos: z.array(uploadedFile, { error: 'Add at least one photo' }).min(1, 'Add at least one photo').max(6),
  }),
)

export function PhotosForm() {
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
            <Label>Site photos</Label>
            {/* Two triggers, two native inputs: one opens the camera directly, one opens the library. */}
            <FileUpload.Root
              name={fields.photos.name}
              getUploadPolicy={policyFor('photos')}
              accept="image/*"
              maxFiles={6}
              maxSize={15 * 1024 * 1024}
              onUploadingChange={setUploading}
              onReject={toastRejections}
            >
              <div className="flex flex-wrap gap-2">
                <FileUpload.Trigger capture="environment">
                  <CameraIcon aria-hidden /> Take photo
                </FileUpload.Trigger>
                <FileUpload.Trigger variant="outline">
                  <ImagePlusIcon aria-hidden /> Choose photos
                </FileUpload.Trigger>
              </div>
              <FileUpload.Error />
              <FileUploadGrid />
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
