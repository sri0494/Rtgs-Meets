import { AccountStatus, AuthTokenType, type Employee } from '@prisma/client';
import { env } from '../../config/env';
import { AppError } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { sendMail } from '../../lib/mailer';
import { dummyHash, hashPassword, verifyPassword } from '../../lib/password';
import { prisma } from '../../lib/prisma';
import { randomToken, sha256, signAccessToken } from '../../lib/tokens';
import { writeAudit } from '../audit/audit.service';
import { getEffectivePermissions } from '../permissions/permission.service';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const RESET_TTL_MS = 60 * 60 * 1000;
const day = 24 * 60 * 60 * 1000;

export interface Ctx {
  ip?: string;
  userAgent?: string;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: PublicUser;
}

export interface PublicUser {
  id: string;
  employeeCode: string;
  name: string;
  designation: string;
  email: string;
  role: Employee['role'];
  departmentId: string;
}

const toPublic = (e: Employee): PublicUser => ({
  id: e.id,
  employeeCode: e.employeeCode,
  name: e.name,
  designation: e.designation,
  email: e.email,
  role: e.role,
  departmentId: e.departmentId,
});

async function issueSession(emp: Employee, ctx: Ctx): Promise<Session> {
  const refreshToken = randomToken();
  await prisma.refreshSession.create({
    data: {
      employeeId: emp.id,
      tokenHash: sha256(refreshToken),
      expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * day),
      userAgent: ctx.userAgent?.slice(0, 255),
      ip: ctx.ip,
    },
  });
  return {
    accessToken: signAccessToken({ sub: emp.id, role: emp.role, tv: emp.tokenVersion }),
    refreshToken,
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    user: toPublic(emp),
  };
}

export async function login(input: { identifier: string; password: string }, ctx: Ctx): Promise<Session> {
  const identifier = input.identifier.trim().toLowerCase();
  const emp = await prisma.employee.findFirst({ where: { OR: [{ email: identifier }, { username: identifier }] } });

  // Always run one argon2 verify so response time does not reveal whether the account exists.
  const ok = await verifyPassword(emp?.passwordHash ?? (await dummyHash()), input.password);
  const invalid = new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username or password.');

  if (!emp || !emp.passwordHash) {
    await writeAudit(prisma, { action: 'LOGIN_FAILED', entity: 'Employee', changes: { identifier }, ip: ctx.ip });
    throw invalid;
  }

  const actor = { id: emp.id, name: emp.name };
  if (emp.lockedUntil && emp.lockedUntil > new Date()) {
    throw new AppError(423, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again later.');
  }

  if (!ok) {
    const updated = await prisma.employee.update({
      where: { id: emp.id },
      data: { failedLoginCount: { increment: 1 } },
      select: { failedLoginCount: true },
    });
    if (updated.failedLoginCount >= MAX_FAILED_ATTEMPTS) {
      await prisma.employee.update({
        where: { id: emp.id },
        data: { failedLoginCount: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) },
      });
      await writeAudit(prisma, { actor, action: 'ACCOUNT_LOCKED', entity: 'Employee', entityId: emp.id, ip: ctx.ip });
    }
    await writeAudit(prisma, { actor, action: 'LOGIN_FAILED', entity: 'Employee', entityId: emp.id, ip: ctx.ip });
    throw invalid;
  }

  // Credentials are correct from here on, so state-specific messages leak nothing.
  if (emp.status === AccountStatus.PENDING_ACTIVATION) {
    throw new AppError(403, 'ACTIVATION_REQUIRED', 'Activate your account using the link sent to your email.');
  }
  if (emp.status !== AccountStatus.ACTIVE || !emp.loginEnabled) {
    throw new AppError(403, 'ACCOUNT_DISABLED', 'Your account is disabled. Contact your administrator.');
  }

  const fresh = await prisma.employee.update({
    where: { id: emp.id },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
  });
  await writeAudit(prisma, { actor, action: 'LOGIN', entity: 'Employee', entityId: emp.id, ip: ctx.ip });
  return issueSession(fresh, ctx);
}

/** Rotating refresh tokens with reuse detection: replaying a revoked token kills every session. */
export async function refresh(refreshToken: string, ctx: Ctx): Promise<Session> {
  const session = await prisma.refreshSession.findUnique({
    where: { tokenHash: sha256(refreshToken) },
    include: { employee: true },
  });
  const fail = new AppError(401, 'INVALID_REFRESH_TOKEN', 'Your session has expired. Please sign in again.');
  if (!session) throw fail;

  if (session.revokedAt) {
    await prisma.refreshSession.updateMany({
      where: { employeeId: session.employeeId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await writeAudit(prisma, {
      actor: { id: session.employee.id, name: session.employee.name },
      action: 'TOKEN_REUSE_DETECTED',
      entity: 'Employee',
      entityId: session.employeeId,
      ip: ctx.ip,
    });
    throw fail;
  }
  const emp = session.employee;
  if (session.expiresAt <= new Date() || emp.status !== 'ACTIVE' || !emp.loginEnabled) throw fail;

  // Atomic claim: only one concurrent refresh can win.
  const claimed = await prisma.refreshSession.updateMany({
    where: { id: session.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (claimed.count !== 1) throw fail;
  return issueSession(emp, ctx);
}

export async function logout(refreshToken: string | undefined, ctx: Ctx): Promise<void> {
  if (!refreshToken) return;
  const session = await prisma.refreshSession.findUnique({
    where: { tokenHash: sha256(refreshToken) },
    include: { employee: { select: { id: true, name: true } } },
  });
  if (!session) return;
  await prisma.refreshSession.updateMany({ where: { id: session.id, revokedAt: null }, data: { revokedAt: new Date() } });
  await writeAudit(prisma, { actor: session.employee, action: 'LOGOUT', entity: 'Employee', entityId: session.employee.id, ip: ctx.ip });
}

export async function getMe(employeeId: string): Promise<{ user: PublicUser; permissions: Awaited<ReturnType<typeof getEffectivePermissions>> }> {
  const emp = await prisma.employee.findUniqueOrThrow({ where: { id: employeeId } });
  return { user: toPublic(emp), permissions: await getEffectivePermissions(emp) };
}

/** Creates a one-time token (hash stored, raw value only ever emailed). Reused by Phase 2 for activation links. */
export async function createAuthToken(employeeId: string, type: AuthTokenType, ttlMs: number): Promise<string> {
  const raw = randomToken();
  await prisma.$transaction([
    prisma.authToken.deleteMany({ where: { employeeId, type, usedAt: null } }),
    prisma.authToken.create({ data: { employeeId, type, tokenHash: sha256(raw), expiresAt: new Date(Date.now() + ttlMs) } }),
  ]);
  return raw;
}

/** Always resolves without revealing whether the email is registered. */
export async function requestPasswordReset(emailInput: string, ctx: Ctx): Promise<void> {
  const email = emailInput.trim().toLowerCase();
  const emp = await prisma.employee.findUnique({ where: { email } });
  if (!emp || emp.status === AccountStatus.INACTIVE) return;

  const raw = await createAuthToken(emp.id, AuthTokenType.PASSWORD_RESET, RESET_TTL_MS);
  await writeAudit(prisma, { actor: { id: emp.id, name: emp.name }, action: 'PASSWORD_RESET_REQUESTED', entity: 'Employee', entityId: emp.id, ip: ctx.ip });

  // Not awaited: keeps response time identical for registered and unregistered emails.
  void sendMail({
    to: emp.email,
    subject: 'RTGS: reset your password',
    text: `Hello ${emp.name},\n\nUse this link within 1 hour to set a new password:\n${env.APP_URL}/reset-password?token=${raw}\n\nIf you did not request this, ignore this email.`,
  }).catch((err) => logger.error({ err, employeeId: emp.id }, 'Failed to send reset email'));
}

/** Handles both password reset and first-time account activation. */
export async function completePasswordSetup(token: string, newPassword: string, ctx: Ctx): Promise<void> {
  const bad = new AppError(400, 'INVALID_TOKEN', 'This link is invalid or has expired. Request a new one.');
  const record = await prisma.authToken.findUnique({ where: { tokenHash: sha256(token) }, include: { employee: true } });
  if (!record || record.usedAt || record.expiresAt <= new Date()) throw bad;

  const passwordHash = await hashPassword(newPassword);
  const wasPending = record.employee.status === AccountStatus.PENDING_ACTIVATION;

  await prisma.$transaction(async (tx) => {
    const claimed = await tx.authToken.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: new Date() } });
    if (claimed.count !== 1) throw bad;
    await tx.employee.update({
      where: { id: record.employeeId },
      data: {
        passwordHash,
        status: wasPending ? AccountStatus.ACTIVE : record.employee.status,
        tokenVersion: { increment: 1 },
        failedLoginCount: 0,
        lockedUntil: null,
      },
    });
    await tx.refreshSession.updateMany({ where: { employeeId: record.employeeId, revokedAt: null }, data: { revokedAt: new Date() } });
    await writeAudit(tx, {
      actor: { id: record.employee.id, name: record.employee.name },
      action: wasPending ? 'ACCOUNT_ACTIVATED' : 'PASSWORD_RESET_COMPLETED',
      entity: 'Employee',
      entityId: record.employeeId,
      ip: ctx.ip,
    });
  });
}

export async function changePassword(employeeId: string, currentPassword: string, newPassword: string, ctx: Ctx): Promise<void> {
  const emp = await prisma.employee.findUniqueOrThrow({ where: { id: employeeId } });
  if (!emp.passwordHash || !(await verifyPassword(emp.passwordHash, currentPassword))) {
    throw new AppError(400, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect.');
  }
  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction(async (tx) => {
    await tx.employee.update({ where: { id: emp.id }, data: { passwordHash, tokenVersion: { increment: 1 } } });
    await tx.refreshSession.updateMany({ where: { employeeId: emp.id, revokedAt: null }, data: { revokedAt: new Date() } });
    await writeAudit(tx, { actor: { id: emp.id, name: emp.name }, action: 'PASSWORD_CHANGED', entity: 'Employee', entityId: emp.id, ip: ctx.ip });
  });
}
