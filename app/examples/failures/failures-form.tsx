'use client'

import { FormProvider, useForm } from '@conform-to/react/future'
import { coerceFormValue } from '@conform-to/zod/v4/future'
import { z } from 'zod'

import { useUploadTarget } from '@/components/examples/upload-target'
import { FileUpload } from '@/components/file-upload/file-upload'
import { FileUploadRows } from '@/components/file-upload/file-upload-lists'
import { uploadedFile } from '@/lib/uploaded-file'

const files = z.array(uploadedFile).optional()
const schema = coerceFormValue(
  z.object({ tiny: files, imagesOnly: files, unknown: files, liar: files, clientRules: files }),
)

/**
 * Each section shows a different failure mode. The client-side props are deliberately looser
 * than the server rules in lib/uploads.ts, so the bad files reach the server and it refuses them.
 */
export function FailuresForm() {
  const uploadTarget = useUploadTarget()
  const { form, fields } = useForm(schema, {})

  return (
    <FormProvider context={form.context}>
      <form {...form.props} className="flex flex-col gap-10">
        <Case
          title="Server refuses the size"
          description="This field allows 100 KB on the server, but the component has no maxSize. Pick anything over 100 KB: the upload endpoint answers 400 before anything is signed, and the row shows its message with a retry button."
        >
          <FileUpload.Root name={fields.tiny.name} getUploadTarget={uploadTarget('tiny')}>
            <FileUpload.Trigger variant="outline" className="self-start">
              Upload any file over 100 KB
            </FileUpload.Trigger>
            <FileUploadRows />
          </FileUpload.Root>
        </Case>

        <Case
          title="Server refuses the content type"
          description='The server only signs types starting with "image/", but the picker accepts anything. Pick a PDF: the endpoint refuses it before upload.'
        >
          <FileUpload.Root name={fields.imagesOnly.name} getUploadTarget={uploadTarget('images-only')}>
            <FileUpload.Trigger variant="outline" className="self-start">
              Upload a non-image file
            </FileUpload.Trigger>
            <FileUploadRows />
          </FileUpload.Root>
        </Case>

        <Case
          title="Unknown field"
          description="The server has no rules for this field name, so the endpoint answers 400. Retry asks again."
        >
          <FileUpload.Root name={fields.unknown.name} getUploadTarget={uploadTarget('no-such-field')}>
            <FileUpload.Trigger variant="outline" className="self-start">
              Upload anything
            </FileUpload.Trigger>
            <FileUploadRows />
          </FileUpload.Root>
        </Case>

        <Case
          title="The browser lies about the size"
          description="This field claims every file is 1 byte, so the server signs it. Pick anything over 100 KB. POST: the policy's content-length-range makes S3 answer EntityTooLarge. PUT: Content-Length is signed, so real S3 answers SignatureDoesNotMatch, but Floci doesn't check signatures and accepts the file."
        >
          <FileUpload.Root name={fields.liar.name} getUploadTarget={uploadTarget('tiny', { size: 1 })}>
            <FileUpload.Trigger variant="outline" className="self-start">
              Upload any file over 100 KB, claiming 1 byte
            </FileUpload.Trigger>
            <FileUploadRows />
          </FileUpload.Root>
        </Case>

        <Case
          title="Rejected before upload"
          description="accept, maxSize and maxFiles are checked in the browser. Refused files never reach the server: FileUpload.Error lists them under the dropzone until the next pick. Try a non-image, an image over 1 MB, or more than 2 files."
        >
          <FileUpload.Root
            name={fields.clientRules.name}
            getUploadTarget={uploadTarget('photos')}
            accept="image/*"
            maxSize={1024 * 1024}
            maxFiles={2}
          >
            <FileUpload.Dropzone>
              <p className="font-medium text-foreground">Images only, 1 MB max, 2 files max</p>
            </FileUpload.Dropzone>
            <FileUpload.Error />
            <FileUploadRows />
          </FileUpload.Root>
        </Case>
      </form>
    </FormProvider>
  )
}

function Case({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-medium">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  )
}
