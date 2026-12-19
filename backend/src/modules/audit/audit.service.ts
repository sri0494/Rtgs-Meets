import type { Prisma, PrismaClient } from '@prisma/client';

export type AuditAction =
  | 'LOGIN'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'ACCOUNT_LOCKED'
  | 'TOKEN_REUSE_DETECTED'
  | 'PASSWORD_RESET_REQUESTED'
  | 'PASSWORD_RESET_COMPLETED'
  | 'ACCOUNT_ACTIVATED'
  | 'PERMISSIONS_UPDATED';

export type Db = PrismaClient | Prisma.TransactionClient;

export interface AuditEntry {
  actor?: { id: string; name: string } | null;
  action: AuditAction;
  entity: string;
  entityId?: string | null;
  changes?: Prisma.InputJsonValue;
  ip?: string | null;
}

/** Pass a transaction client to make the audit row atomic with the change it records. */
export async function writeAudit(db: Db, e: AuditEntry): Promise<void> {
  await db.auditLog.create({
    data: {
      actorId: e.actor?.id ?? null,
      actorName: e.actor?.name ?? 'system',
      action: e.action,
      entity: e.entity,
      entityId: e.entityId ?? null,
      changes: e.changes,
      ip: e.ip ?? null,
    },
  });
}
