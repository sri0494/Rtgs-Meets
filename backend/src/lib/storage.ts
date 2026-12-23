import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';
import { env } from '../config/env';
import { AppError } from './errors';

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

export async function putObject(key: string, body: Buffer, contentType: string): Promise<void> {
  const { client: c, bucket } = s3();
  await c.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }));
}

export async function getObjectStream(key: string): Promise<{ stream: Readable; contentType?: string; contentLength?: number }> {
  const { client: c, bucket } = s3();
  const out = await c.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!(out.Body instanceof Readable)) throw new AppError(502, 'STORAGE_ERROR', 'Could not read the stored file.');
  return { stream: out.Body, contentType: out.ContentType, contentLength: out.ContentLength };
}

export async function getObjectBuffer(key: string): Promise<Buffer> {
  const { stream } = await getObjectStream(key);
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array));
  return Buffer.concat(chunks);
}
