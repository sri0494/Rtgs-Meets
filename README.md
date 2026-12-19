# RTGS Meeting Intelligence & Invitation Management System

```
Dockerfile, render.yaml     deploy (Render, Docker runtime, repo-root build context)
backend/                    Node + Express + Prisma API (Phase 1)
assets/branding/            RTGS logo, AP emblem
```

## Deploy on Render
1. Push this folder's contents to the repo root (so `Dockerfile` sits next to `backend/`).
2. Render: New > Blueprint (uses `render.yaml`), or a Web Service with Runtime = Docker, Root Directory empty, Dockerfile Path `./Dockerfile`.
3. Set the env vars marked `sync: false` (see `backend/.env.example`). `SMTP_HOST` and `SMTP_FROM` are mandatory in production.
4. The container runs `prisma migrate deploy` on start, so tables are created automatically on first boot.
5. Create the Super Admin once (from your machine, with `backend/.env` pointing at Neon): `cd backend && npm install && npm run db:seed`.
6. Verify: `GET https://<service>.onrender.com/api/health` returns `{"status":"ok"}`.

Optional: run `npm install` in `backend/` and commit the generated `package-lock.json` for reproducible builds.

## Local
See `backend/README.md`.
