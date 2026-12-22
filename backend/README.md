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
| Meetings | POST meetings; PUT meetings/:id; PATCH meetings/:id/status; GET meetings, meetings/open, meetings/:id (consolidated view) |
| Submissions | POST intake (manual), intake/text, intake/upload (multipart `files`, `meetingId`); GET intake, intake/:id, intake/:id/files/:fileId; PUT intake/:id/review; POST intake/:id/extract, submit, approve, reject, request-correction |
| Attendees | GET participants, participants/:id (approved only unless `status` given) |
| Employees / departments / permissions | unchanged from the earlier release; roles now include MANAGER; permissions add UPLOAD_SPREADSHEET and APPROVE_SUBMISSIONS |
| Reports | GET reports/meetings.xlsx, participants.xlsx, submissions.xlsx, departments.xlsx, employees.xlsx (`format=csv`, `from`, `to`, `meetingId`, `departmentId`, `status`) |
| Other | GET dashboard, audit-logs (Super Admin), health |

Tests: `npm test` (unit tests for file detection, import validation, duplicate utilities, edit/review rules).
