import { ExamplePage } from '@/components/examples/example-page'
import { FailuresForm } from './failures-form'

export default function Page() {
  return (
    <ExamplePage
      title="Failures"
      description={
        <p>
          What users see when things go wrong. The browser checks are only for UX: the S3 POST policy is what
          actually enforces size and type, and these cases show it doing that.
        </p>
      }
    >
      <FailuresForm />
    </ExamplePage>
  )
}
