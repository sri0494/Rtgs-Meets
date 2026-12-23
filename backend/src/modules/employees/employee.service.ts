import { AuthTokenType, type Employee } from '@prisma/client';
import { env } from '../../config/env';
import { AppError } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { sendMail } from '../../lib/mailer';
import { prisma } from '../../lib/prisma';
import { createAuthToken } from '../auth/auth.service';

export const MOBILE_RE = /^[6-9]\d{9}$/;

/** Accepts "98765 43210", "+91 98765 43210", "098765 43210" and returns 10 digits (or the cleaned input if it cannot). */
export function normalizeMobile(v: string): string {
  let d = v.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d;
}

export async function sendActivation(emp: Pick<Employee, 'id' | 'name' | 'email'>): Promise<void> {
  const raw = await createAuthToken(emp.id, AuthTokenType.ACTIVATION, 48 * 3600_000);
  void sendMail({
    to: emp.email,
    subject: 'RTGS: activate your account',
    text: `Hello ${emp.name},\n\nAn RTGS Meeting Intelligence account has been created for you.\nSet your password within 48 hours using this link:\n${env.APP_URL}/reset-password?token=${raw}&activate=1\n`,
  }).catch((err) => logger.error({ err, employeeId: emp.id }, 'Failed to send activation email'));
}

export async function assertUnique(
  f: { employeeCode?: string; email?: string; mobile?: string | null; username?: string },
  excludeId?: string,
): Promise<void> {
  const or = [
    f.employeeCode ? { employeeCode: f.employeeCode } : null,
    f.email ? { email: f.email } : null,
    f.mobile ? { mobile: f.mobile } : null,
    f.username ? { username: f.username } : null,
  ].filter((x): x is NonNullable<typeof x> => x !== null);
  if (or.length === 0) return;
  const hit = await prisma.employee.findFirst({
    where: { OR: or, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { employeeCode: true, email: true, mobile: true, username: true },
  });
  if (!hit) return;
  const field = f.employeeCode && hit.employeeCode === f.employeeCode ? 'employee ID' : f.email && hit.email === f.email ? 'email' : f.mobile && hit.mobile === f.mobile ? 'mobile number' : 'username';
  throw new AppError(409, 'DUPLICATE_EMPLOYEE', `An employee with this ${field} already exists.`);
}
