import { connection } from 'next/server'

import { ExamplePage } from '@/components/examples/example-page'
import { requireUserId } from '@/lib/uploads'
import { DocumentsForm } from './documents-form'
import { loadDocuments } from './store'

export default async function Page() {
  await connection() // read S3 per request, never at build time
  const record = await loadDocuments(await requireUserId())

  return (
    <ExamplePage
      title="Edit saved files"
      description={
        <>
          <p>
            Saved files come back as the field&apos;s <code>defaultValue</code> and show up as already
            uploaded. Their previews come from <code>getPreviewUrl</code>, since there is no local file to
            preview. Add or remove files, then <em>Save</em>: new files are promoted, removed ones are deleted
            from S3. <em>Discard changes</em> restores the saved list.
          </p>
          <p className="mt-2">
            {record.savedAt
              ? `Last saved ${new Date(record.savedAt).toLocaleString('en')}.`
              : 'Nothing saved yet: add a few files and save, then reload the page.'}
          </p>
        </>
      }
    >
      {/* Remount on save so the new record becomes the form's initial value. */}
      <DocumentsForm key={record.savedAt ?? 'empty'} documents={record.documents} />
    </ExamplePage>
  )
}
