import { AccountStatus, Role } from '@prisma/client';
import ExcelJS from 'exceljs';
import { Readable } from 'node:stream';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
<<<<<<< HEAD
=======
import { mailOutcome } from '../../lib/mailer';
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
import { prisma } from '../../lib/prisma';
import type { AuthContext } from '../../lib/request';
import { writeAudit } from '../audit/audit.service';
import { MOBILE_RE, normalizeMobile, sendActivation } from './employee.service';

export const IMPORT_HEADERS = ['Employee ID', 'Employee Name', 'Designation', 'Department', 'Email', 'Mobile', 'Role', 'Status'] as const;
export type ImportHeader = (typeof IMPORT_HEADERS)[number];
export const MAX_IMPORT_ROWS = 500;

export interface RawRow {
  rowNumber: number;
  values: Record<ImportHeader, string>;
}
export interface ImportRecord {
  employeeCode: string;
  name: string;
  designation: string;
  departmentId: string;
  email: string;
  mobile: string | null;
<<<<<<< HEAD
  role: 'ADMIN' | 'EMPLOYEE';
=======
  role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE';
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  status: 'ACTIVE' | 'INACTIVE';
}
export interface ValidatedRow extends RawRow {
  record: ImportRecord | null;
  errors: string[];
}
export interface ImportContext {
  /** lower-cased department code or name -> department id */
  departments: ReadonlyMap<string, string>;
  existingCodes: ReadonlySet<string>;
  existingEmails: ReadonlySet<string>;
  existingMobiles: ReadonlySet<string>;
<<<<<<< HEAD
  allowedRoles: ReadonlyArray<'ADMIN' | 'EMPLOYEE'>;
=======
  allowedRoles: ReadonlyArray<'ADMIN' | 'MANAGER' | 'EMPLOYEE'>;
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
}

const emailOk = (v: string): boolean => z.string().email().max(254).safeParse(v).success;

/** Pure: validates every row and flags duplicates inside the file and against existing employees. */
export function validateRows(rows: readonly RawRow[], ctx: ImportContext): ValidatedRow[] {
  const seenCodes = new Set<string>();
  const seenEmails = new Set<string>();
  const seenMobiles = new Set<string>();

  return rows.map((row) => {
    const v = row.values;
    const errors: string[] = [];
    const code = v['Employee ID'].trim();
    const name = v['Employee Name'].trim();
    const designation = v['Designation'].trim();
    const email = v['Email'].trim().toLowerCase();
    const mobileRaw = v['Mobile'].trim();
    const mobile = mobileRaw ? normalizeMobile(mobileRaw) : '';
    const deptId = ctx.departments.get(v['Department'].trim().toLowerCase());

    if (!code) errors.push('Employee ID is required');
    else {
      if (code.length > 40) errors.push('Employee ID is too long');
      if (seenCodes.has(code.toLowerCase())) errors.push('Duplicate Employee ID in file');
      if (ctx.existingCodes.has(code.toLowerCase())) errors.push('Employee ID already exists');
    }
    if (name.length < 2) errors.push('Employee Name is required');
    if (designation.length < 2) errors.push('Designation is required');
    if (!v['Department'].trim()) errors.push('Department is required');
    else if (!deptId) errors.push(`Unknown department "${v['Department'].trim()}"`);

    if (!email) errors.push('Email is required');
    else if (!emailOk(email)) errors.push('Email is invalid');
    else {
      if (seenEmails.has(email)) errors.push('Duplicate Email in file');
      if (ctx.existingEmails.has(email)) errors.push('Email already exists');
    }
    if (mobile) {
      if (!MOBILE_RE.test(mobile)) errors.push('Mobile must be a valid 10-digit Indian number');
      else {
        if (seenMobiles.has(mobile)) errors.push('Duplicate Mobile in file');
        if (ctx.existingMobiles.has(mobile)) errors.push('Mobile already exists');
      }
    }

    const roleText = v['Role'].trim().toLowerCase();
<<<<<<< HEAD
    let role: 'ADMIN' | 'EMPLOYEE' | null = null;
    if (roleText === '' || roleText === 'employee') role = 'EMPLOYEE';
    else if (roleText === 'admin' || roleText === 'administrator') role = 'ADMIN';
    else errors.push('Role must be Employee or Admin');
=======
    let role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | null = null;
    if (roleText === '' || roleText === 'employee') role = 'EMPLOYEE';
    else if (roleText === 'admin' || roleText === 'administrator') role = 'ADMIN';
    else if (roleText === 'manager') role = 'MANAGER';
    else errors.push('Role must be Employee, Manager or Admin');
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
    if (role && !ctx.allowedRoles.includes(role)) errors.push(`You are not allowed to import role ${role}`);

    const statusText = v['Status'].trim().toLowerCase();
    let status: 'ACTIVE' | 'INACTIVE' | null = null;
    if (statusText === '' || statusText === 'active') status = 'ACTIVE';
    else if (statusText === 'inactive') status = 'INACTIVE';
    else errors.push('Status must be Active or Inactive');

    if (code) seenCodes.add(code.toLowerCase());
    if (email) seenEmails.add(email);
    if (mobile) seenMobiles.add(mobile);

    const record: ImportRecord | null =
      errors.length === 0 && deptId && role && status
        ? { employeeCode: code, name, designation, departmentId: deptId, email, mobile: mobile || null, role, status }
        : null;
    return { ...row, record, errors };
  });
}

export async function readRows(buffer: Buffer, fileName: string): Promise<RawRow[]> {
  const wb = new ExcelJS.Workbook();
  try {
    if (fileName.toLowerCase().endsWith('.csv')) await wb.csv.read(Readable.from(buffer));
    else await wb.xlsx.load(buffer as never);
  } catch {
    throw new AppError(400, 'UNREADABLE_FILE', 'The file could not be read. Use the provided .xlsx template or a UTF-8 .csv.');
  }
  const ws = wb.worksheets[0];
  if (!ws) throw new AppError(400, 'EMPTY_FILE', 'The file has no worksheet.');

  const colByHeader = new Map<string, number>();
  ws.getRow(1).eachCell((cell, col) => colByHeader.set(cell.text.trim().toLowerCase(), col));
  const missing = IMPORT_HEADERS.filter((h) => !colByHeader.has(h.toLowerCase()));
  if (missing.length) throw new AppError(400, 'MISSING_COLUMNS', `Missing column(s): ${missing.join(', ')}. Download the template.`);

  const rows: RawRow[] = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const values = {} as Record<ImportHeader, string>;
    for (const h of IMPORT_HEADERS) values[h] = (row.getCell(colByHeader.get(h.toLowerCase()) as number).text ?? '').trim();
    if (Object.values(values).every((x) => x === '')) return;
    rows.push({ rowNumber, values });
  });
  if (rows.length === 0) throw new AppError(400, 'EMPTY_FILE', 'The file contains no employee rows.');
  if (rows.length > MAX_IMPORT_ROWS) throw new AppError(400, 'TOO_MANY_ROWS', `A maximum of ${MAX_IMPORT_ROWS} rows can be imported at once.`);
  return rows;
}

async function buildContext(actor: AuthContext, rows: readonly RawRow[]): Promise<ImportContext> {
  const depts = await prisma.department.findMany({ where: { isActive: true }, select: { id: true, code: true, name: true } });
  const departments = new Map<string, string>();
  for (const d of depts) {
    departments.set(d.code.toLowerCase(), d.id);
    departments.set(d.name.toLowerCase(), d.id);
  }
  const codes = rows.map((r) => r.values['Employee ID'].trim()).filter(Boolean);
  const emails = rows.map((r) => r.values['Email'].trim().toLowerCase()).filter(Boolean);
  const mobiles = rows.map((r) => normalizeMobile(r.values['Mobile'])).filter(Boolean);
  const existing = await prisma.employee.findMany({
    where: { OR: [{ employeeCode: { in: codes, mode: 'insensitive' } }, { email: { in: emails } }, { mobile: { in: mobiles } }] },
    select: { employeeCode: true, email: true, mobile: true },
  });
  return {
    departments,
    existingCodes: new Set(existing.map((e) => e.employeeCode.toLowerCase())),
    existingEmails: new Set(existing.map((e) => e.email)),
    existingMobiles: new Set(existing.flatMap((e) => (e.mobile ? [e.mobile] : []))),
<<<<<<< HEAD
    allowedRoles: actor.role === 'SUPER_ADMIN' ? ['ADMIN', 'EMPLOYEE'] : ['EMPLOYEE'],
=======
    allowedRoles: actor.role === 'SUPER_ADMIN' ? ['ADMIN', 'MANAGER', 'EMPLOYEE'] : ['MANAGER', 'EMPLOYEE'],
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  };
}

export interface ImportResult {
  batchId?: string;
  total: number;
  valid: number;
  invalid: number;
  imported: number;
<<<<<<< HEAD
=======
  emailFailures?: number;
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  rows: ValidatedRow[];
}

export async function runImport(
  actor: AuthContext,
  file: { buffer: Buffer; name: string },
  opts: { commit: boolean; allowPartial: boolean },
  ip?: string,
): Promise<ImportResult> {
  const raw = await readRows(file.buffer, file.name);
  const rows = validateRows(raw, await buildContext(actor, raw));
  const valid = rows.filter((r) => r.record);
  const invalid = rows.length - valid.length;
  const base = { total: rows.length, valid: valid.length, invalid, rows };
  if (!opts.commit) return { ...base, imported: 0 };

  if (invalid > 0 && !opts.allowPartial) {
    throw new AppError(409, 'PARTIAL_IMPORT_NOT_CONFIRMED', `${invalid} row(s) are invalid. Fix them or explicitly confirm a partial import.`);
  }
  if (valid.length === 0) throw new AppError(400, 'NOTHING_TO_IMPORT', 'There are no valid rows to import.');

  const errors = rows.filter((r) => !r.record).map((r) => ({ rowNumber: r.rowNumber, values: r.values, errors: r.errors }));
  const { created, batchId } = await prisma.$transaction(async (tx) => {
    const created = await tx.employee.createManyAndReturn({
      data: valid.map((r) => {
        const rec = r.record as ImportRecord;
        return {
          employeeCode: rec.employeeCode,
          name: rec.name,
          designation: rec.designation,
          departmentId: rec.departmentId,
          email: rec.email,
          username: rec.email,
          mobile: rec.mobile,
<<<<<<< HEAD
          role: rec.role === 'ADMIN' ? Role.ADMIN : Role.EMPLOYEE,
          status: rec.status === 'ACTIVE' ? AccountStatus.PENDING_ACTIVATION : AccountStatus.INACTIVE,
          reportsToId: actor.role === 'ADMIN' ? actor.id : null,
=======
          role: rec.role === 'ADMIN' ? Role.ADMIN : rec.role === 'MANAGER' ? Role.MANAGER : Role.EMPLOYEE,
          status: rec.status === 'ACTIVE' ? AccountStatus.PENDING_ACTIVATION : AccountStatus.INACTIVE,
          reportsToId: null,
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
        };
      }),
      select: { id: true, name: true, email: true, status: true },
    });
    const batch = await tx.importBatch.create({
      data: { uploadedById: actor.id, fileName: file.name.slice(0, 200), total: rows.length, imported: created.length, rejected: invalid, errors },
    });
    await writeAudit(tx, {
      actor,
      action: 'EMPLOYEE_IMPORT',
      entity: 'ImportBatch',
      entityId: batch.id,
      changes: { fileName: file.name, total: rows.length, imported: created.length, rejected: invalid },
      ip,
    });
    return { created, batchId: batch.id };
  });

<<<<<<< HEAD
  for (const e of created) if (e.status === AccountStatus.PENDING_ACTIVATION) await sendActivation(e);
  return { ...base, batchId, imported: created.length };
=======
  let emailFailures = 0;
  for (const e of created) {
    if (e.status !== AccountStatus.PENDING_ACTIVATION) continue;
    if (!(await mailOutcome(() => sendActivation(e))).sent) emailFailures++;
  }
  return { ...base, batchId, imported: created.length, emailFailures };
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
}
