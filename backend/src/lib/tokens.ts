import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { env } from '../config/env';

export const randomToken = (): string => randomBytes(32).toString('base64url');
export const sha256 = (v: string): string => createHash('sha256').update(v).digest('hex');

export interface AccessClaims {
  sub: string;
  role: Role;
  tv: number;
}

export function signAccessToken(c: AccessClaims): string {
  return jwt.sign({ role: c.role, tv: c.tv }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    subject: c.sub,
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
  });
}

export function verifyAccessToken(token: string): AccessClaims {
  const p = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
  if (typeof p === 'string' || typeof p.sub !== 'string' || typeof p['tv'] !== 'number' || typeof p['role'] !== 'string') {
    throw new Error('Malformed token');
  }
  return { sub: p.sub, role: p['role'] as Role, tv: p['tv'] as number };
}
