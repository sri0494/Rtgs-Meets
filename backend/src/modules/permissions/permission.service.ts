import { PermissionKey, type Role } from '@prisma/client';
import { prisma } from '../../lib/prisma';

export const ALL_PERMISSIONS: readonly PermissionKey[] = Object.values(PermissionKey);
export type EffectivePermissions = Record<PermissionKey, boolean>;

export interface Grant {
  permission: PermissionKey;
  allowed: boolean;
  startsAt: Date | null;
  expiresAt: Date | null;
}

const isActive = (g: Grant, now: Date): boolean =>
  (!g.startsAt || g.startsAt <= now) && (!g.expiresAt || g.expiresAt > now);

/**
 * Pure resolution order (highest precedence first):
 *   1. SUPER_ADMIN            -> everything allowed
 *   2. active employee grant  -> its allowed flag (explicit deny beats department allow)
 *   3. active department grant
 *   4. default deny
 * An expired/not-yet-started grant is ignored, so temporary access lapses with no cron job.
 */
export function resolvePermissions(
  role: Role,
  employeeGrants: readonly Grant[],
  departmentGrants: readonly Grant[],
  now: Date = new Date(),
): EffectivePermissions {
  const out = {} as EffectivePermissions;
  for (const key of ALL_PERMISSIONS) {
    if (role === 'SUPER_ADMIN') {
      out[key] = true;
      continue;
    }
    const emp = employeeGrants.find((g) => g.permission === key && isActive(g, now));
    if (emp) {
      out[key] = emp.allowed;
      continue;
    }
    const dep = departmentGrants.find((g) => g.permission === key && isActive(g, now));
    out[key] = dep?.allowed ?? false;
  }
  return out;
}

export async function getEffectivePermissions(emp: {
  id: string;
  role: Role;
  departmentId: string;
}): Promise<EffectivePermissions> {
  const [eg, dg] = await Promise.all([
    prisma.employeePermission.findMany({ where: { employeeId: emp.id } }),
    prisma.departmentPermission.findMany({ where: { departmentId: emp.departmentId } }),
  ]);
  return resolvePermissions(emp.role, eg, dg);
}
