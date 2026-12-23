import { describe, expect, it } from 'vitest';
import { detectFile, sanitizeFileName } from '../src/modules/intake/file-validation';

describe('detectFile', () => {
  it('identifies files by their bytes, not their names', () => {
    expect(detectFile(Buffer.from('%PDF-1.7 ...'))?.kind).toBe('PDF');
    expect(detectFile(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))?.mime).toBe('image/png');
    expect(detectFile(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]))?.mime).toBe('image/jpeg');
    expect(detectFile(Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('....word/document.xml')]))?.kind).toBe('WORD');
  });
  it('rejects executables, scripts and plain zips', () => {
    expect(detectFile(Buffer.from('MZ\x90\x00\x03\x00\x00\x00'))).toBeNull();
    expect(detectFile(Buffer.from('<script>alert(1)</script>'))).toBeNull();
    expect(detectFile(Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('....xl/workbook.xml')]))).toBeNull();
  });
});

describe('sanitizeFileName', () => {
  it('strips paths and unsafe characters but keeps Telugu letters', () => {
    expect(sanitizeFileName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFileName('ఆహ్వానం final (1).pdf')).toBe('ఆహ్వానం_final_1_.pdf');
  });
});
