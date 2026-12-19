# RTGS backend (Phases 1-6)

```bash
cp .env.example .env     # DATABASE_URL, DIRECT_URL, JWT_ACCESS_SECRET, SEED_*; S3_* and GEMINI_API_KEY for intake/AI
npm install
npx prisma migrate deploy   # applies the committed migrations
npm run db:seed             # creates the Super Admin (no default password exists)
npm run dev                 # API on :4000 (run `npm run dev` in ../web for the UI on :5173)
npm test
```

## API summary (all under /api, JSON errors `{error:{code,message,details?}}`)
| Area | Endpoints |
|---|---|
| Auth | POST auth/login, refresh, logout, forgot-password, reset-password, change-password; GET auth/me |
| Departments | GET/POST departments, PATCH departments/:id |
| Employees | GET/POST employees; GET/PUT employees/:id; PATCH employees/:id/status; POST employees/:id/reset-password, resend-activation; POST employees/import?mode=preview\|commit&allowPartial; GET employees/import-template, import-errors?batchId |
| Permissions | GET permissions, permissions/templates, permissions/audit; POST permissions/templates, permissions/bulk-assign; GET/PUT employees/:id/permissions |
| Intake | POST intake/text, upload, bulk-upload; GET intake, intake/:id, intake/:id/file; POST intake/:id/extract, approve, reject, request-correction, duplicates/:dupId/resolve; PUT intake/:id/review |
| Registers | GET meetings, meetings/:id, participants, participants/:id |
| Reports | GET reports/meetings.xlsx, participants.xlsx, employees.xlsx, submissions.xlsx, departments.xlsx, periodic.xlsx (`format=csv`, `from`, `to`, `status`, `departmentId`) |
| Other | GET dashboard, audit-logs (Super Admin), health |

Workflow: SUBMITTED -> PROCESSING -> PENDING_VERIFICATION -> APPROVED / REJECTED / CORRECTION_REQUIRED; exact duplicates enter as DUPLICATE.
