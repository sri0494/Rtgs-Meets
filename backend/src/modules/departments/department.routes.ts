import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { clientCtx, requireAuth } from '../../lib/request';
import { authenticate, requireRole } from '../../middleware/auth';
import { writeAudit } from '../audit/audit.service';

const router = Router();
const body = z.object({ code: z.string().trim().toUpperCase().min(2).max(20).regex(/^[A-Z0-9_-]+$/), name: z.string().trim().min(2).max(200) });

router.get('/', authenticate, async (_req, res) => {
  const items = await prisma.department.findMany({ orderBy: { name: 'asc' }, select: { id: true, code: true, name: true, isActive: true } });
  res.json({ items });
});

router.post('/', authenticate, requireRole('SUPER_ADMIN'), async (req, res) => {
  const data = body.parse(req.body);
  const actor = requireAuth(req);
  const dept = await prisma.$transaction(async (tx) => {
    const d = await tx.department.create({ data });
    await writeAudit(tx, { actor, action: 'DEPARTMENT_CREATED', entity: 'Department', entityId: d.id, changes: data, ip: clientCtx(req).ip });
    return d;
  });
  res.status(201).json(dept);
});

router.patch('/:id', authenticate, requireRole('SUPER_ADMIN'), async (req, res) => {
  const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
  const patch = z.object({ name: z.string().trim().min(2).max(200).optional(), isActive: z.boolean().optional() }).strict().parse(req.body);
  const actor = requireAuth(req);
  if (!(await prisma.department.findUnique({ where: { id }, select: { id: true } }))) throw new AppError(404, 'NOT_FOUND', 'Department not found.');
  const dept = await prisma.$transaction(async (tx) => {
    const d = await tx.department.update({ where: { id }, data: patch });
    await writeAudit(tx, { actor, action: 'DEPARTMENT_UPDATED', entity: 'Department', entityId: id, changes: patch, ip: clientCtx(req).ip });
    return d;
  });
  res.json(dept);
});

export default router;
