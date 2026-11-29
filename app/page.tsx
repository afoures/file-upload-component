import Link from 'next/link'
import { ArrowRightIcon } from 'lucide-react'

const EXAMPLES = [
  {
    href: '/examples/attachments',
    title: 'Dropzone + rows',
    description: 'Drag & drop, progress bars, cancel / retry / remove, client-side limits.',
  },
  {
    href: '/examples/photos',
    title: 'Camera + photo grid',
    description: 'Separate "take photo" and "choose photos" triggers, square thumbnails.',
  },
  {
    href: '/examples/avatar',
    title: 'Single file: avatar',
    description: 'multiple={false}, replace on pick, custom preview built on useFileUpload().',
  },
  {
    href: '/examples/chips',
    title: 'Chips: message composer',
    description: 'Compact chips, a non-clickable dropzone wrapping a textarea, an icon trigger.',
  },
  {
    href: '/examples/report',
    title: 'Full form + server action',
    description: 'Four fields, Zod on both sides, files promoted out of quarantine on submit.',
  },
  {
    href: '/examples/edit',
    title: 'Edit saved files',
    description: 'Restore files from a saved record, previews from keys, reset, delete removed files.',
  },
  {
    href: '/examples/failures',
    title: 'Failures',
    description: 'Server refusing size or type, a lying browser caught by S3, client-side rejections.',
  },
]

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-10 sm:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">File upload examples</h1>
        <p className="text-sm text-muted-foreground">
          <code className="rounded bg-muted px-1 py-0.5 text-foreground">FileUpload</code> uploads each file straight
          from the browser to S3 with a presigned POST policy or PUT URL (switchable on every example), then writes
          only the object key into a Conform form. Locally,
          S3 is a Floci container: run <code className="rounded bg-muted px-1 py-0.5 text-foreground">pnpm aws:up</code>{' '}
          first.
        </p>
      </header>
      <ul className="flex flex-col gap-2">
        {EXAMPLES.map((example) => (
          <li key={example.href}>
            <Link
              href={example.href}
              className="group flex items-center gap-4 rounded-xl border p-4 transition-colors hover:bg-muted/50"
            >
              <div className="flex flex-1 flex-col gap-1">
                <span className="font-medium">{example.title}</span>
                <span className="text-sm text-muted-foreground">{example.description}</span>
              </div>
              <ArrowRightIcon
                aria-hidden
                className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
              />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  )
}
