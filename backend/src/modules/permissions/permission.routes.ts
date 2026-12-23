import { PermissionKey, type Employee, type EmployeePermission } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { clientCtx, requireAuth, type AuthContext } from '../../lib/request';
import { authenticate, requireRole } from '../../middleware/auth';
import { writeAudit } from '../audit/audit.service';
import { PERMISSION_LABELS } from './permission.constants';
import { ALL_PERMISSIONS, getEffectivePermissions } from './permission.service';

const router = Router();

const idParam = z.object({ id: z.string().uuid() });

const grantSchema = z
  .object({
    permission: z.nativeEnum(PermissionKey),
    allowed: z.boolean(),
    startsAt: z.coerce.date().nullish(),
    expiresAt: z.coerce.date().nullish(),
  })
  .refine((g) => !g.startsAt || !g.expiresAt || g.expiresAt > g.startsAt, { message: 'expiresAt must be after startsAt', path: ['expiresAt'] });

const putSchema = z
  .object({
    grants: z
      .array(grantSchema)
      .max(ALL_PERMISSIONS.length)
      .refine((a) => new Set(a.map((g) => g.permission)).size === a.length, { message: 'Duplicate permission in request' }),
    loginEnabled: z.boolean().optional(),
  })
  .strict();

type Target = Pick<Employee, 'id' | 'name' | 'role' | 'status' | 'loginEnabled' | 'departmentId' | 'reportsToId'>;

async function loadTarget(id: string): Promise<Target> {
  const t = await prisma.employee.findUnique({
    where: { id },
    select: { id: true, name: true, role: true, status: true, loginEnabled: true, departmentId: true, reportsToId: true },
  });
  if (!t) throw new AppError(404, 'NOT_FOUND', 'Employee not found.');
  return t;
}

/** Super Admin: anyone. Admin: only EMPLOYEE accounts that report to them. */
function canManage(actor: AuthContext, target: Target): boolean {
  if (actor.role === 'SUPER_ADMIN') return true;
<<<<<<< HEAD
  return actor.role === 'ADMIN' && target.role === 'EMPLOYEE' && target.reportsToId === actor.id;
=======
  return actor.role === 'ADMIN' && (target.role === 'EMPLOYEE' || target.role === 'MANAGER');
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
}

const snapshot = (rows: readonly EmployeePermission[]) =>
  rows
    .map((r) => ({ permission: r.permission, allowed: r.allowed, startsAt: r.startsAt?.toISOString() ?? null, expiresAt: r.expiresAt?.toISOString() ?? null }))
    .sort((a, b) => a.permission.localeCompare(b.permission));

router.get('/permissions', authenticate, requireRole('SUPER_ADMIN', 'ADMIN'), (_req, res) => {
  res.json({ permissions: ALL_PERMISSIONS.map((key) => ({ key, label: PERMISSION_LABELS[key] })) });
});

const idList = z.array(z.string().uuid()).min(1).max(500);
const bulkSchema = z
  .object({
    employeeIds: idList.optional(),
    departmentId: z.string().uuid().optional(),
    templateId: z.string().uuid().optional(),
    grants: z.array(grantSchema).min(1).max(ALL_PERMISSIONS.length).optional(),
    startsAt: z.coerce.date().nullish(),
    expiresAt: z.coerce.date().nullish(),
  })
  .strict()
  .refine((b) => Number(!!b.employeeIds) + Number(!!b.departmentId) === 1, { message: 'Provide exactly one of employeeIds or departmentId' })
  .refine((b) => Number(!!b.templateId) + Number(!!b.grants) === 1, { message: 'Provide exactly one of templateId or grants' })
  .refine((b) => !b.startsAt || !b.expiresAt || b.expiresAt > b.startsAt, { message: 'expiresAt must be after startsAt' });

router.get('/permissions/templates', authenticate, requireRole('SUPER_ADMIN', 'ADMIN'), async (_req, res) => {
  res.json({ items: await prisma.permissionTemplate.findMany({ orderBy: { name: 'asc' } }) });
});

router.post('/permissions/templates', authenticate, requireRole('SUPER_ADMIN'), async (req, res) => {
  const body = z
    .object({ name: z.string().trim().min(2).max(100), description: z.string().trim().max(300).optional(), permissions: z.array(z.nativeEnum(PermissionKey)).min(1).max(ALL_PERMISSIONS.length) })
    .strict()
    .parse(req.body);
  res.status(201).json(await prisma.permissionTemplate.create({ data: { ...body, permissions: [...new Set(body.permissions)] } }));
});

/** Apply a template or explicit grants to many employees, or to a whole department (Super Admin only). */
router.post('/permissions/bulk-assign', authenticate, requireRole('SUPER_ADMIN', 'ADMIN'), async (req, res) => {
  const body = bulkSchema.parse(req.body);
  const actor = requireAuth(req);
  const window = { startsAt: body.startsAt ?? null, expiresAt: body.expiresAt ?? null };

  let grants: { permission: PermissionKey; allowed: boolean; startsAt: Date | null; expiresAt: Date | null }[];
  if (body.templateId) {
    const t = await prisma.permissionTemplate.findUnique({ where: { id: body.templateId } });
    if (!t) throw new AppError(404, 'NOT_FOUND', 'Template not found.');
    grants = t.permissions.map((permission) => ({ permission, allowed: true, ...window }));
  } else {
    grants = (body.grants ?? []).map((g) => ({ permission: g.permission, allowed: g.allowed, startsAt: g.startsAt ?? window.startsAt, expiresAt: g.expiresAt ?? window.expiresAt }));
  }
  const grantedById = actor.id;

  if (body.departmentId) {
    if (actor.role !== 'SUPER_ADMIN') throw new AppError(403, 'FORBIDDEN', 'Only a Super Admin can change department-wide access.');
    if (!(await prisma.department.findUnique({ where: { id: body.departmentId }, select: { id: true } }))) throw new AppError(404, 'NOT_FOUND', 'Department not found.');
    const departmentId = body.departmentId;
    await prisma.$transaction(async (tx) => {
      for (const g of grants) {
        await tx.departmentPermission.upsert({
          where: { departmentId_permission: { departmentId, permission: g.permission } },
          create: { departmentId, ...g, grantedById },
          update: { allowed: g.allowed, startsAt: g.startsAt, expiresAt: g.expiresAt, grantedById },
        });
      }
      await writeAudit(tx, { actor, action: 'PERMISSIONS_UPDATED', entity: 'Department', entityId: departmentId, changes: { grants: grants.map((g) => ({ permission: g.permission, allowed: g.allowed, startsAt: g.startsAt?.toISOString() ?? null, expiresAt: g.expiresAt?.toISOString() ?? null })) }, ip: clientCtx(req).ip });
    });
    res.json({ applied: grants.length, target: 'department' });
    return;
  }

  const ids = [...new Set(body.employeeIds ?? [])];
  const targets = await prisma.employee.findMany({ where: { id: { in: ids } }, select: { id: true, role: true, reportsToId: true } });
  if (targets.length !== ids.length) throw new AppError(404, 'NOT_FOUND', 'One or more employees were not found.');
  for (const t of targets) {
    if (t.role === 'SUPER_ADMIN') throw new AppError(400, 'INVALID_TARGET', 'Super Admin permissions are implicit.');
    if (!canManage(actor, { ...t } as Target)) throw new AppError(403, 'FORBIDDEN', 'You do not manage one or more of these employees.');
  }
  await prisma.$transaction(async (tx) => {
    for (const t of targets) {
      for (const g of grants) {
        await tx.employeePermission.upsert({
          where: { employeeId_permission: { employeeId: t.id, permission: g.permission } },
          create: { employeeId: t.id, ...g, grantedById },
          update: { allowed: g.allowed, startsAt: g.startsAt, expiresAt: g.expiresAt, grantedById },
        });
      }
      await writeAudit(tx, { actor, action: 'PERMISSIONS_UPDATED', entity: 'Employee', entityId: t.id, changes: { bulk: true, grants: grants.map((g) => ({ permission: g.permission, allowed: g.allowed, startsAt: g.startsAt?.toISOString() ?? null, expiresAt: g.expiresAt?.toISOString() ?? null })) }, ip: clientCtx(req).ip });
    }
  });
  res.json({ applied: grants.length, employees: targets.length, target: 'employees' });
});

router.get('/permissions/audit', authenticate, requireRole('SUPER_ADMIN', 'ADMIN'), async (req, res) => {
  const q = z
    .object({ employeeId: z.string().uuid().optional(), limit: z.coerce.number().int().min(1).max(200).default(50), cursor: z.string().uuid().optional() })
    .parse(req.query);
  const actor = requireAuth(req);
  if (actor.role === 'ADMIN') {
    if (!q.employeeId) throw new AppError(400, 'VALIDATION_ERROR', 'employeeId is required for administrators.');
    if (!canManage(actor, await loadTarget(q.employeeId))) throw new AppError(403, 'FORBIDDEN', 'You do not manage this employee.');
  }
  const rows = await prisma.auditLog.findMany({
    where: { action: 'PERMISSIONS_UPDATED', ...(q.employeeId ? { entityId: q.employeeId } : {}) },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: q.limit + 1,
    ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
  });
  const page = rows.slice(0, q.limit);
  res.json({ items: page, nextCursor: rows.length > q.limit ? page[page.length - 1]?.id ?? null : null });
});

router.get('/employees/:id/permissions', authenticate, async (req, res) => {
  const { id } = idParam.parse(req.params);
  const actor = requireAuth(req);
  const target = await loadTarget(id);
  if (actor.id !== target.id && !canManage(actor, target)) throw new AppError(403, 'FORBIDDEN', 'You do not have access to this employee.');
  const explicit = await prisma.employeePermission.findMany({ where: { employeeId: id } });
  res.json({
    employee: { id: target.id, name: target.name, loginEnabled: target.loginEnabled },
    explicit: snapshot(explicit),
    effective: await getEffectivePermissions(target),
  });
});

router.put('/employees/:id/permissions', authenticate, requireRole('SUPER_ADMIN', 'ADMIN'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const body = putSchema.parse(req.body);
  const actor = requireAuth(req);
  const target = await loadTarget(id);

  if (!canManage(actor, target)) throw new AppError(403, 'FORBIDDEN', 'You do not manage this employee.');
  if (target.role === 'SUPER_ADMIN') throw new AppError(400, 'INVALID_TARGET', 'Super Admin permissions are implicit and cannot be edited.');

  const after = await prisma.$transaction(async (tx) => {
    const before = await tx.employeePermission.findMany({ where: { employeeId: id } });
    const keys = body.grants.map((g) => g.permission);

    // PUT = full replacement of this employee's explicit overrides.
    await tx.employeePermission.deleteMany({ where: { employeeId: id, permission: { notIn: keys } } });
    for (const g of body.grants) {
      const data = { allowed: g.allowed, startsAt: g.startsAt ?? null, expiresAt: g.expiresAt ?? null, grantedById: actor.id };
      await tx.employeePermission.upsert({
        where: { employeeId_permission: { employeeId: id, permission: g.permission } },
        create: { employeeId: id, permission: g.permission, ...data },
        update: data,
      });
    }

    const loginChanged = body.loginEnabled !== undefined && body.loginEnabled !== target.loginEnabled;
    if (loginChanged) {
      await tx.employee.update({
        where: { id },
        data: { loginEnabled: body.loginEnabled, ...(body.loginEnabled === false ? { tokenVersion: { increment: 1 } } : {}) },
      });
      if (body.loginEnabled === false) {
        await tx.refreshSession.updateMany({ where: { employeeId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      }
    }

    const result = await tx.employeePermission.findMany({ where: { employeeId: id } });
    await writeAudit(tx, {
      actor,
      action: 'PERMISSIONS_UPDATED',
      entity: 'Employee',
      entityId: id,
      changes: {
        before: snapshot(before),
        after: snapshot(result),
        ...(loginChanged ? { loginEnabled: { from: target.loginEnabled, to: body.loginEnabled ?? target.loginEnabled } } : {}),
      },
      ip: clientCtx(req).ip,
    });
    return result;
  });

  res.json({ explicit: snapshot(after), effective: await getEffectivePermissions(target) });
});

export default router;
