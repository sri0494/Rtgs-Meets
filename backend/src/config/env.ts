import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1),
  DIRECT_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  CORS_ORIGIN: z.string().min(1),
  APP_URL: z.string().url(),
  FRONTEND_URL: z.string().url().optional(),
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),
  /** Google Apps Script web app that sends the emails (scripts/google-mail-relay.gs). */
  MAIL_RELAY_URL: z.string().trim().url().startsWith('https://script.google.com/').optional(),
  MAIL_RELAY_SECRET: z.string().min(32, 'MAIL_RELAY_SECRET must be at least 32 characters').optional(),
  MAIL_FROM_NAME: z.string().default('RTGS Meeting Intelligence'),
  S3_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().default('auto'),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: z.enum(['true', 'false']).default('true'),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  WEB_DIST: z.string().optional(),
  SEED_SUPERADMIN_EMAIL: z.string().email().optional(),
  SEED_SUPERADMIN_NAME: z.string().min(2).optional(),
  SEED_SUPERADMIN_USERNAME: z.string().min(3).optional(),
  SEED_SUPERADMIN_PASSWORD: z.string().optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Fail fast at boot: a misconfigured auth server must never start.
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  corsOrigins: parsed.data.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean),
  isProduction: parsed.data.NODE_ENV === 'production',
  /** Base URL used in emailed links. */
  webUrl: (parsed.data.FRONTEND_URL ?? parsed.data.APP_URL).replace(/\/+$/, ''),
};
