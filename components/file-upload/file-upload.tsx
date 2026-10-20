'use client'

import * as React from 'react'
import { BaseControl, useControl, useField, useFormMetadata } from '@conform-to/react/future'
import {
  AlertCircleIcon,
  FileIcon,
  FileImageIcon,
  FileTextIcon,
  Loader2Icon,
  RotateCwIcon,
  XIcon,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { S3UploadError, uploadToS3 } from './upload-to-s3'

/* -------------------------------------------------------------------------------------------------
 * Types
 * -----------------------------------------------------------------------------------------------*/

/** What ends up in the form value: `field.name: UploadedFile` or `UploadedFile[]`. */
export type UploadedFile = {
  key: string
  filename: string
  contentType: string
}

export type UploadStatus = 'uploading' | 'success' | 'error'

/** UI-side state for one file in the list. */
export type UploadItem = {
  id: string
  filename: string
  contentType: string
  size?: number
  status: UploadStatus
  /** 0 → 1 */
  progress: number
  key?: string
  error?: string
  previewUrl?: string
  /** Absent for files restored from the field's initial value. */
  file?: File
}

export type FileRejection = { file: File; reason: 'type' | 'size' | 'count' }

/**
 * One S3 POST policy per field. It allows any number of uploads whose key starts with `prefix`;
 * the browser picks each key (a UUID) and sets `key` + `Content-Type` per file.
 */
export type UploadPolicy = {
  url: string
  /** Signed policy fields (Policy, X-Amz-Signature, …). `key` / `Content-Type` are overridden per file. */
  fields: Record<string, string>
  /** e.g. "quarantine/upload/<userId>/". The policy must contain ["starts-with", "$key", prefix]. */
  prefix: string
  /** ISO date or epoch ms. The policy is refetched shortly before it expires. */
  expiresAt?: string | number
}

export type GetUploadPolicy = (ctx: { signal: AbortSignal }) => Promise<UploadPolicy>

type Capture = React.InputHTMLAttributes<HTMLInputElement>['capture']

/** The bits of Conform's field metadata the parts below need. */
type FileUploadField = {
  name: string
  formId: string
  errorId: string
  errors?: string[]
}

/* -------------------------------------------------------------------------------------------------
 * Helpers
 * -----------------------------------------------------------------------------------------------*/

const useIsoLayoutEffect = typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect

function useLatest<T>(value: T) {
  const ref = React.useRef(value)
  useIsoLayoutEffect(() => {
    ref.current = value
  })
  return ref
}

let idCounter = 0
// crypto.randomUUID is unavailable on plain http (e.g. testing camera capture on a phone via LAN IP).
const createId = () => `upload-${Date.now().toString(36)}-${(idCounter++).toString(36)}`

/** crypto.randomUUID only exists in secure contexts; getRandomValues works everywhere. */
function randomUUID() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** `<prefix><uuid>.<ext>`: the original name stays in the form value, not in the key. */
export function defaultCreateKey(file: File, prefix: string) {
  const ext = /\.([a-z0-9]{1,10})$/i.exec(file.name)?.[1]?.toLowerCase()
  return `${prefix}${randomUUID()}${ext ? `.${ext}` : ''}`
}

export function matchesAccept(file: File, accept: string) {
  const rules = accept
    .split(',')
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean)
  if (rules.length === 0) return true
  const name = file.name.toLowerCase()
  const type = file.type.toLowerCase()
  return rules.some((rule) => {
    if (rule.startsWith('.')) return name.endsWith(rule)
    if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1))
    return type === rule
  })
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`
}

/** One message per refused file; files over `maxFiles` are summed up in a single message. */
export function describeRejections(rejections: FileRejection[], limits: { maxSize?: number; maxFiles?: number }) {
  const messages: string[] = []
  let overflow = 0
  for (const { file, reason } of rejections) {
    if (reason === 'type') messages.push(`${file.name} isn't an accepted file type`)
    else if (reason === 'size') {
      messages.push(`${file.name} is larger than ${formatBytes(limits.maxSize ?? 0)} (${formatBytes(file.size)})`)
    } else overflow++
  }
  if (overflow > 0) {
    const files = overflow === 1 ? '1 file was' : `${overflow} files were`
    const limit = limits.maxFiles === 1 ? '1 file' : `${limits.maxFiles} files`
    messages.push(`${files} not added: the limit is ${limit}`)
  }
  return messages
}

/** Conform gives back whatever shape was in `defaultValue`; read it defensively. */
function readUploadedFiles(value: unknown): UploadedFile[] {
  const list = Array.isArray(value) ? value : value ? [value] : []
  return list.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return []
    const { key, filename, contentType } = entry as Record<string, unknown>
    if (typeof key !== 'string' || !key) return []
    return [
      {
        key,
        filename: typeof filename === 'string' ? filename : (key.split('/').pop() ?? key),
        contentType: typeof contentType === 'string' ? contentType : '',
      },
    ]
  })
}

function toCommitted(items: UploadItem[]): UploadedFile[] {
  return items.flatMap((item) =>
    item.status === 'success' && item.key
      ? [{ key: item.key, filename: item.filename, contentType: item.contentType }]
      : [],
  )
}

/* -------------------------------------------------------------------------------------------------
 * Root
 * -----------------------------------------------------------------------------------------------*/

type FileUploadContextValue = {
  items: UploadItem[]
  field: FileUploadField
  accept?: string
  capture?: Capture
  multiple: boolean
  disabled: boolean
  /** Field errors or refused files are currently shown. */
  invalid: boolean
  isUploading: boolean
  /** Files refused by the last pick or drop (type / size / count). Cleared by the next one. */
  rejections: FileRejection[]
  /** `rejections` as messages, e.g. "scan.pdf is larger than 20 MB". */
  rejectionMessages: string[]
  /** False once `maxFiles` is reached (always true in single mode: a new file replaces the old one). */
  canAddMore: boolean
  addFiles: (files: File[]) => void
  remove: (id: string) => void
  retry: (id: string) => void
}

const FileUploadContext = React.createContext<FileUploadContextValue | null>(null)

export function useFileUpload() {
  const ctx = React.useContext(FileUploadContext)
  if (!ctx) throw new Error('FileUpload parts must be rendered inside <FileUpload.Root>')
  return ctx
}

export type FileUploadRootProps = Omit<React.ComponentProps<'div'>, 'onChange'> & {
  /**
   * The Conform field name, e.g. `fields.attachments.name`. Read with `useField`, so the form
   * must be wrapped in `<FormProvider context={form.context}>` (from `@conform-to/react/future`).
   */
  name: string
  /** Fetches the field's POST policy. Called lazily on the first file, then cached until expiry. */
  getUploadPolicy: GetUploadPolicy
  /** Builds each object key. Must start with `prefix`. Defaults to `<prefix><uuid>.<ext>`. */
  createKey?: (file: File, prefix: string) => string
  /** `true` → value is `UploadedFile[]`, `false` → value is `UploadedFile` (new pick replaces the old one). */
  multiple?: boolean
  accept?: string
  /** Default `capture` for every picker inside. Triggers/Dropzones can override it. */
  capture?: Capture
  maxFiles?: number
  /** Bytes. */
  maxSize?: number
  disabled?: boolean
  /** Thumbnail for files restored from the field's default value (e.g. a CDN URL built from the key). */
  getPreviewUrl?: (file: UploadedFile) => string | undefined
  onReject?: (rejections: FileRejection[]) => void
  onUploadError?: (error: unknown, file: File) => void
  onUploadingChange?: (uploading: boolean) => void
}

function FileUploadRoot({
  name,
  getUploadPolicy,
  createKey,
  multiple = true,
  accept,
  capture,
  maxFiles,
  maxSize,
  disabled = false,
  getPreviewUrl,
  onReject,
  onUploadError,
  onUploadingChange,
  className,
  children,
  ...props
}: FileUploadRootProps) {
  const conformField = useField(name)
  const field = React.useMemo<FileUploadField>(
    () => ({
      name: conformField.name,
      formId: conformField.formId,
      errorId: conformField.errorId,
      errors: conformField.errors as string[] | undefined,
    }),
    [conformField.name, conformField.formId, conformField.errorId, conformField.errors],
  )
  /* Conform owns the field value through a hidden <fieldset> (see BaseControl below):
   * `control.payload` is what the form currently holds, `control.change()` replaces it. */
  const control = useControl({
    defaultValue: conformField.defaultPayload,
    // Always a list on our side; the form holds an object in single mode.
    parse: readUploadedFiles,
    serialize: (files: UploadedFile[]) => (multiple ? files : (files[0] ?? null)),
  })
  // Destructured: `control` holds `formRef`, so the React Compiler lint treats every `control.x` read as a ref read.
  const { register: registerControl, defaultValue: controlDefaultValue, change: changeControl, blur: blurControl } = control
  /** Changes whenever Conform resets the form: native reset, `report(…, { reset: true })`, a new form `key`. */
  const formKey = useFormMetadata({ formId: conformField.formId }).key
  const latest = useLatest({
    getUploadPolicy,
    createKey,
    getPreviewUrl,
    onReject,
    onUploadError,
    defaultPayload: conformField.defaultPayload,
  })

  const toItems = React.useCallback(
    (value: unknown): UploadItem[] =>
      readUploadedFiles(value).map((file) => ({
        id: createId(),
        ...file,
        status: 'success',
        progress: 1,
        previewUrl: latest.current.getPreviewUrl?.(file),
      })),
    [latest],
  )

  const [items, setItems] = React.useState<UploadItem[]>(() => toItems(conformField.defaultPayload))
  const [rejections, setRejections] = React.useState<FileRejection[]>([])
  const itemsRef = useLatest(items)
  const controllers = React.useRef(new Map<string, AbortController>())

  /* --- Conform bridge ----------------------------------------------------------------------------
   * The hidden <fieldset> rendered by BaseControl is the source of truth: it makes native submits,
   * server actions and `parseSubmission` work. Only uploaded files are ever written to it.
   *  - items → form: every item change goes through `commit`. When the set of uploaded files
   *    changes, `control.change()` writes it and emits input/change, so Conform revalidates and
   *    tracks dirty state as for any native input. It flushes synchronously, which is why this
   *    runs from event handlers and upload callbacks rather than from an effect.
   *  - form → items: when Conform resets the form, BaseControl goes back to the field's default
   *    value on its own; drop our items (cancelling uploads) and rebuild them from that value.
   */
  const syncedSignature = React.useRef(JSON.stringify(toCommitted(items))) // the last value both sides agreed on

  const discard = React.useCallback((item: UploadItem) => {
    controllers.current.get(item.id)?.abort()
    controllers.current.delete(item.id)
    if (item.file && item.previewUrl) URL.revokeObjectURL(item.previewUrl)
  }, [])

  const commit = React.useCallback(
    (next: UploadItem[]) => {
      itemsRef.current = next // read synchronously by addFiles / remove before the re-render
      setItems(next)
      const files = toCommitted(next)
      const signature = JSON.stringify(files)
      if (signature === syncedSignature.current) return
      syncedSignature.current = signature
      changeControl(files)
      blurControl() // a pick / removal is a finished interaction: validate the field now
    },
    [blurControl, changeControl, itemsRef],
  )

  const syncedFormKey = React.useRef(formKey)
  React.useEffect(() => {
    if (formKey === syncedFormKey.current) return
    syncedFormKey.current = formKey
    itemsRef.current.forEach(discard)
    const next = toItems(latest.current.defaultPayload)
    syncedSignature.current = JSON.stringify(toCommitted(next))
    itemsRef.current = next
    setItems(next)
    setRejections([])
  }, [discard, formKey, itemsRef, latest, toItems])

  const patch = React.useCallback(
    (id: string, changes: Partial<UploadItem>) => {
      commit(itemsRef.current.map((item) => (item.id === id ? { ...item, ...changes } : item)))
    },
    [commit, itemsRef],
  )

  /* --- Field policy --------------------------------------------------------------------------------
   * Fetched once, on the first file, and shared by every upload of this field (even concurrent
   * ones). Refetched when it is about to expire, or after S3 rejects it (403).
   */
  const policyCache = React.useRef<{ promise: Promise<UploadPolicy>; expiresAt: number } | null>(null)
  const policyAbort = React.useRef<AbortController | null>(null)

  const getPolicy = React.useCallback(
    (refresh = false): Promise<UploadPolicy> => {
      const cached = policyCache.current
      if (!refresh && cached && cached.expiresAt - Date.now() > 60_000) return cached.promise

      policyAbort.current ??= new AbortController()
      const entry = { promise: null as unknown as Promise<UploadPolicy>, expiresAt: Infinity }
      entry.promise = latest.current
        .getUploadPolicy({ signal: policyAbort.current.signal })
        .then((policy) => {
          entry.expiresAt = policy.expiresAt ? new Date(policy.expiresAt).getTime() : Infinity
          const prefix = policy.prefix.endsWith('/') ? policy.prefix : `${policy.prefix}/`
          return { ...policy, prefix }
        })
      entry.promise.catch(() => {
        if (policyCache.current === entry) policyCache.current = null // don't cache failures
      })
      policyCache.current = entry
      return entry.promise
    },
    [latest],
  )

  const startUpload = React.useCallback(
    (id: string, file: File) => {
      const controller = new AbortController()
      controllers.current.set(id, controller)
      const contentType = file.type || 'application/octet-stream'

      const attempt = async (refreshPolicy: boolean) => {
        const policy = await getPolicy(refreshPolicy)
        const key = (latest.current.createKey ?? defaultCreateKey)(file, policy.prefix)
        if (!key.startsWith(policy.prefix)) throw new Error(`Upload key must start with "${policy.prefix}"`)
        await uploadToS3({
          url: policy.url,
          fields: { ...policy.fields, key, 'Content-Type': contentType },
          file,
          signal: controller.signal,
          onProgress: (progress) => patch(id, { progress }),
        })
        return key
      }

      void (async () => {
        try {
          let key: string
          try {
            key = await attempt(false)
          } catch (error) {
            // Most likely the policy expired while the form was open: get a fresh one, retry once.
            if (!(error instanceof S3UploadError && error.status === 403) || controller.signal.aborted) throw error
            key = await attempt(true)
          }
          if (!controller.signal.aborted) patch(id, { status: 'success', progress: 1, key })
        } catch (error) {
          if (controller.signal.aborted) return // removed by the user, nothing to report
          patch(id, {
            status: 'error',
            error: error instanceof Error ? error.message : 'Upload failed',
          })
          latest.current.onUploadError?.(error, file)
        } finally {
          if (controllers.current.get(id) === controller) controllers.current.delete(id)
        }
      })()
    },
    [getPolicy, latest, patch],
  )

  const addFiles = React.useCallback(
    (incoming: File[]) => {
      if (disabled || incoming.length === 0) return
      const current = itemsRef.current
      let slots = multiple ? (maxFiles ?? Infinity) - current.length : 1
      const accepted: File[] = []
      const rejected: FileRejection[] = []

      for (const file of incoming) {
        if (accept && !matchesAccept(file, accept)) rejected.push({ file, reason: 'type' })
        else if (maxSize && file.size > maxSize) rejected.push({ file, reason: 'size' })
        else if (slots <= 0) rejected.push({ file, reason: 'count' })
        else {
          accepted.push(file)
          slots--
        }
      }

      setRejections(rejected) // replaces the previous pick's refusals, or clears them
      if (rejected.length) latest.current.onReject?.(rejected)
      if (accepted.length === 0) return

      const created: UploadItem[] = accepted.map((file) => ({
        id: createId(),
        file,
        filename: file.name,
        contentType: file.type || 'application/octet-stream',
        size: file.size,
        status: 'uploading',
        progress: 0,
        previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
      }))

      if (!multiple) current.forEach(discard)
      commit(multiple ? [...current, ...created] : created)
      created.forEach((item) => startUpload(item.id, item.file!))
    },
    [accept, commit, disabled, discard, itemsRef, latest, maxFiles, maxSize, multiple, startUpload],
  )

  const remove = React.useCallback(
    (id: string) => {
      const item = itemsRef.current.find((entry) => entry.id === id)
      if (item) discard(item)
      commit(itemsRef.current.filter((entry) => entry.id !== id))
    },
    [commit, discard, itemsRef],
  )

  const retry = React.useCallback(
    (id: string) => {
      const item = itemsRef.current.find((entry) => entry.id === id)
      if (!item?.file || item.status !== 'error') return
      patch(id, { status: 'uploading', progress: 0, error: undefined })
      startUpload(id, item.file)
    },
    [itemsRef, patch, startUpload],
  )

  // Abort in-flight uploads and free object URLs on unmount.
  React.useEffect(
    () => () => {
      itemsRef.current.forEach(discard)
      policyAbort.current?.abort()
      policyAbort.current = null
      policyCache.current = null
    },
    [discard, itemsRef],
  )

  const isUploading = items.some((item) => item.status === 'uploading')
  const onUploadingChangeRef = useLatest(onUploadingChange)
  React.useEffect(() => {
    onUploadingChangeRef.current?.(isUploading)
  }, [isUploading, onUploadingChangeRef])

  const rejectionMessages = React.useMemo(
    () => describeRejections(rejections, { maxSize, maxFiles }),
    [rejections, maxSize, maxFiles],
  )
  const invalid = Boolean(field.errors?.length) || rejections.length > 0
  const canAddMore = !multiple || maxFiles === undefined || items.length < maxFiles

  const context = React.useMemo<FileUploadContextValue>(
    () => ({
      items,
      field,
      accept,
      capture,
      multiple,
      disabled,
      invalid,
      isUploading,
      rejections,
      rejectionMessages,
      canAddMore,
      addFiles,
      remove,
      retry,
    }),
    [
      items,
      field,
      accept,
      capture,
      multiple,
      disabled,
      invalid,
      isUploading,
      rejections,
      rejectionMessages,
      canAddMore,
      addFiles,
      remove,
      retry,
    ],
  )

  return (
    <FileUploadContext.Provider value={context}>
      <div
        data-slot="file-upload"
        data-disabled={disabled || undefined}
        data-invalid={invalid || undefined}
        data-uploading={isUploading || undefined}
        className={cn('flex flex-col gap-3', className)}
        {...props}
      >
        {children}
        {/* Renders `name[0].key`, `name[0].filename`, … (or `name.key`, … in single mode). */}
        <BaseControl
          type="fieldset"
          name={field.name}
          form={field.formId}
          ref={registerControl}
          defaultValue={controlDefaultValue}
        />
      </div>
    </FileUploadContext.Provider>
  )
}

/* -------------------------------------------------------------------------------------------------
 * Pickers (Dropzone / Trigger)
 * Each picker owns its own <input type="file">, so one Root can have e.g. a "Take photo" trigger
 * with capture="environment" next to a plain "Choose files" trigger.
 * -----------------------------------------------------------------------------------------------*/

type PickerOptions = {
  /** Overrides Root's `accept` for this picker only. */
  accept?: string
  /** Overrides Root's `capture` for this picker only. Pass `false` to opt out. */
  capture?: Capture
}

function useFilePicker({ accept, capture }: PickerOptions) {
  const ctx = useFileUpload()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const resolvedCapture = capture === undefined ? ctx.capture : capture || undefined

  const input = (
    <input
      ref={inputRef}
      type="file"
      // No `name`: the raw File never goes into the form, only the S3 key does.
      tabIndex={-1}
      aria-hidden
      // sr-only rather than display:none: older iOS Safari won't open hidden inputs programmatically.
      className="sr-only"
      accept={accept ?? ctx.accept}
      capture={resolvedCapture}
      multiple={ctx.multiple}
      disabled={ctx.disabled}
      onChange={(event) => {
        const files = Array.from(event.currentTarget.files ?? [])
        event.currentTarget.value = '' // allow picking the same file again
        ctx.addFiles(files)
      }}
    />
  )

  // Must run inside the user's click handler, otherwise browsers block the picker / camera.
  const open = React.useCallback(() => inputRef.current?.click(), [])
  return { input, open }
}

export type FileUploadDropzoneProps = React.ComponentProps<'div'> &
  PickerOptions & {
    /** Click / Enter / Space opens the picker. Set to false if you nest a Trigger inside. */
    clickable?: boolean
  }

function FileUploadDropzone({
  accept,
  capture,
  clickable = true,
  className,
  children,
  onClick,
  onKeyDown,
  onDragEnter,
  onDragOver,
  onDragLeave,
  onDrop,
  ...props
}: FileUploadDropzoneProps) {
  const ctx = useFileUpload()
  const picker = useFilePicker({ accept, capture })
  const [dragging, setDragging] = React.useState(false)
  const depth = React.useRef(0) // dragenter/leave fire for every child; count to avoid flicker
  const inactive = ctx.disabled || !ctx.canAddMore

  return (
    <div
      data-slot="file-upload-dropzone"
      data-dragging={dragging || undefined}
      data-disabled={inactive || undefined}
      data-invalid={ctx.invalid || undefined}
      role={clickable ? 'button' : undefined}
      tabIndex={clickable && !inactive ? 0 : undefined}
      aria-disabled={clickable ? inactive : undefined}
      aria-describedby={ctx.invalid ? ctx.field.errorId : undefined}
      className={cn(
        'relative flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center text-sm text-muted-foreground transition-colors',
        'outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        clickable && 'cursor-pointer hover:bg-muted/50',
        'data-[dragging]:border-primary data-[dragging]:bg-primary/5',
        'data-[invalid]:border-destructive/60',
        'data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
        className,
      )}
      onClick={(event) => {
        onClick?.(event)
        if (!clickable || inactive || event.defaultPrevented) return
        // Ignore clicks from nested controls, including the synthetic click on our own <input>.
        const interactive = (event.target as HTMLElement).closest('button, a, input, label, select, textarea')
        if (interactive && event.currentTarget.contains(interactive)) return
        picker.open()
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (!clickable || inactive || event.defaultPrevented || event.target !== event.currentTarget) return
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          picker.open()
        }
      }}
      onDragEnter={(event) => {
        onDragEnter?.(event)
        event.preventDefault()
        if (inactive || !event.dataTransfer.types.includes('Files')) return
        depth.current++
        setDragging(true)
      }}
      onDragOver={(event) => {
        onDragOver?.(event)
        event.preventDefault()
        event.dataTransfer.dropEffect = inactive ? 'none' : 'copy'
      }}
      onDragLeave={(event) => {
        onDragLeave?.(event)
        depth.current = Math.max(0, depth.current - 1)
        if (depth.current === 0) setDragging(false)
      }}
      onDrop={(event) => {
        onDrop?.(event)
        event.preventDefault()
        depth.current = 0
        setDragging(false)
        if (!inactive) ctx.addFiles(Array.from(event.dataTransfer.files))
      }}
      {...props}
    >
      {children}
      {picker.input}
    </div>
  )
}

export type FileUploadTriggerProps = React.ComponentProps<typeof Button> & PickerOptions

function FileUploadTrigger({ accept, capture, onClick, disabled, type = 'button', ...props }: FileUploadTriggerProps) {
  const ctx = useFileUpload()
  const picker = useFilePicker({ accept, capture })
  return (
    <>
      <Button
        data-slot="file-upload-trigger"
        type={type}
        disabled={disabled || ctx.disabled || !ctx.canAddMore}
        aria-describedby={ctx.invalid ? ctx.field.errorId : undefined}
        onClick={(event) => {
          onClick?.(event)
          if (!event.defaultPrevented) picker.open()
        }}
        {...props}
      />
      {picker.input}
    </>
  )
}

/* -------------------------------------------------------------------------------------------------
 * List & items
 * -----------------------------------------------------------------------------------------------*/

export type FileUploadListProps = Omit<React.ComponentProps<'ul'>, 'children'> & {
  children: (item: UploadItem) => React.ReactNode
}

function FileUploadList({ children, ...props }: FileUploadListProps) {
  const { items } = useFileUpload()
  if (items.length === 0) return null
  return (
    <ul data-slot="file-upload-list" role="list" {...props}>
      {items.map((item) => (
        <React.Fragment key={item.id}>{children(item)}</React.Fragment>
      ))}
    </ul>
  )
}

const FileUploadItemContext = React.createContext<UploadItem | null>(null)

export function useFileUploadItem() {
  const item = React.useContext(FileUploadItemContext)
  if (!item) throw new Error('FileUpload.Item* parts must be rendered inside <FileUpload.Item>')
  return item
}

function FileUploadItem({ item, className, ...props }: React.ComponentProps<'li'> & { item: UploadItem }) {
  return (
    <FileUploadItemContext.Provider value={item}>
      <li
        data-slot="file-upload-item"
        data-status={item.status}
        aria-busy={item.status === 'uploading' || undefined}
        className={cn('relative', className)}
        {...props}
      />
    </FileUploadItemContext.Provider>
  )
}

function FileUploadItemIcon({ className, ...props }: React.ComponentProps<'svg'>) {
  const { contentType } = useFileUploadItem()
  const Icon = contentType.startsWith('image/')
    ? FileImageIcon
    : contentType.startsWith('text/') || contentType === 'application/pdf'
      ? FileTextIcon
      : FileIcon
  return <Icon aria-hidden className={cn('size-4 shrink-0', className)} {...props} />
}

function FileUploadItemPreview({ className, ...props }: React.ComponentProps<'div'>) {
  const item = useFileUploadItem()
  return (
    <div
      data-slot="file-upload-item-preview"
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground',
        className,
      )}
      {...props}
    >
      {item.previewUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- blob: URLs and signed S3 URLs
        <img src={item.previewUrl} alt="" className="size-full object-cover" />
      ) : (
        <FileUploadItemIcon className="size-1/2 max-h-6 max-w-6" />
      )}
    </div>
  )
}

function FileUploadItemName({ className, ...props }: React.ComponentProps<'span'>) {
  const { filename } = useFileUploadItem()
  return (
    <span data-slot="file-upload-item-name" title={filename} className={cn('truncate', className)} {...props}>
      {filename}
    </span>
  )
}

function FileUploadItemSize(props: React.ComponentProps<'span'>) {
  const { size } = useFileUploadItem()
  if (size === undefined) return null
  return (
    <span data-slot="file-upload-item-size" {...props}>
      {formatBytes(size)}
    </span>
  )
}

/** Spinner while uploading, alert icon on error, `children` (if any) once uploaded. */
function FileUploadItemStatus({ className, children, ...props }: React.ComponentProps<'span'>) {
  const item = useFileUploadItem()
  if (item.status === 'success' && !children) return null
  return (
    <span
      data-slot="file-upload-item-status"
      data-status={item.status}
      className={cn('inline-flex shrink-0 items-center justify-center', className)}
      {...props}
    >
      {item.status === 'uploading' ? (
        <>
          <Loader2Icon aria-hidden className="size-4 animate-spin" />
          <span className="sr-only">Uploading {item.filename}</span>
        </>
      ) : item.status === 'error' ? (
        <>
          <AlertCircleIcon aria-hidden className="size-4 text-destructive" />
          <span className="sr-only">Upload of {item.filename} failed</span>
        </>
      ) : (
        children
      )}
    </span>
  )
}

function FileUploadItemProgress({ className, ...props }: React.ComponentProps<'div'>) {
  const item = useFileUploadItem()
  if (item.status !== 'uploading') return null
  const percent = Math.round(item.progress * 100)
  return (
    <div
      data-slot="file-upload-item-progress"
      role="progressbar"
      aria-label={`Uploading ${item.filename}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn('h-1 w-full overflow-hidden rounded-full bg-muted', className)}
      {...props}
    >
      <div className="h-full bg-primary transition-[width] duration-150" style={{ width: `${percent}%` }} />
    </div>
  )
}

function FileUploadItemError({ className, ...props }: React.ComponentProps<'p'>) {
  const item = useFileUploadItem()
  if (item.status !== 'error') return null
  return (
    <p data-slot="file-upload-item-error" className={cn('text-destructive', className)} {...props}>
      {item.error ?? 'Upload failed'}
    </p>
  )
}

function FileUploadItemRemove({ className, children, ...props }: React.ComponentProps<typeof Button>) {
  const { remove, disabled } = useFileUpload()
  const item = useFileUploadItem()
  return (
    <Button
      data-slot="file-upload-item-remove"
      type="button"
      variant="ghost"
      size="icon"
      disabled={disabled}
      aria-label={item.status === 'uploading' ? `Cancel upload of ${item.filename}` : `Remove ${item.filename}`}
      className={cn('size-7 shrink-0', className)}
      onClick={() => remove(item.id)}
      {...props}
    >
      {children ?? <XIcon aria-hidden />}
    </Button>
  )
}

function FileUploadItemRetry({ className, children, ...props }: React.ComponentProps<typeof Button>) {
  const { retry, disabled } = useFileUpload()
  const item = useFileUploadItem()
  if (item.status !== 'error' || !item.file) return null
  return (
    <Button
      data-slot="file-upload-item-retry"
      type="button"
      variant="ghost"
      size="icon"
      disabled={disabled}
      aria-label={`Retry upload of ${item.filename}`}
      className={cn('size-7 shrink-0', className)}
      onClick={() => retry(item.id)}
      {...props}
    >
      {children ?? <RotateCwIcon aria-hidden />}
    </Button>
  )
}

/**
 * Conform's field errors, then the files refused by the last pick or drop. Wired to
 * `field.errorId`, which the dropzone and triggers reference with aria-describedby.
 */
function FileUploadError({ className, ...props }: React.ComponentProps<'div'>) {
  const { field, rejectionMessages } = useFileUpload()
  const messages = [...(field.errors ?? []), ...rejectionMessages]
  if (messages.length === 0) return null
  return (
    <div
      id={field.errorId}
      data-slot="file-upload-error"
      role="alert"
      className={cn('flex flex-col gap-0.5 text-sm text-destructive', className)}
      {...props}
    >
      {messages.map((message, index) => (
        <p key={index}>{message}</p>
      ))}
    </div>
  )
}

/* -------------------------------------------------------------------------------------------------
 * Exports
 * -----------------------------------------------------------------------------------------------*/

export const FileUpload = {
  Root: FileUploadRoot,
  Dropzone: FileUploadDropzone,
  Trigger: FileUploadTrigger,
  List: FileUploadList,
  Item: FileUploadItem,
  ItemIcon: FileUploadItemIcon,
  ItemPreview: FileUploadItemPreview,
  ItemName: FileUploadItemName,
  ItemSize: FileUploadItemSize,
  ItemStatus: FileUploadItemStatus,
  ItemProgress: FileUploadItemProgress,
  ItemError: FileUploadItemError,
  ItemRemove: FileUploadItemRemove,
  ItemRetry: FileUploadItemRetry,
  Error: FileUploadError,
}
