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
<<<<<<< HEAD
| Departments | GET/POST departments, PATCH departments/:id |
| Employees | GET/POST employees; GET/PUT employees/:id; PATCH employees/:id/status; POST employees/:id/reset-password, resend-activation; POST employees/import?mode=preview\|commit&allowPartial; GET employees/import-template, import-errors?batchId |
| Permissions | GET permissions, permissions/templates, permissions/audit; POST permissions/templates, permissions/bulk-assign; GET/PUT employees/:id/permissions |
| Intake | POST intake/text, upload, bulk-upload; GET intake, intake/:id, intake/:id/file; POST intake/:id/extract, approve, reject, request-correction, duplicates/:dupId/resolve; PUT intake/:id/review |
| Registers | GET meetings, meetings/:id, participants, participants/:id |
| Reports | GET reports/meetings.xlsx, participants.xlsx, employees.xlsx, submissions.xlsx, departments.xlsx, periodic.xlsx (`format=csv`, `from`, `to`, `status`, `departmentId`) |
| Other | GET dashboard, audit-logs (Super Admin), health |

Workflow: SUBMITTED -> PROCESSING -> PENDING_VERIFICATION -> APPROVED / REJECTED / CORRECTION_REQUIRED; exact duplicates enter as DUPLICATE.
=======
| Meetings | POST meetings; PUT meetings/:id; PATCH meetings/:id/status; GET meetings, meetings/open, meetings/:id (consolidated view) |
| Submissions | POST intake (manual), intake/text, intake/upload (multipart `files`, `meetingId`); GET intake, intake/:id, intake/:id/files/:fileId; PUT intake/:id/review; POST intake/:id/extract, submit, approve, reject, request-correction |
| Attendees | GET participants, participants/:id (approved only unless `status` given) |
| Employees / departments / permissions | unchanged from the earlier release; roles now include MANAGER; permissions add UPLOAD_SPREADSHEET and APPROVE_SUBMISSIONS |
| Reports | GET reports/meetings.xlsx, participants.xlsx, submissions.xlsx, departments.xlsx, employees.xlsx (`format=csv`, `from`, `to`, `meetingId`, `departmentId`, `status`) |
| Other | GET dashboard, audit-logs (Super Admin), health |

Tests: `npm test` (unit tests for file detection, import validation, duplicate utilities, edit/review rules).
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
