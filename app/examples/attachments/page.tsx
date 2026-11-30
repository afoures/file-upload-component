import { ExamplePage } from '@/components/examples/example-page'
import { AttachmentsForm } from './attachments-form'

export default function Page() {
  return (
    <ExamplePage
      title="Dropzone + rows"
      description={
        <p>
          The default layout for documents. Drop or pick up to 10 images or PDFs: each one uploads straight to S3 with
          its own progress bar, and can be cancelled, removed or retried. Files over 20 MB, or past the 10th,
          are refused before upload and listed under the dropzone by <code>FileUpload.Error</code>, which
          also shows the Zod error when you submit with no file.
        </p>
      }
    >
      <AttachmentsForm />
    </ExamplePage>
  )
}
