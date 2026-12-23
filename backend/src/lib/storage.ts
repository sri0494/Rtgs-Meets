import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';
import { env } from '../config/env';
import { AppError } from './errors';
<<<<<<< HEAD
=======
import { logger } from './logger';
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237

let client: S3Client | undefined;

function s3(): { client: S3Client; bucket: string } {
  if (!env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) {
    throw new AppError(503, 'STORAGE_NOT_CONFIGURED', 'File storage is not configured. Contact the administrator.');
  }
  client ??= new S3Client({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    forcePathStyle: env.S3_FORCE_PATH_STYLE === 'true',
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
  });
  return { client, bucket: env.S3_BUCKET };
}

<<<<<<< HEAD
export async function putObject(key: string, body: Buffer, contentType: string): Promise<void> {
  const { client: c, bucket } = s3();
  await c.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }));
=======
const STORAGE_HINTS: Record<string, string> = {
  NoSuchBucket: 'the bucket does not exist (check S3_BUCKET)',
  InvalidAccessKeyId: 'the access key is invalid (check S3_ACCESS_KEY_ID)',
  SignatureDoesNotMatch: 'the secret key is wrong (check S3_SECRET_ACCESS_KEY)',
  AccessDenied: 'the key has no write permission on this bucket',
  PermanentRedirect: 'wrong region or endpoint (check S3_REGION / S3_ENDPOINT)',
  AuthorizationHeaderMalformed: 'wrong region (check S3_REGION)',
  UnknownEndpoint: 'the storage endpoint cannot be reached (check S3_ENDPOINT)',
  TimeoutError: 'the storage service timed out',
};
function storageError(err: unknown, op: string): AppError {
  const name = err instanceof Error ? err.name : 'Unknown';
  logger.error({ err, op, bucket: env.S3_BUCKET }, 'Object storage operation failed');
  return new AppError(502, 'STORAGE_ERROR', `File storage failed (${name}): ${STORAGE_HINTS[name] ?? 'check the S3 settings on the server'}.`);
}

export async function putObject(key: string, body: Buffer, contentType: string): Promise<void> {
  const { client: c, bucket } = s3();
  try {
    await c.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }));
  } catch (err) {
    throw storageError(err, 'put');
  }
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
}

export async function getObjectStream(key: string): Promise<{ stream: Readable; contentType?: string; contentLength?: number }> {
  const { client: c, bucket } = s3();
<<<<<<< HEAD
  const out = await c.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
=======
  let out;
  try {
    out = await c.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  } catch (err) {
    throw storageError(err, 'get');
  }
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  if (!(out.Body instanceof Readable)) throw new AppError(502, 'STORAGE_ERROR', 'Could not read the stored file.');
  return { stream: out.Body, contentType: out.ContentType, contentLength: out.ContentLength };
}

export async function getObjectBuffer(key: string): Promise<Buffer> {
  const { stream } = await getObjectStream(key);
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array));
  return Buffer.concat(chunks);
}
