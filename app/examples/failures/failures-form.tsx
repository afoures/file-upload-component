'use client'

import { FormProvider, useForm } from '@conform-to/react/future'
import { coerceFormValue } from '@conform-to/zod/v4/future'
import { toast } from 'sonner'
import { z } from 'zod'

import { toastRejections } from '@/components/examples/rejections'
import { policyFor } from '@/components/examples/upload-policy'
import { FileUpload } from '@/components/file-upload/file-upload'
import { FileUploadRows } from '@/components/file-upload/file-upload-lists'
import { uploadedFile } from '@/lib/uploaded-file'

const files = z.array(uploadedFile).optional()
const schema = coerceFormValue(z.object({ tiny: files, imagesOnly: files, unknown: files, clientRules: files }))

/**
 * Each section shows a different failure mode. The client-side props are deliberately looser
 * than the server rules in lib/uploads.ts, so the bad files reach S3 and S3 refuses them.
 */
export function FailuresForm() {
  const { form, fields } = useForm(schema, {})

  return (
    <FormProvider context={form.context}>
      <form {...form.props} className="flex flex-col gap-10">
        <Case
          title="S3 refuses the size"
          description="The policy for this field has content-length-range 1 B–100 KB, but the component has no maxSize. Pick anything over 100 KB: S3 answers EntityTooLarge and the row shows the error with a retry button."
        >
          <FileUpload.Root
            name={fields.tiny.name}
            getUploadPolicy={policyFor('tiny')}
            onUploadError={(error, file) => toast.error(`${file.name}: ${(error as Error).message}`)}
          >
            <FileUpload.Trigger variant="outline" className="self-start">
              Upload any file over 100 KB
            </FileUpload.Trigger>
            <FileUploadRows />
          </FileUpload.Root>
        </Case>

        <Case
          title="S3 refuses the content type"
          description='The policy requires Content-Type to start with "image/", but the picker accepts anything. Pick a PDF: S3 answers 403, the component assumes the policy expired, fetches a new one, retries once, and then shows the error.'
        >
          <FileUpload.Root name={fields.imagesOnly.name} getUploadPolicy={policyFor('images-only')}>
            <FileUpload.Trigger variant="outline" className="self-start">
              Upload a non-image file
            </FileUpload.Trigger>
            <FileUploadRows />
          </FileUpload.Root>
        </Case>

        <Case
          title="Policy request fails"
          description="The server doesn't know this field name, so /api/uploads/policy answers 400. The failed policy isn't cached, so Retry fetches it again."
        >
          <FileUpload.Root name={fields.unknown.name} getUploadPolicy={policyFor('no-such-field')}>
            <FileUpload.Trigger variant="outline" className="self-start">
              Upload anything
            </FileUpload.Trigger>
            <FileUploadRows />
          </FileUpload.Root>
        </Case>

        <Case
          title="Rejected before upload"
          description="accept, maxSize and maxFiles are checked in the browser. Refused files never reach S3: onReject gets them (here: toasts). Try a non-image, an image over 1 MB, or more than 2 files."
        >
          <FileUpload.Root
            name={fields.clientRules.name}
            getUploadPolicy={policyFor('photos')}
            accept="image/*"
            maxSize={1024 * 1024}
            maxFiles={2}
            onReject={toastRejections}
          >
            <FileUpload.Dropzone>
              <p className="font-medium text-foreground">Images only, 1 MB max, 2 files max</p>
            </FileUpload.Dropzone>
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
