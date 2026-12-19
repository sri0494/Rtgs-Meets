import argon2 from 'argon2';
import { z } from 'zod';

// OWASP-recommended argon2id baseline.
const OPTIONS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (plain: string): Promise<string> => argon2.hash(plain, OPTIONS);

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}

let dummy: Promise<string> | undefined;
/** Hash used to equalise timing when the account does not exist. */
export const dummyHash = (): Promise<string> => (dummy ??= hashPassword('timing-equaliser-not-a-real-password'));

/** Length-first policy (NIST 800-63B), plus letter+digit to block trivial choices. */
export const passwordSchema = z
  .string()
  .min(12, 'Password must be at least 12 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a digit');
