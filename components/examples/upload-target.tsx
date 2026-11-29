'use client'

import * as React from 'react'

import type { GetUploadTarget } from '@/components/file-upload/file-upload'
import { cn } from '@/lib/utils'

export type UploadMethod = 'post' | 'put'

/**
 * Asks /api/uploads/post or /api/uploads/put for one file's target. The server checks the file
 * against the field's rules (lib/uploads.ts), picks the key, and signs a POST policy or a PUT URL.
 * A refusal comes back as `{ error }`, which the row shows. `claim` lets the Failures example lie
 * about the size, to show what S3 does when the browser doesn't send what it declared.
 */
export const uploadTarget =
  (field: string, method: UploadMethod, claim?: { size?: number }): GetUploadTarget =>
  async ({ file, contentType, signal }) => {
    const res = await fetch(`/api/uploads/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ field, filename: file.name, contentType, size: claim?.size ?? file.size }),
      signal,
    })
    const body = await res.json().catch(() => null)
    if (!res.ok) throw new Error(body?.error ?? 'Could not prepare the upload')
    return body
  }

const UploadMethodContext = React.createContext<UploadMethod>('post')

/** `uploadTarget` bound to the method picked with the switch at the top of the example page. */
export function useUploadTarget() {
  const method = React.useContext(UploadMethodContext)
  return (field: string, claim?: { size?: number }) => uploadTarget(field, method, claim)
}

/** Lets every example run with either presigned POST policies or presigned PUT URLs. */
export function UploadMethodProvider({ children }: { children: React.ReactNode }) {
  const [method, setMethod] = React.useState<UploadMethod>('post')
  return (
    <UploadMethodContext.Provider value={method}>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted-foreground">Upload with</span>
        <div role="radiogroup" aria-label="Upload method" className="inline-flex rounded-lg border p-0.5">
          {(['post', 'put'] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={method === value}
              onClick={() => setMethod(value)}
              className={cn(
                'rounded-md px-3 py-1 font-mono text-xs transition-colors',
                method === value ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {value.toUpperCase()}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">Applies to files picked from now on.</span>
      </div>
      {children}
    </UploadMethodContext.Provider>
  )
}
