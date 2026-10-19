import { ExamplePage } from '@/components/examples/example-page'
import { AttachmentsForm } from './attachments-form'

export default function Page() {
  return (
    <ExamplePage
      title="Dropzone + rows"
      description={
        <p>
          The default layout for documents. Drop or pick up to 10 files: each one uploads straight to S3 with
          its own progress bar, and can be cancelled, removed or retried. Files over 20 MB, or past the 10th,
          are refused before upload (<code>onReject</code> shows a toast). Submitting with no file shows the
          Zod error under the dropzone.
        </p>
      }
    >
      <AttachmentsForm />
    </ExamplePage>
  )
}
