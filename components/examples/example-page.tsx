import Link from 'next/link'
import { ArrowLeftIcon } from 'lucide-react'

import { UploadMethodProvider } from './upload-target'

export function ExamplePage({
  title,
  description,
  children,
}: {
  title: string
  description: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-10 sm:px-6">
      <header className="flex flex-col gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1 self-start text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon aria-hidden className="size-4" /> All examples
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <div className="text-sm text-muted-foreground [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-foreground">
          {description}
        </div>
      </header>
      <UploadMethodProvider>{children}</UploadMethodProvider>
    </main>
  )
}

/** What the form would send to your backend. */
export function SubmittedValue({ value }: { value: unknown }) {
  if (value === undefined) return null
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-medium">Submitted value</h2>
      <pre className="overflow-x-auto rounded-lg border bg-muted/40 p-4 text-xs">{JSON.stringify(value, null, 2)}</pre>
    </section>
  )
}
