import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { authenticate, requireRole } from '../../middleware/auth';

const router = Router();

const query = z.object({
  action: z.string().max(60).optional(),
  actorId: z.string().uuid().optional(),
  entity: z.string().max(60).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.string().uuid().optional(),
});

router.get('/', authenticate, requireRole('SUPER_ADMIN'), async (req, res) => {
  const q = query.parse(req.query);
  const rows = await prisma.auditLog.findMany({
    where: {
      ...(q.action ? { action: q.action } : {}),
      ...(q.actorId ? { actorId: q.actorId } : {}),
      ...(q.entity ? { entity: q.entity } : {}),
      ...(q.from || q.to ? { createdAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } } : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: q.limit + 1,
    ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
  });
  const items = rows.slice(0, q.limit);
  res.json({ items, nextCursor: rows.length > q.limit ? items[items.length - 1]?.id ?? null : null });
});

export default router;
