import { describe, expect, it } from 'vitest';
import { detectFile, sanitizeFileName } from '../src/modules/intake/file-validation';

<<<<<<< HEAD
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
=======
const zip = (marker: string): Buffer => Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from(`....${marker}`)]);

describe('detectFile', () => {
  it('identifies supported files by their bytes, not their names', () => {
    expect(detectFile(Buffer.from('%PDF-1.7 ...'), 'x.txt')).toMatchObject({ ok: true, kind: 'PDF' });
    expect(detectFile(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]), 'a.bin')).toMatchObject({ ok: true, mime: 'image/png' });
    expect(detectFile(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]), 'a.bin')).toMatchObject({ ok: true, mime: 'image/jpeg' });
    expect(detectFile(zip('word/document.xml'))).toMatchObject({ ok: true, kind: 'WORD' });
    expect(detectFile(zip('xl/workbook.xml'))).toMatchObject({ ok: true, kind: 'SPREADSHEET' });
  });
  it('accepts UTF-8 CSV only when named .csv', () => {
    const csv = Buffer.from('Name,Designation\nరమేష్,Officer\n', 'utf8');
    expect(detectFile(csv, 'list.csv')).toMatchObject({ ok: true, kind: 'SPREADSHEET', mime: 'text/csv' });
    expect(detectFile(csv, 'list.txt').ok).toBe(false);
    expect(detectFile(Buffer.from([0x4e, 0x61, 0x6d, 0x65, 0x2c, 0xe9, 0x0a]), 'latin.csv')).toMatchObject({ ok: false });
  });
  it('explains why legacy Office files and other content are rejected', () => {
    const ole = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]);
    expect(detectFile(ole, 'old.doc')).toMatchObject({ ok: false, reason: expect.stringContaining('.docx') });
    expect(detectFile(Buffer.from('MZ\x90\x00\x03\x00\x00\x00'), 'run.pdf').ok).toBe(false);
    expect(detectFile(Buffer.from('<script>alert(1)</script>'), 'a.html').ok).toBe(false);
    expect(detectFile(zip('ppt/slides'), 'a.pptx').ok).toBe(false);
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  });
});

describe('sanitizeFileName', () => {
  it('strips paths and unsafe characters but keeps Telugu letters', () => {
    expect(sanitizeFileName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFileName('ఆహ్వానం final (1).pdf')).toBe('ఆహ్వానం_final_1_.pdf');
  });
});
