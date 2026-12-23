import { AccountStatus, Role } from '@prisma/client';
import { env } from './config/env';
import { logger } from './lib/logger';
import { hashPassword, passwordSchema } from './lib/password';
import { prisma } from './lib/prisma';

/**
 * Creates the first Super Admin from environment variables, only when none exists.
 * Idempotent and safe with several instances (unique constraints decide the winner).
 */
export async function bootstrapSuperAdmin(): Promise<void> {
  const email = env.SEED_SUPERADMIN_EMAIL?.trim().toLowerCase();
  const password = env.SEED_SUPERADMIN_PASSWORD;
  if (!email || !password) return;
  if ((await prisma.employee.count({ where: { role: Role.SUPER_ADMIN } })) > 0) return;

  const ok = passwordSchema.safeParse(password);
  if (!ok.success) {
    logger.error({ issues: ok.error.issues.map((i) => i.message) }, 'SEED_SUPERADMIN_PASSWORD does not meet the password policy; Super Admin not created');
    return;
  }
  try {
    const dept = await prisma.department.upsert({ where: { code: 'RTGS' }, update: {}, create: { code: 'RTGS', name: 'Real Time Governance Society' } });
    await prisma.employee.create({
      data: {
        employeeCode: 'RTGS-SA-001',
        name: env.SEED_SUPERADMIN_NAME ?? 'Super Administrator',
        designation: 'Super Administrator',
        departmentId: dept.id,
        email,
        username: (env.SEED_SUPERADMIN_USERNAME ?? email).trim().toLowerCase(),
        passwordHash: await hashPassword(password),
        role: Role.SUPER_ADMIN,
        status: AccountStatus.ACTIVE,
      },
    });
    logger.info({ email }, 'Super Admin created from environment');
  } catch (err) {
    logger.error({ err }, 'Could not create Super Admin (another instance may have created it, or the email/username is already taken)');
  }
}
