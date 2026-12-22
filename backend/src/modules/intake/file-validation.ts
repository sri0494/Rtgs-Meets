import type { PermissionKey } from '@prisma/client';

export type FileKind = 'PDF' | 'IMAGE' | 'WORD' | 'SPREADSHEET';
export const MAX_FILE_BYTES = 12 * 1024 * 1024; // keeps the base64 payload under Gemini's inline limit
export const MAX_FILES = 10;
export const ALLOWED_DESCRIPTION = 'PDF, DOCX, XLSX, CSV, JPG, PNG (up to 12 MB each)';

export const REQUIRED_PERMISSION: Record<FileKind, PermissionKey> = {
  PDF: 'UPLOAD_PDF',
  IMAGE: 'UPLOAD_IMAGE',
  WORD: 'UPLOAD_WORD',
  SPREADSHEET: 'UPLOAD_SPREADSHEET',
};

export type Detected = { ok: true; kind: FileKind; mime: string } | { ok: false; reason: string };

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** Trust the bytes, never the declared MIME type or the extension (the extension only disambiguates CSV, which has no signature). */
export function detectFile(buf: Buffer, fileName = ''): Detected {
  if (buf.length < 4) return { ok: false, reason: 'The file is empty or too small.' };
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return { ok: true, kind: 'PDF', mime: 'application/pdf' };
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ok: true, kind: 'IMAGE', mime: 'image/png' };
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ok: true, kind: 'IMAGE', mime: 'image/jpeg' };
  if (buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) {
    if (buf.includes(Buffer.from('word/'))) return { ok: true, kind: 'WORD', mime: DOCX };
    if (buf.includes(Buffer.from('xl/'))) return { ok: true, kind: 'SPREADSHEET', mime: XLSX };
    return { ok: false, reason: 'This ZIP-based file is not a Word (.docx) or Excel (.xlsx) document.' };
  }
  if (buf.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))) {
    return { ok: false, reason: 'Legacy .doc / .xls files are not supported for security reasons. Open the file and save it as .docx or .xlsx, then upload again.' };
  }
  if (/\.csv$/i.test(fileName)) {
    if (buf.includes(0)) return { ok: false, reason: 'This CSV file contains binary data.' };
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(buf);
      return { ok: true, kind: 'SPREADSHEET', mime: 'text/csv' };
    } catch {
      return { ok: false, reason: 'The CSV file must be saved as UTF-8 (in Excel: Save As > CSV UTF-8).' };
    }
  }
  return { ok: false, reason: `Unsupported file type. Allowed: ${ALLOWED_DESCRIPTION}.` };
}

export function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'file';
  const cleaned = base.replace(/[^\p{L}\p{M}\p{N}\u200C\u200D._-]+/gu, '_').replace(/^\.+/, '').slice(0, 120);
  return cleaned || 'file';
}
