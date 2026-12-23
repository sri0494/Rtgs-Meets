import ExcelJS from 'exceljs';
import type { Response } from 'express';

export interface Col<T> {
  header: string;
  width: number;
  kind?: 'date' | 'datetime';
  value: (row: T) => string | number | Date | null | undefined;
}

const IST_OFFSET_MS = 5.5 * 3600_000;
/** ExcelJS writes dates as UTC; shift so the sheet shows Indian Standard Time. */
export const toIst = (d: Date | null | undefined): Date | null => (d ? new Date(d.getTime() + IST_OFFSET_MS) : null);

export function buildSheet<T>(wb: ExcelJS.Workbook, name: string, cols: Col<T>[], rows: readonly T[]): ExcelJS.Worksheet {
  const ws = wb.addWorksheet(name.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = cols.map((c) => ({ header: c.header, width: c.width }));
  for (const r of rows) ws.addRow(cols.map((c) => c.value(r) ?? null));

  cols.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.alignment = { vertical: 'top', wrapText: true };
    if (c.kind === 'date') col.numFmt = 'dd-mmm-yyyy';
    if (c.kind === 'datetime') col.numFmt = 'dd-mmm-yyyy hh:mm';
  });

  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B5F4A' } };
  header.alignment = { vertical: 'middle', wrapText: true };
  header.height = 22;

  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:1' };
  return ws;
}

export async function sendWorkbook(res: Response, wb: ExcelJS.Workbook, baseName: string, format: 'xlsx' | 'csv'): Promise<void> {
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${baseName}-${stamp}.csv"`);
    res.write('\uFEFF'); // BOM so Excel renders Telugu correctly
    await wb.csv.write(res, { sheetName: wb.worksheets[0]?.name });
    res.end();
    return;
  }
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${baseName}-${stamp}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
}

export function newWorkbook(): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'RTGS Meeting Intelligence';
  wb.created = new Date();
  return wb;
}
