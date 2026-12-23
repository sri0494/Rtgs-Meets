import type { RequestHandler } from 'express';
import type { PermissionKey, Role } from '@prisma/client';
import { AppError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../lib/request';
import { verifyAccessToken, type AccessClaims } from '../lib/tokens';
import { assertPermission } from '../modules/permissions/permission.service';

/**
 * Verifies the bearer token AND re-checks the account in the database on every request,
 * so deactivation, login-disable and password reset take effect immediately.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required.');

  let claims: AccessClaims;
  try {
    claims = verifyAccessToken(header.slice(7));
  } catch {
    throw new AppError(401, 'INVALID_TOKEN', 'Your session has expired. Please sign in again.');
  }

  const emp = await prisma.employee.findUnique({
    where: { id: claims.sub },
    select: { id: true, name: true, role: true, status: true, loginEnabled: true, departmentId: true, tokenVersion: true },
  });
  if (!emp || emp.tokenVersion !== claims.tv) {
    throw new AppError(401, 'INVALID_TOKEN', 'Your session has expired. Please sign in again.');
  }
  if (emp.status !== 'ACTIVE' || !emp.loginEnabled) {
    throw new AppError(403, 'ACCOUNT_DISABLED', 'Your account is disabled. Contact your administrator.');
  }
  req.auth = { id: emp.id, name: emp.name, role: emp.role, departmentId: emp.departmentId };
  next();
};

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    const auth = requireAuth(req);
    if (!roles.includes(auth.role)) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action.');
    }
    next();
  };

export const requirePermission =
  (key: PermissionKey): RequestHandler =>
  async (req, _res, next) => {
    await assertPermission(requireAuth(req), key);
    next();
  };
