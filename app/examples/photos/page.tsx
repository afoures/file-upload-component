import { ExamplePage } from '@/components/examples/example-page'
import { PhotosForm } from './photos-form'

export default function Page() {
  return (
    <ExamplePage
      title="Camera + photo grid"
      description={
        <p>
          One <code>FileUpload.Root</code> with two triggers. On a phone, <em>Take photo</em> opens the rear
          camera directly (<code>capture=&quot;environment&quot;</code>) and <em>Choose photos</em> opens the
          library. On desktop both open the file picker. Once 6 photos are added, both triggers are disabled.
        </p>
      }
    >
      <PhotosForm />
    </ExamplePage>
  )
}
