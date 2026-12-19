import type { Request } from 'express';
import { AppError } from './errors';

export interface AuthContext {
  id: string;
  name: string;
  role: import('@prisma/client').Role;
  departmentId: string;
}

export function requireAuth(req: Request): AuthContext {
  if (!req.auth) throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required.');
  return req.auth;
}

export const clientCtx = (req: Request): { ip?: string; userAgent?: string } => ({
  ip: req.ip,
  userAgent: req.get('user-agent') ?? undefined,
});
