# FileUpload

Uploads files from the browser straight to S3 and writes only `{ key, filename, contentType }` into a
[Conform](https://conform.guide) form (future API). The form must be wrapped in `<FormProvider context={form.context}>`.

```tsx
<FileUpload.Root
  name={fields.attachments.name}
  getUploadTarget={uploadTarget('attachments', 'post')}
  accept={acceptFor(IMAGE_AND_PDF_TYPES)}
  maxFiles={10}
  maxSize={20 * 1024 * 1024}
  onUploadingChange={setUploading} // e.g. to disable submit
>
  <FileUpload.Dropzone>Drop images or PDFs here</FileUpload.Dropzone>
  <FileUpload.Error />
  <FileUploadRows />
</FileUpload.Root>
```

Validate the value with `uploadedFile` from `lib/uploaded-file.ts`: `z.array(uploadedFile)`, or `uploadedFile`
alone with `multiple={false}`.

## `FileUpload.Root` props

| Prop                | Description                                                                                   |
| ------------------- | --------------------------------------------------------------------------------------------- |
| `name`              | Conform field name. Required.                                                                 |
| `getUploadTarget`   | `({ file, contentType, signal }) => Promise<UploadTarget>`, called once per file and per retry. Required. |
| `multiple`          | Default `true`: the value is a list. `false`: one file, and a new pick replaces it.          |
| `accept`            | Same syntax as `<input accept>`. Checked in the browser, for UX only.                         |
| `maxFiles`, `maxSize` | Browser-side limits (`maxSize` in bytes). Refused files are listed by `FileUpload.Error`.   |
| `capture`           | Default `capture` for the pickers inside, e.g. `"environment"` to open the camera.            |
| `disabled`          | Disables every picker inside.                                                                 |
| `getPreviewUrl`     | Thumbnail URL for files restored from the default value, e.g. `fileUrl(file.key)`.            |
| `onReject`, `onUploadError`, `onUploadingChange` | Callbacks for refused files, failed uploads, and the uploading state. |

## Parts

- **Pickers:** `Dropzone` (click and drop; `clickable={false}` to only accept drops) and `Trigger` (a button).
  Both take `accept` and `capture` to override Root's.
- **Errors:** `Error` shows Conform's field errors, server errors included, then the files refused by the last pick.
- **Ready-made lists:** `FileUploadRows`, `FileUploadGrid` and `FileUploadChips`, from `file-upload-lists.tsx`.
- **Custom lists:** `List` and `Item`, with `ItemIcon`, `ItemPreview`, `ItemName`, `ItemSize`, `ItemStatus`,
  `ItemProgress`, `ItemError`, `ItemRemove` and `ItemRetry`.
- **Hooks:** `useFileUpload()` gives the items, `addFiles`, `remove` and `retry`, for fully custom UIs.
  `useFileUploadItem()` gives the current item inside `Item`.

## Server contract

`getUploadTarget` must resolve to one of these, built by your server for that one file:

```ts
{ method: 'POST', url, fields, key } // presigned POST policy (createPresignedPost)
{ method: 'PUT', url, headers, key }  // presigned PUT URL (getSignedUrl + PutObjectCommand)
```

To refuse the file, throw an `Error`: its message shows on the file's row, with a retry button. In this repo,
`/api/uploads/post` and `/api/uploads/put` build these targets with `prepareUpload`. On submit, server actions
pass the keys to `promoteUploads` (see `lib/uploads.ts` and the main README) before trusting them.
