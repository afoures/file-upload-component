# File upload component

A shadcn/ui `FileUpload` component for [Conform](https://conform.guide) forms (future API, `@conform-to/react/future`).
Each file goes straight from the browser to S3 with a presigned POST policy or a presigned PUT URL, for a key
the server picks; only the object key ends up in the form.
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

Every example page has a POST / PUT switch at the top: the same component runs on either.

| Route                   | Shows                                                                           |
| ----------------------- | ------------------------------------------------------------------------------- |
| `/examples/attachments` | Dropzone + rows, progress, cancel / retry / remove, client-side limits          |
| `/examples/photos`      | Camera trigger (`capture="environment"`) + library trigger, photo grid          |
| `/examples/avatar`      | Single mode (`multiple={false}`), custom preview built on `useFileUpload()`     |
| `/examples/chips`       | Chips inside a message composer, non-clickable dropzone                         |
| `/examples/report`      | Full form, server action with `parseSubmission`, promotion out of quarantine    |
| `/examples/edit`        | Restoring saved files, previews from keys, `intent.reset()`, deleting removed files |
| `/examples/failures`    | Server refusing size / type, a lying browser caught by S3, client-side rejections |

## How it fits together

1. For each file, `FileUpload.Root` calls `getUploadTarget({ file, contentType, signal })`. The examples send
   `{ field, filename, contentType, size }` to `/api/uploads/post` or `/api/uploads/put`. The server checks it
   against the field's rules (`FIELD_RULES` in `lib/uploads.ts`), picks the key
   (`quarantine/upload/<user>/<uuid>.<ext>`), and answers with a target, or a 400 `{ error }` shown on the row.
2. The browser uploads the file to that target, with progress (`upload-to-s3.ts`):
   - **POST**: a policy for that exact key, an exact `Content-Type`, and `content-length-range` up to the field's limit.
   - **PUT**: a URL with `Content-Type` and `Content-Length` as signed headers, so S3 refuses a different type or size.
3. Uploaded files are written to the form through `useControl` + `<BaseControl type="fieldset">`, as
   `x[0].key`, `x[0].filename`, `x[0].contentType`, so validation, dirty state and server actions work as usual.
4. On submit, the server validates the form and moves each file out of quarantine (`promoteUpload`), checking
   the key belongs to the user and the object exists.

POST vs PUT: both let the server pick the key and both need one request to your server per file. POST can cap
the size with a range and works with S3's policy conditions; PUT is a plain request with the file as the body,
pins the exact size, and is what multipart uploads and S3-compatible stores without POST policies (e.g. R2) use.
`lib/s3.ts` sets `requestChecksumCalculation: 'WHEN_REQUIRED'`: without it, presigned PUT URLs carry a
checksum of an empty body and S3 refuses every upload.

The form must be wrapped in `<FormProvider context={form.context}>`. Resets go through Conform
(`intent.reset()`, `report(submission, { reset: true })`); a native `type="reset"` button is not seen by Conform.

Floci enforces POST policy conditions (key, content type, size) but does not verify signatures, so it
enforces nothing on PUT uploads (type and size are only in the signature). Test PUT limits against real S3.
