# RTGS Backend, Phase 1 (database, auth, RBAC, permissions)

## Setup
```bash
cd backend
cp .env.example .env        # fill DATABASE_URL, DIRECT_URL, JWT_ACCESS_SECRET, SEED_* values
npm install
npx prisma migrate dev --name init   # generates + applies the initial migration (commit prisma/migrations)
npm run db:seed             # creates the Super Admin from SEED_* (no default password exists)
npm run dev
npm test
```
Production: `npm run build && npm run db:deploy && npm start`.

## API (Phase 1)
| Method | Path | Access | Notes |
|---|---|---|---|
| POST | /api/auth/login | public | `{identifier, password}`; header `X-Client-Type: mobile` returns refresh token in body, else httpOnly cookie |
| POST | /api/auth/refresh | cookie / mobile body | rotates refresh token, reuse revokes all sessions |
| POST | /api/auth/logout | cookie / mobile body | revokes session |
| GET | /api/auth/me | authenticated | user + effective permissions |
| POST | /api/auth/forgot-password | public | always 202 |
| POST | /api/auth/reset-password | public | `{token, newPassword}`; also completes account activation |
| GET | /api/permissions | Super Admin, Admin | permission catalogue (EN/TE labels) |
| GET | /api/employees/:id/permissions | self or manager | explicit overrides + effective result |
| PUT | /api/employees/:id/permissions | Super Admin, Admin (own reports) | full replace of overrides; `loginEnabled` revokes sessions instantly |
| GET | /api/permissions/audit | Super Admin, Admin | permission-change history (cursor paginated) |
| GET | /api/health | public | DB ping |

Errors: `{ "error": { "code", "message", "details?" } }`.

## Needs credentials / external setup
NeonDB project (pooled + direct URLs), SMTP account for activation/reset mail. Later phases: Gemini API key, Google Vision, S3 bucket, Meta WhatsApp Business approval, inbound-email provider.
