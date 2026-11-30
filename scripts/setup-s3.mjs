// Creates the upload bucket, its CORS rules and its quarantine lifecycle rule. Idempotent: safe to run on every `pnpm aws:up`.
// Usage: node --env-file=.env.local scripts/setup-s3.mjs
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketCorsCommand,
  PutBucketLifecycleConfigurationCommand,
  S3Client,
} from '@aws-sdk/client-s3'

const Bucket = process.env.S3_BUCKET ?? 'uploads'
const endpoint = process.env.S3_ENDPOINT
const origins = (process.env.S3_CORS_ORIGINS ?? 'http://localhost:3000').split(',').map((origin) => origin.trim())

const s3 = new S3Client({ region: process.env.AWS_REGION ?? 'us-east-1', endpoint, forcePathStyle: Boolean(endpoint) })

// The container answers within a few hundred ms, but `docker compose up -d` returns before that.
for (let attempt = 1; ; attempt++) {
  try {
    await s3.send(new HeadBucketCommand({ Bucket }))
    console.log(`Bucket "${Bucket}" already exists`)
    break
  } catch (error) {
    if (error?.$metadata?.httpStatusCode === 404) {
      await s3.send(new CreateBucketCommand({ Bucket }))
      console.log(`Created bucket "${Bucket}"`)
      break
    }
    if (attempt >= 20) throw error
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
}

// The browser POSTs or PUTs straight to S3, so the bucket must allow the app's origin.
await s3.send(
  new PutBucketCorsCommand({
    Bucket,
    CORSConfiguration: {
      CORSRules: [{ AllowedOrigins: origins, AllowedMethods: ['GET', 'POST', 'PUT'], AllowedHeaders: ['*'], MaxAgeSeconds: 3600 }],
    },
  }),
)
console.log(`CORS allows ${origins.join(', ')}`)

// Uploads nobody submitted (abandoned forms, removed rows, refused files) stay in quarantine/.
// Expire them after a day; promoted files live under users/ and are not affected.
// S3 runs lifecycle rules about once a day, so objects can outlive the rule by up to a day.
try {
  await s3.send(
    new PutBucketLifecycleConfigurationCommand({
      Bucket,
      LifecycleConfiguration: {
        Rules: [
          {
            ID: 'expire-quarantine',
            Status: 'Enabled',
            Filter: { Prefix: 'quarantine/' },
            Expiration: { Days: 1 },
            AbortIncompleteMultipartUpload: { DaysAfterInitiation: 1 },
          },
        ],
      },
    }),
  )
  console.log('Lifecycle: quarantine/ expires after 1 day')
} catch (error) {
  // Emulators may not implement lifecycle rules; the uploads still work without one.
  console.warn(`Could not set the lifecycle rule (${error?.name ?? error}): quarantine/ won't be cleaned up`)
}
console.log(`S3 ready at ${endpoint ?? 'AWS'}`)
