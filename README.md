# RTGS Meeting Intelligence & Invitation Management System

```
Dockerfile, render.yaml   one image = API + built web app (same origin, so the refresh cookie just works)
backend/                  Node 22, Express 5, Prisma, PostgreSQL (Neon)
web/                      React 18, Vite, TypeScript, Tailwind, English/Telugu
```

## Status
| Phase | Scope | State |
|---|---|---|
| 1 | Database, auth, RBAC, permissions | done |
| 2 | Employees, bulk Excel/CSV import | done |
| 3 | Intake (file/text), private S3 storage | done |
| 4 | AI extraction (Gemini, Telugu + English) | done, needs GEMINI_API_KEY |
| 5 | Duplicate detection, verification, approval | done |
| 6 | Registers, dashboard, Excel/CSV reports, audit log UI, web app | done |
| 7 | WhatsApp Cloud API + inbound email | NOT built (needs Meta approval and an email provider) |
| 8 | Android/iOS app (Expo) | NOT built |
| 9 | Malware scanning, backups, pen-testing | NOT built (infrastructure work) |

## Deploy on Render
1. Push everything to the repo root and let Render build the `Dockerfile` (Docker runtime, empty Root Directory).
2. Environment variables: see `backend/.env.example`. Required to boot: `DATABASE_URL`, `DIRECT_URL`, `JWT_ACCESS_SECRET`, `CORS_ORIGIN` (= your Render URL), `APP_URL` (= your Render URL), `SMTP_HOST`, `SMTP_FROM`. Required for submissions: `S3_*`. Required for AI: `GEMINI_API_KEY`.
3. The container runs `prisma migrate deploy` on every start.
4. Create the Super Admin once: `cd backend && npm install && npm run db:seed` with `.env` pointing at Neon.
5. Open the Render URL and sign in.

## Third-party items that need your credentials or approval
Neon database, SMTP provider, S3-compatible bucket (private), Google Gemini API key, Meta WhatsApp Business (Phase 7), inbound-email provider (Phase 7).
