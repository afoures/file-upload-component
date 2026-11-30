import { ExamplePage } from '@/components/examples/example-page'
import { ReportForm } from './report-form'

export default function Page() {
  return (
    <ExamplePage
      title="Full form + server action"
      description={
        <p>
          The complete flow: four upload fields with different layouts, Conform + Zod validation on both
          client and server, and a server action that checks every file (owner, size, real type) and moves
          them all, or none, from <code>quarantine/upload/…</code> to <code>users/…/reports/&lt;id&gt;/</code>.
          Refused files are listed under their field. Submit stays disabled until every upload has finished.
        </p>
      }
    >
      <ReportForm />
    </ExamplePage>
  )
}
