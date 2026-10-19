import { S3Client } from '@aws-sdk/client-s3'

/** Locally this points at Floci (see docker-compose.yml); drop S3_ENDPOINT to use real AWS. */
const endpoint = process.env.S3_ENDPOINT || undefined

export const s3 = new S3Client({
  region: process.env.AWS_REGION ?? 'us-east-1',
  endpoint,
  // Emulators serve buckets as http://host:port/<bucket>, not <bucket>.host.
  forcePathStyle: Boolean(endpoint),
})

export const Bucket = process.env.S3_BUCKET ?? 'uploads'
