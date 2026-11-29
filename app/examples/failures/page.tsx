import { ExamplePage } from '@/components/examples/example-page'
import { FailuresForm } from './failures-form'

export default function Page() {
  return (
    <ExamplePage
      title="Failures"
      description={
        <p>
          What users see when things go wrong. The browser checks are only for UX: the upload endpoint checks
          each file before signing, and the signature makes S3 hold the browser to what it declared.
        </p>
      }
    >
      <FailuresForm />
    </ExamplePage>
  )
}
