import { ExamplePage } from '@/components/examples/example-page'
import { MessageForm } from './message-form'

export default function Page() {
  return (
    <ExamplePage
      title="Chips: message composer"
      description={
        <p>
          When files matter less than the rest of the form, use compact chips. Here the whole composer is a
          non-clickable <code>Dropzone</code>, so you can drag files onto it while clicks still reach the
          textarea. The paperclip is a <code>Trigger</code>.
        </p>
      }
    >
      <MessageForm />
    </ExamplePage>
  )
}
