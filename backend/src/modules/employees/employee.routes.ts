import { AccountStatus, PermissionKey, Prisma, Role } from '@prisma/client';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { buildSheet, newWorkbook, sendWorkbook } from '../../lib/excel';
import { pageSchema, skipTake } from '../../lib/pagination';
import { prisma } from '../../lib/prisma';
import { clientCtx, requireAuth, type AuthContext } from '../../lib/request';
import { employeeScope } from '../../lib/scope';
import { authenticate, requireRole } from '../../middleware/auth';
<<<<<<< HEAD
import { requestPasswordReset } from '../auth/auth.service';
=======
import { mailOutcome } from '../../lib/mailer';
import { sendPasswordReset } from '../auth/auth.service';
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
import { writeAudit } from '../audit/audit.service';
import { assertUnique, MOBILE_RE, normalizeMobile, sendActivation } from './employee.service';
import { IMPORT_HEADERS, runImport } from './import.service';

const router = Router();
router.use(authenticate, requireRole('SUPER_ADMIN', 'ADMIN'));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
const idParam = z.object({ id: z.string().uuid() });

const PUBLIC_SELECT = {
  id: true,
  employeeCode: true,
  name: true,
  designation: true,
  section: true,
  departmentId: true,
  department: { select: { id: true, code: true, name: true } },
  email: true,
  mobile: true,
  username: true,
  role: true,
  status: true,
  loginEnabled: true,
  reportsToId: true,
  reportsTo: { select: { id: true, name: true } },
  lastLoginAt: true,
  createdAt: true,
  _count: { select: { submissions: true } },
} satisfies Prisma.EmployeeSelect;

const mobile = z
  .string()
  .trim()
  .transform(normalizeMobile)
  .refine((v) => MOBILE_RE.test(v), 'Mobile must be a valid 10-digit Indian number');

const createSchema = z.object({
  employeeCode: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(200),
  designation: z.string().trim().min(2).max(200),
  departmentId: z.string().uuid(),
  section: z.string().trim().max(200).optional(),
  email: z.string().trim().toLowerCase().email().max(254),
  mobile: mobile.optional(),
  username: z.string().trim().toLowerCase().min(3).max(60).regex(/^[a-z0-9._@-]+$/, 'Letters, digits and . _ @ - only').optional(),
<<<<<<< HEAD
  role: z.enum(['ADMIN', 'EMPLOYEE']).default('EMPLOYEE'),
=======
  role: z.enum(['ADMIN', 'MANAGER', 'EMPLOYEE']).default('EMPLOYEE'),
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  reportsToId: z.string().uuid().nullish(),
  permissions: z.array(z.nativeEnum(PermissionKey)).max(20).optional(),
});

const updateSchema = z
  .object({
<<<<<<< HEAD
=======
    employeeCode: z.string().trim().min(2).max(40),
    username: z.string().trim().toLowerCase().min(3).max(60).regex(/^[a-z0-9._@-]+$/, 'Letters, digits and . _ @ - only'),
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
    name: z.string().trim().min(2).max(200),
    designation: z.string().trim().min(2).max(200),
    section: z.string().trim().max(200).nullable(),
    departmentId: z.string().uuid(),
    email: z.string().trim().toLowerCase().email().max(254),
    mobile: mobile.nullable(),
<<<<<<< HEAD
    role: z.enum(['ADMIN', 'EMPLOYEE']),
=======
    role: z.enum(['ADMIN', 'MANAGER', 'EMPLOYEE']),
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
    reportsToId: z.string().uuid().nullable(),
  })
  .partial()
  .strict();

async function loadManaged(actor: AuthContext, id: string) {
  const emp = await prisma.employee.findFirst({ where: { AND: [{ id }, employeeScope(actor)] }, select: PUBLIC_SELECT });
  if (!emp) throw new AppError(404, 'NOT_FOUND', 'Employee not found.');
  return emp;
}

<<<<<<< HEAD
/** An Admin can only touch EMPLOYEE accounts that report to them. */
function assertCanModify(actor: AuthContext, target: { id: string; role: Role; reportsToId: string | null }): void {
  if (actor.role === 'SUPER_ADMIN') return;
  if (target.role !== 'EMPLOYEE' || target.reportsToId !== actor.id) {
    throw new AppError(403, 'FORBIDDEN', 'You can only manage employees assigned to you.');
  }
=======
/** An Admin manages Employee and Manager accounts; only a Super Admin touches Admin accounts. */
function assertCanModify(actor: AuthContext, target: { id: string; role: Role; reportsToId: string | null }): void {
  if (actor.role === 'SUPER_ADMIN') return;
  if (target.role !== 'EMPLOYEE' && target.role !== 'MANAGER') throw new AppError(403, 'FORBIDDEN', 'Only a Super Admin can manage administrator accounts.');
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
}

async function assertAdminRef(id: string | null | undefined): Promise<void> {
  if (!id) return;
  const a = await prisma.employee.findUnique({ where: { id }, select: { role: true } });
<<<<<<< HEAD
  if (!a || (a.role !== 'ADMIN' && a.role !== 'SUPER_ADMIN')) throw new AppError(400, 'INVALID_REPORTING_ADMIN', 'Reporting administrator must be an Admin or Super Admin.');
=======
  if (!a || a.role === 'EMPLOYEE') throw new AppError(400, 'INVALID_REPORTING_ADMIN', 'The reporting manager must be a Manager, Admin or Super Admin.');
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
}

// ---- import (declared before /:id routes) ----
router.get('/import-template', async (_req, res) => {
  const wb = newWorkbook();
  const ws = buildSheet(
    wb,
    'Employees',
    IMPORT_HEADERS.map((h, i) => ({ header: h, width: i === 4 ? 32 : 20, value: (r: string[]) => r[i] })),
    [
      ['RTGS001', 'Employee One', 'Coordinator', 'RTGS', 'employee1@example.gov.in', '9XXXXXXXXX', 'Employee', 'Active'],
      ['RTGS002', 'Employee Two', 'Officer', 'Planning', 'employee2@example.gov.in', '9XXXXXXXXX', 'Employee', 'Active'],
    ],
  );
  ws.getColumn(6).numFmt = '@';
  await sendWorkbook(res, wb, 'rtgs-employee-import-template', 'xlsx');
});

router.post('/import', upload.single('file'), async (req, res) => {
  const q = z.object({ mode: z.enum(['preview', 'commit']).default('preview'), allowPartial: z.enum(['true', 'false']).default('false') }).parse(req.query);
  if (!req.file) throw new AppError(400, 'FILE_REQUIRED', 'Attach an .xlsx or .csv file in the "file" field.');
  if (!/\.(xlsx|csv)$/i.test(req.file.originalname)) throw new AppError(415, 'UNSUPPORTED_FILE', 'Only .xlsx and .csv files are accepted.');
  const result = await runImport(
    requireAuth(req),
    { buffer: req.file.buffer, name: Buffer.from(req.file.originalname, 'latin1').toString('utf8') },
    { commit: q.mode === 'commit', allowPartial: q.allowPartial === 'true' },
    clientCtx(req).ip,
  );
  res.json(result);
});

router.get('/import-errors', async (req, res) => {
  const { batchId } = z.object({ batchId: z.string().uuid() }).parse(req.query);
  const actor = requireAuth(req);
  const batch = await prisma.importBatch.findFirst({ where: { id: batchId, ...(actor.role === 'SUPER_ADMIN' ? {} : { uploadedById: actor.id }) } });
  if (!batch) throw new AppError(404, 'NOT_FOUND', 'Import batch not found.');
  type ErrRow = { rowNumber: number; values: Record<string, string>; errors: string[] };
  const rows = batch.errors as unknown as ErrRow[];
  const wb = newWorkbook();
  buildSheet(wb, 'Rejected rows', [
    { header: 'Row', width: 8, value: (r: ErrRow) => r.rowNumber },
    ...IMPORT_HEADERS.map((h) => ({ header: h, width: 20, value: (r: ErrRow) => r.values[h] ?? '' })),
    { header: 'Errors', width: 60, value: (r: ErrRow) => r.errors.join('; ') },
  ], rows);
  await sendWorkbook(res, wb, 'rtgs-employee-import-errors', 'xlsx');
});

// ---- CRUD ----
router.get('/', async (req, res) => {
  const q = pageSchema
    .extend({
      q: z.string().trim().max(100).optional(),
      departmentId: z.string().uuid().optional(),
      role: z.nativeEnum(Role).optional(),
      status: z.nativeEnum(AccountStatus).optional(),
    })
    .parse(req.query);
  const where: Prisma.EmployeeWhereInput = {
    AND: [
      employeeScope(requireAuth(req)),
      q.q ? { OR: [{ name: { contains: q.q, mode: 'insensitive' } }, { employeeCode: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q, mode: 'insensitive' } }] } : {},
      q.departmentId ? { departmentId: q.departmentId } : {},
      q.role ? { role: q.role } : {},
      q.status ? { status: q.status } : {},
    ],
  };
  const [items, total] = await Promise.all([
    prisma.employee.findMany({ where, select: PUBLIC_SELECT, orderBy: { name: 'asc' }, ...skipTake(q) }),
    prisma.employee.count({ where }),
  ]);
  res.json({ items, total, page: q.page, pageSize: q.pageSize });
});

router.post('/', async (req, res) => {
  const body = createSchema.parse(req.body);
  const actor = requireAuth(req);
<<<<<<< HEAD
  if (actor.role === 'ADMIN' && body.role !== 'EMPLOYEE') throw new AppError(403, 'FORBIDDEN', 'Only a Super Admin can create administrators.');
  const reportsToId = actor.role === 'ADMIN' ? actor.id : body.reportsToId ?? null;
=======
  if (actor.role === 'ADMIN' && body.role === 'ADMIN') throw new AppError(403, 'FORBIDDEN', 'Only a Super Admin can create administrators.');
  const reportsToId = body.reportsToId ?? null;
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  await assertAdminRef(reportsToId);
  const dept = await prisma.department.findFirst({ where: { id: body.departmentId, isActive: true }, select: { id: true } });
  if (!dept) throw new AppError(400, 'INVALID_DEPARTMENT', 'Department not found or inactive.');
  const username = body.username ?? body.email;
  await assertUnique({ employeeCode: body.employeeCode, email: body.email, mobile: body.mobile, username });

  const created = await prisma.$transaction(async (tx) => {
    const emp = await tx.employee.create({
      data: {
        employeeCode: body.employeeCode,
        name: body.name,
        designation: body.designation,
        section: body.section,
        departmentId: body.departmentId,
        email: body.email,
        mobile: body.mobile,
        username,
        role: body.role,
        reportsToId,
        status: AccountStatus.PENDING_ACTIVATION,
      },
      select: PUBLIC_SELECT,
    });
    if (body.permissions?.length) {
      await tx.employeePermission.createMany({
        data: [...new Set(body.permissions)].map((permission) => ({ employeeId: emp.id, permission, allowed: true, grantedById: actor.id })),
      });
    }
    await writeAudit(tx, { actor, action: 'EMPLOYEE_CREATED', entity: 'Employee', entityId: emp.id, changes: { employeeCode: emp.employeeCode, role: emp.role, departmentId: emp.departmentId, permissions: body.permissions ?? [] }, ip: clientCtx(req).ip });
    return emp;
  });
<<<<<<< HEAD
  await sendActivation(created);
  res.status(201).json(created);
=======
  const email = await mailOutcome(() => sendActivation(created));
  res.status(201).json({ ...created, email });
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
});

router.get('/:id', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const emp = await loadManaged(requireAuth(req), id);
  const grouped = await prisma.intake.groupBy({ by: ['status'], where: { submittedById: id }, _count: { _all: true }, _max: { createdAt: true } });
  const byStatus = Object.fromEntries(grouped.map((g) => [g.status, g._count._all]));
  const lastSubmissionAt = grouped.reduce<Date | null>((m, g) => (g._max.createdAt && (!m || g._max.createdAt > m) ? g._max.createdAt : m), null);
  res.json({ ...emp, stats: { byStatus, total: emp._count.submissions, lastSubmissionAt } });
});

router.put('/:id', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const patch = updateSchema.parse(req.body);
  const actor = requireAuth(req);
  const target = await loadManaged(actor, id);
  assertCanModify(actor, target);
<<<<<<< HEAD
  if ((patch.role !== undefined || patch.reportsToId !== undefined) && actor.role !== 'SUPER_ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'Only a Super Admin can change role or reporting administrator.');
=======
  if (patch.role !== undefined && actor.role !== 'SUPER_ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'Only a Super Admin can change a role.');
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  }
  if (target.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') throw new AppError(403, 'FORBIDDEN', 'Not allowed.');
  if (patch.departmentId) {
    if (!(await prisma.department.findFirst({ where: { id: patch.departmentId, isActive: true }, select: { id: true } }))) throw new AppError(400, 'INVALID_DEPARTMENT', 'Department not found or inactive.');
  }
  await assertAdminRef(patch.reportsToId);
  if (patch.reportsToId === id) throw new AppError(400, 'INVALID_REPORTING_ADMIN', 'An employee cannot report to themselves.');
<<<<<<< HEAD
  await assertUnique({ email: patch.email, mobile: patch.mobile ?? undefined }, id);
=======
  // A username that was just the old email follows the new email.
  if (patch.email && patch.username === undefined && target.username === target.email) patch.username = patch.email;
  await assertUnique({ employeeCode: patch.employeeCode, email: patch.email, mobile: patch.mobile ?? undefined, username: patch.username }, id);
  const emailChanged = patch.email !== undefined && patch.email !== target.email;
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237

  const before = Object.fromEntries(Object.keys(patch).map((k) => [k, (target as Record<string, unknown>)[k] ?? null]));
  const updated = await prisma.$transaction(async (tx) => {
    const roleChanged = patch.role !== undefined && patch.role !== target.role;
    const emp = await tx.employee.update({ where: { id }, data: { ...patch, ...(roleChanged ? { tokenVersion: { increment: 1 } } : {}) }, select: PUBLIC_SELECT });
    if (roleChanged) await tx.refreshSession.updateMany({ where: { employeeId: id, revokedAt: null }, data: { revokedAt: new Date() } });
<<<<<<< HEAD
    await writeAudit(tx, { actor, action: 'EMPLOYEE_UPDATED', entity: 'Employee', entityId: id, changes: { before: before as Prisma.InputJsonObject, after: patch as Prisma.InputJsonObject }, ip: clientCtx(req).ip });
    return emp;
  });
  res.json(updated);
=======
    // Activation and reset links already sent to the old address must stop working.
    if (emailChanged) await tx.authToken.deleteMany({ where: { employeeId: id } });
    await writeAudit(tx, { actor, action: 'EMPLOYEE_UPDATED', entity: 'Employee', entityId: id, changes: { before: before as Prisma.InputJsonObject, after: patch as Prisma.InputJsonObject }, ip: clientCtx(req).ip });
    return emp;
  });
  const email = emailChanged && updated.status === AccountStatus.PENDING_ACTIVATION ? await mailOutcome(() => sendActivation(updated)) : undefined;
  res.json({ ...updated, email });
});

/** Permanent delete, only for accounts with no official records; others must be deactivated. */
router.delete('/:id', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const actor = requireAuth(req);
  const target = await loadManaged(actor, id);
  assertCanModify(actor, target);
  if (id === actor.id) throw new AppError(400, 'INVALID_OPERATION', 'You cannot delete your own account.');
  if (target.role === 'SUPER_ADMIN') throw new AppError(403, 'FORBIDDEN', 'A Super Admin account cannot be deleted.');

  await prisma.$transaction(async (tx) => {
    const { _count } = await tx.employee.findUniqueOrThrow({
      where: { id },
      select: { _count: { select: { submissions: true, reviewed: true, meetingsCreated: true, importBatches: true } } },
    });
    if (Object.values(_count).some((n) => n > 0)) {
      throw new AppError(409, 'HAS_RECORDS', 'This person has submissions, reviews, meetings or uploads on record, so the account cannot be deleted. Deactivate it instead.');
    }
    await tx.employee.delete({ where: { id } });
    await writeAudit(tx, { actor, action: 'EMPLOYEE_DELETED', entity: 'Employee', entityId: id, changes: { employeeCode: target.employeeCode, name: target.name, email: target.email, role: target.role }, ip: clientCtx(req).ip });
  });
  res.status(204).end();
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
});

router.patch('/:id/status', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { status } = z.object({ status: z.enum(['ACTIVE', 'INACTIVE']) }).strict().parse(req.body);
  const actor = requireAuth(req);
  const target = await loadManaged(actor, id);
  assertCanModify(actor, target);
  if (id === actor.id) throw new AppError(400, 'INVALID_OPERATION', 'You cannot change your own account status.');
  if (target.role === 'SUPER_ADMIN' && actor.role !== 'SUPER_ADMIN') throw new AppError(403, 'FORBIDDEN', 'Not allowed.');

  const hasPassword = (await prisma.employee.findUnique({ where: { id }, select: { passwordHash: true } }))?.passwordHash != null;
  const next: AccountStatus = status === 'INACTIVE' ? AccountStatus.INACTIVE : hasPassword ? AccountStatus.ACTIVE : AccountStatus.PENDING_ACTIVATION;
  const updated = await prisma.$transaction(async (tx) => {
    const emp = await tx.employee.update({
      where: { id },
      data: { status: next, ...(next === AccountStatus.INACTIVE ? { tokenVersion: { increment: 1 } } : {}) },
      select: PUBLIC_SELECT,
    });
    if (next === AccountStatus.INACTIVE) await tx.refreshSession.updateMany({ where: { employeeId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await writeAudit(tx, { actor, action: 'EMPLOYEE_STATUS_CHANGED', entity: 'Employee', entityId: id, changes: { from: target.status, to: next }, ip: clientCtx(req).ip });
    return emp;
  });
<<<<<<< HEAD
  if (next === AccountStatus.PENDING_ACTIVATION) await sendActivation(updated);
  res.json(updated);
=======
  const email = next === AccountStatus.PENDING_ACTIVATION ? await mailOutcome(() => sendActivation(updated)) : undefined;
  res.json({ ...updated, email });
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
});

router.post('/:id/reset-password', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const actor = requireAuth(req);
  const target = await loadManaged(actor, id);
  assertCanModify(actor, target);
<<<<<<< HEAD
  await requestPasswordReset(target.email, clientCtx(req));
=======
  const out = await mailOutcome(() => sendPasswordReset(target, clientCtx(req).ip));
  if (!out.sent) throw new AppError(502, 'EMAIL_FAILED', out.error ?? 'The email could not be sent.');
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  res.status(202).json({ message: 'Password reset link sent to the employee.' });
});

router.post('/:id/resend-activation', async (req, res) => {
  const { id } = idParam.parse(req.params);
  const actor = requireAuth(req);
  const target = await loadManaged(actor, id);
  assertCanModify(actor, target);
  if (target.status !== AccountStatus.PENDING_ACTIVATION) throw new AppError(409, 'NOT_PENDING', 'This account is already activated.');
<<<<<<< HEAD
  await sendActivation(target);
=======
  const out = await mailOutcome(() => sendActivation(target));
  if (!out.sent) throw new AppError(502, 'EMAIL_FAILED', out.error ?? 'The email could not be sent.');
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  res.status(202).json({ message: 'Activation link sent.' });
});

export default router;
