'use client'

import * as React from 'react'
import { FormProvider, useForm } from '@conform-to/react/future'
import { CameraIcon, ImagePlusIcon, PaperclipIcon, UploadIcon, UserIcon } from 'lucide-react'

import { toastRejections } from '@/components/examples/rejections'
import { policyFor } from '@/components/examples/upload-policy'
import { FileUpload, useFileUpload } from '@/components/file-upload/file-upload'
import { FileUploadChips, FileUploadGrid, FileUploadRows } from '@/components/file-upload/file-upload-lists'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { fileUrl } from '@/lib/uploaded-file'
import { submitReport, type ReportState } from './actions'
import { reportSchema } from './schema'

export function ReportForm() {
  const [state, formAction, pending] = React.useActionState(submitReport, {})
  const [busy, setBusy] = React.useState<Record<string, boolean>>({})
  const trackUploading = (name: string) => (uploading: boolean) => setBusy((prev) => ({ ...prev, [name]: uploading }))
  const isUploading = Object.values(busy).some(Boolean)

  const { form, fields } = useForm(reportSchema, {
    lastResult: state.result,
    shouldValidate: 'onBlur',
    shouldRevalidate: 'onInput',
  })

  return (
    <>
      <FormProvider context={form.context}>
        <form {...form.props} action={formAction} className="flex flex-col gap-8">
          <div className="flex flex-col gap-2">
            <Label htmlFor={fields.title.id}>Title</Label>
            <Input
              type="text"
              id={fields.title.id}
              name={fields.title.name}
              defaultValue={fields.title.defaultValue}
              aria-invalid={fields.title.ariaInvalid}
              aria-describedby={fields.title.ariaDescribedBy}
            />
            <p id={fields.title.errorId} className="text-sm text-destructive">
              {fields.title.errors}
            </p>
          </div>

          {/* Single mode + custom rendering through the hook.
            No `capture`: on mobile the OS offers camera *or* library. */}
          <section className="flex flex-col gap-2">
            <Label>Profile photo</Label>
            <FileUpload.Root
              name={fields.avatar.name}
              getUploadPolicy={policyFor('avatar')}
              multiple={false}
              accept="image/*"
              maxSize={5 * 1024 * 1024}
              onUploadingChange={trackUploading('avatar')}
              onReject={toastRejections}
              className="flex-row items-center gap-4"
            >
              <FileUpload.Trigger variant="outline" className="size-16 overflow-hidden rounded-full p-0">
                <AvatarPreview />
              </FileUpload.Trigger>
              <p className="text-sm text-muted-foreground">JPG or PNG, up to 5 MB.</p>
              <FileUpload.Error />
            </FileUpload.Root>
          </section>

          {/* Dropzone + rows */}
          <section className="flex flex-col gap-2">
            <Label>Attachments</Label>
            <FileUpload.Root
              name={fields.attachments.name}
              getUploadPolicy={policyFor('attachments')}
              maxFiles={10}
              maxSize={20 * 1024 * 1024}
              onUploadingChange={trackUploading('attachments')}
              onReject={toastRejections}
            >
              <FileUpload.Dropzone>
                <UploadIcon aria-hidden className="size-6" />
                <p>
                  <span className="font-medium text-foreground">Drop files here</span> or click to browse
                </p>
                <p className="text-xs">Up to 10 files, 20 MB each</p>
              </FileUpload.Dropzone>
              <FileUpload.Error />
              <FileUploadRows />
            </FileUpload.Root>
          </section>

          {/* Two triggers, two native inputs: one opens the camera directly, one opens the library. */}
          <section className="flex flex-col gap-2">
            <Label>Site photos</Label>
            <FileUpload.Root
              name={fields.photos.name}
              getUploadPolicy={policyFor('photos')}
              accept="image/*"
              maxFiles={6}
              maxSize={15 * 1024 * 1024}
              onUploadingChange={trackUploading('photos')}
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
          </section>

          {/* Minimal: a link-style trigger + chips */}
          <section className="flex flex-col gap-2">
            <Label>Notes</Label>
            <FileUpload.Root
              name={fields.notes.name}
              getUploadPolicy={policyFor('notes')}
              accept=".pdf,.txt,.md,application/pdf"
              maxSize={5 * 1024 * 1024}
              onUploadingChange={trackUploading('notes')}
              onReject={toastRejections}
              className="items-start"
            >
              <FileUploadChips />
              <FileUpload.Trigger variant="link" className="h-auto p-0">
                <PaperclipIcon aria-hidden /> Attach notes
              </FileUpload.Trigger>
            </FileUpload.Root>
          </section>

          <div className="flex flex-col gap-2">
            <p id={form.errorId} className="text-sm text-destructive">
              {form.errors}
            </p>
            <Button type="submit" disabled={isUploading || pending} className="self-start">
              {isUploading ? 'Waiting for uploads…' : pending ? 'Saving…' : 'Submit report'}
            </Button>
          </div>
        </form>
      </FormProvider>
      {state.report && <SavedReport report={state.report} />}
    </>
  )
}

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

/** The server's answer: files moved out of quarantine, with their final keys. */
function SavedReport({ report }: { report: NonNullable<ReportState['report']> }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4">
      <div>
        <h2 className="font-medium">Saved “{report.title}”</h2>
        <p className="text-sm text-muted-foreground">
          {report.files.length} file{report.files.length === 1 ? '' : 's'} promoted from quarantine. Links are signed by{' '}
          <code>/api/uploads/file</code>.
        </p>
      </div>
      <ul className="flex flex-col gap-1 text-sm">
        {report.files.map((file) => (
          <li key={file.key} className="flex min-w-0 items-baseline gap-2">
            <a href={fileUrl(file.key)} target="_blank" rel="noreferrer" className="truncate underline">
              {file.filename}
            </a>
            <code className="truncate text-xs text-muted-foreground">{file.key}</code>
          </li>
        ))}
      </ul>
    </section>
  )
}
