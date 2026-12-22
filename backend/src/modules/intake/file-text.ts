import ExcelJS from 'exceljs';
import { AppError } from '../../lib/errors';

const MAX_CHARS = 200_000;

/** Flattens an .xlsx or .csv into plain text rows so the AI can read tabular attendee lists. */
export async function spreadsheetToText(buf: Buffer, mime: string): Promise<string> {
  if (mime === 'text/csv') return buf.toString('utf8').replace(/^\uFEFF/, '').slice(0, MAX_CHARS);
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf as never);
  } catch {
    throw new AppError(422, 'UNREADABLE_FILE', 'The Excel file could not be opened. It may be corrupt or password-protected.');
  }
  const lines: string[] = [];
  wb.eachSheet((ws) => {
    lines.push(`# Sheet: ${ws.name}`);
    ws.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: true }, (c) => cells.push((c.text ?? '').toString().trim()));
      lines.push(cells.join(' | '));
    });
  });
  const text = lines.join('\n').slice(0, MAX_CHARS);
  if (text.replace(/#.*\n?/g, '').trim() === '') throw new AppError(422, 'EMPTY_DOCUMENT', 'The spreadsheet contains no data.');
  return text;
}
