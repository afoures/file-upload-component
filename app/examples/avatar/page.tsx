import { ExamplePage } from '@/components/examples/example-page'
import { AvatarForm } from './avatar-form'

export default function Page() {
  return (
    <ExamplePage
      title="Single file: avatar"
      description={
        <p>
          With <code>multiple={'{false}'}</code> the field value is a single object instead of an array, and
          a new pick replaces the old one (the previous upload is cancelled if still running). The preview
          is custom markup built on the <code>useFileUpload()</code> hook.
        </p>
      }
    >
      <AvatarForm />
    </ExamplePage>
  )
}
