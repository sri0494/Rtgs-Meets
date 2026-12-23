import { z } from 'zod';

<<<<<<< HEAD
const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.string().min(1),
    DIRECT_URL: z.string().min(1),
    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
    CORS_ORIGIN: z.string().min(1),
    APP_URL: z.string().url(),
    TRUST_PROXY: z.coerce.number().int().min(0).default(1),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    SMTP_FROM: z.string().optional(),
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
  })
  .superRefine((v, ctx) => {
    if (v.NODE_ENV === 'production' && (!v.SMTP_HOST || !v.SMTP_FROM)) {
      ctx.addIssue({ code: 'custom', message: 'SMTP_HOST and SMTP_FROM are required in production' });
    }
  });
=======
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
  BREVO_API_KEY: z.string().optional(),
  BREVO_SENDER_EMAIL: z.string().email().optional(),
  BREVO_SENDER_NAME: z.string().default('RTGS Meeting Intelligence'),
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
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237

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
<<<<<<< HEAD
=======
  /** Base URL used in emailed links. */
  webUrl: (parsed.data.FRONTEND_URL ?? parsed.data.APP_URL).replace(/\/+$/, ''),
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
};
