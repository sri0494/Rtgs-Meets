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
  | 'PERMISSIONS_UPDATED'
  | 'PASSWORD_CHANGED'
<<<<<<< HEAD
  | 'EMPLOYEE_CREATED'
=======
  | 'EMPLOYEE_CREATED' | 'EMPLOYEE_DELETED'
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  | 'EMPLOYEE_UPDATED'
  | 'EMPLOYEE_STATUS_CHANGED'
  | 'EMPLOYEE_IMPORT'
  | 'DEPARTMENT_CREATED'
  | 'DEPARTMENT_UPDATED'
  | 'INVITATION_SUBMITTED'
  | 'AI_EXTRACTION_COMPLETED'
  | 'AI_EXTRACTION_FAILED'
  | 'INVITATION_EDITED'
  | 'INVITATION_APPROVED'
  | 'INVITATION_REJECTED'
  | 'CORRECTION_REQUESTED'
  | 'DUPLICATE_IDENTIFIED'
  | 'DUPLICATE_RESOLVED'
  | 'REPORT_DOWNLOADED'
<<<<<<< HEAD
  | 'DOCUMENT_VIEWED';
=======
  | 'DOCUMENT_VIEWED'
  | 'MEETING_CREATED'
  | 'MEETING_UPDATED'
  | 'MEETING_STATUS_CHANGED'
  | 'SUBMISSION_DRAFT_CREATED'
  | 'SUBMISSION_SUBMITTED';
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237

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
