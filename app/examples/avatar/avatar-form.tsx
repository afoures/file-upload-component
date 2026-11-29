'use client'

import * as React from 'react'
import { FormProvider, useForm } from '@conform-to/react/future'
import { coerceFormValue } from '@conform-to/zod/v4/future'
import { UserIcon } from 'lucide-react'
import { z } from 'zod'

import { SubmittedValue } from '@/components/examples/example-page'
import { useUploadTarget } from '@/components/examples/upload-target'
import { FileUpload, useFileUpload } from '@/components/file-upload/file-upload'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { uploadedFile } from '@/lib/uploaded-file'

const schema = coerceFormValue(
  z.object({
    avatar: uploadedFile.optional(), // single mode → object, not array
  }),
)

export function AvatarForm() {
  const uploadTarget = useUploadTarget()
  const [uploading, setUploading] = React.useState(false)
  const [submitted, setSubmitted] = React.useState<unknown>()

  const { form, fields } = useForm(schema, {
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
            <Label>Profile photo</Label>
            {/* No `capture`: on mobile the OS offers camera *or* library. */}
            <FileUpload.Root
              name={fields.avatar.name}
              getUploadTarget={uploadTarget('avatar')}
              multiple={false}
              accept="image/*"
              maxSize={5 * 1024 * 1024}
              onUploadingChange={setUploading}
              className="flex-row items-center gap-4"
            >
              <FileUpload.Trigger variant="outline" className="size-16 overflow-hidden rounded-full p-0">
                <AvatarPreview />
              </FileUpload.Trigger>
              <AvatarHint />
            </FileUpload.Root>
          </div>
          <Button type="submit" disabled={uploading} className="self-start">
            {uploading ? 'Waiting for upload…' : 'Save profile'}
          </Button>
        </form>
      </FormProvider>
      <SubmittedValue value={submitted} />
    </>
  )
}

/** Renders from `useFileUpload()` instead of `FileUpload.List`: full control over the markup. */
function AvatarPreview() {
  const { items } = useFileUpload()
  const item = items[0]
  if (!item) return <UserIcon aria-hidden className="size-6 text-muted-foreground" />
  return (
    <span className="relative size-full">
      {item.previewUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- blob: URL
        <img src={item.previewUrl} alt="" className="size-full object-cover" />
      ) : (
        <UserIcon aria-hidden className="m-auto size-6" />
      )}
      {item.status === 'uploading' && (
        <span className="absolute inset-0 flex items-center justify-center bg-background/70">
          <span className="size-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <span className="sr-only">Uploading</span>
        </span>
      )}
    </span>
  )
}

function AvatarHint() {
  const { items, remove } = useFileUpload()
  const item = items[0]
  return (
    <div className="flex flex-col items-start gap-1 text-sm text-muted-foreground">
      {item?.status === 'error' ? (
        <p className="text-destructive">{item.error}</p>
      ) : (
        <p>{item ? 'Click the photo to replace it.' : 'JPG or PNG, up to 5 MB.'}</p>
      )}
      {/* A refused pick (not an image, over 5 MB) shows up here. */}
      <FileUpload.Error />
      {item && (
        <Button type="button" variant="link" size="xs" className="h-auto p-0" onClick={() => remove(item.id)}>
          Remove photo
        </Button>
      )}
    </div>
  )
}
