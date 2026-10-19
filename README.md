# File upload component

A shadcn/ui `FileUpload` component for [Conform](https://conform.guide) forms (future API, `@conform-to/react/future`).
Each file goes straight from the browser to S3 with a presigned POST policy; only the object key ends up in the form.
Locally, S3 is emulated by [Floci](https://github.com/floci-io/floci) in Docker.

## Getting started

Requires Docker with the Compose plugin (with Colima: `brew install docker-compose`).

```bash
cp .env.example .env.local
pnpm install
pnpm aws:up   # starts Floci on :4566, creates the bucket and its CORS rules
pnpm dev      # http://localhost:3000
```

| Script           | What it does                                                   |
| ---------------- | -------------------------------------------------------------- |
| `pnpm aws:up`    | Start Floci and run `scripts/setup-s3.mjs` (idempotent)        |
| `pnpm aws:down`  | Stop Floci. Uploaded objects are kept in the `floci-data` volume |
| `pnpm aws:reset` | Stop Floci, delete its volume, start fresh                     |

To use real AWS instead, remove `S3_ENDPOINT` from `.env.local`, set real credentials and bucket,
and give the bucket the CORS rules from `scripts/setup-s3.mjs`.

## Examples

| Route                   | Shows                                                                           |
| ----------------------- | ------------------------------------------------------------------------------- |
| `/examples/attachments` | Dropzone + rows, progress, cancel / retry / remove, client-side limits          |
| `/examples/photos`      | Camera trigger (`capture="environment"`) + library trigger, photo grid          |
| `/examples/avatar`      | Single mode (`multiple={false}`), custom preview built on `useFileUpload()`     |
| `/examples/chips`       | Chips inside a message composer, non-clickable dropzone                         |
| `/examples/report`      | Full form, server action with `parseSubmission`, promotion out of quarantine    |
| `/examples/edit`        | Restoring saved files, previews from keys, `intent.reset()`, deleting removed files |
| `/examples/failures`    | S3 refusing size / type, failing policy endpoint, client-side rejections        |

## How it fits together

1. `FileUpload.Root name={fields.x.name}` asks `/api/uploads/policy` for a POST policy for that field
   (rules per field in `lib/uploads.ts`), once, and reuses it until it expires.
2. Each file is POSTed to S3 under `quarantine/upload/<user>/<uuid>.<ext>`, with progress (`upload-to-s3.ts`).
3. Uploaded files are written to the form through `useControl` + `<BaseControl type="fieldset">`, as
   `x[0].key`, `x[0].filename`, `x[0].contentType`, so validation, dirty state and server actions work as usual.
4. On submit, the server validates the form and moves each file out of quarantine (`promoteUpload`), checking
   the key belongs to the user and the object exists.

The form must be wrapped in `<FormProvider context={form.context}>`. Resets go through Conform
(`intent.reset()`, `report(submission, { reset: true })`); a native `type="reset"` button is not seen by Conform.

Floci enforces the policy conditions (key prefix, content type, size) but does not verify the signature,
so test signature problems against real S3.
