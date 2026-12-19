import type { PermissionKey } from '@prisma/client';

export type FileKind = 'PDF' | 'IMAGE' | 'WORD';
export const MAX_FILE_BYTES = 12 * 1024 * 1024; // keeps base64 payload under Gemini's inline limit
export const MAX_BULK_FILES = 10;

export const REQUIRED_PERMISSION: Record<FileKind, PermissionKey> = {
  PDF: 'UPLOAD_PDF',
  IMAGE: 'UPLOAD_IMAGE',
  WORD: 'UPLOAD_WORD',
};

/** Trust the bytes, never the client-declared MIME type or extension. Legacy .doc is intentionally unsupported. */
export function detectFile(buf: Buffer): { kind: FileKind; mime: string } | null {
  if (buf.length < 8) return null;
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return { kind: 'PDF', mime: 'application/pdf' };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { kind: 'IMAGE', mime: 'image/png' };
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { kind: 'IMAGE', mime: 'image/jpeg' };
  if (buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) && buf.includes(Buffer.from('word/'))) {
    return { kind: 'WORD', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  }
  return null;
}

export function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'file';
  const cleaned = base.replace(/[^\p{L}\p{N}._-]+/gu, '_').replace(/^\.+/, '').slice(0, 120);
  return cleaned || 'file';
}
