-- New enum values (not used again inside this migration)
ALTER TYPE "Role" ADD VALUE 'MANAGER';
ALTER TYPE "PermissionKey" ADD VALUE 'UPLOAD_SPREADSHEET';
ALTER TYPE "PermissionKey" ADD VALUE 'APPROVE_SUBMISSIONS';
ALTER TYPE "IntakeStatus" ADD VALUE 'DRAFT';
ALTER TYPE "IntakeChannel" ADD VALUE 'MANUAL';

CREATE TYPE "MeetingStatus" AS ENUM ('DRAFT', 'OPEN', 'CLOSED', 'CANCELLED');

-- meetings become admin-created events; existing rows are preserved and closed to new submissions
ALTER TABLE "meetings"
  ADD COLUMN "meetingCode" TEXT,
  ADD COLUMN "purpose" TEXT,
  ADD COLUMN "instructions" TEXT,
  ADD COLUMN "submissionStatus" "MeetingStatus" NOT NULL DEFAULT 'OPEN',
  ADD COLUMN "allowResubmission" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "createdById" TEXT;
ALTER TABLE "meetings" ALTER COLUMN "intakeId" DROP NOT NULL;

UPDATE "meetings" SET
  "meetingCode" = 'MTG-' || to_char("createdAt", 'YYYY') || '-' || lpad("seq"::text, 4, '0'),
  "submissionStatus" = 'CLOSED',
  "purpose" = "agenda",
  "createdById" = (SELECT i."submittedById" FROM "intakes" i WHERE i."id" = "meetings"."intakeId");

ALTER TABLE "meetings" ALTER COLUMN "meetingCode" SET NOT NULL;
CREATE UNIQUE INDEX "meetings_meetingCode_key" ON "meetings"("meetingCode");
CREATE INDEX "meetings_submissionStatus_idx" ON "meetings"("submissionStatus");
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "meeting_counters" (
  "year" INTEGER NOT NULL,
  "last" INTEGER NOT NULL,
  CONSTRAINT "meeting_counters_pkey" PRIMARY KEY ("year")
);
INSERT INTO "meeting_counters" ("year", "last")
  SELECT EXTRACT(YEAR FROM "createdAt")::int, MAX("seq") FROM "meetings" GROUP BY 1;

-- submissions point at a meeting
ALTER TABLE "intakes"
  ADD COLUMN "meetingId" TEXT,
  ADD COLUMN "remarks" TEXT,
  ADD COLUMN "submissionNumber" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "submittedAt" TIMESTAMP(3);
UPDATE "intakes" SET "submittedAt" = "createdAt" WHERE "status" IN ('PENDING_VERIFICATION', 'CORRECTION_REQUIRED', 'APPROVED', 'REJECTED');
UPDATE "intakes" SET "meetingId" = m."id" FROM "meetings" m WHERE m."intakeId" = "intakes"."id";
CREATE INDEX "intakes_meetingId_submittedById_idx" ON "intakes"("meetingId", "submittedById");
ALTER TABLE "intakes" ADD CONSTRAINT "intakes_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "meetings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- participants belong to a submission
ALTER TABLE "participants" ADD COLUMN "submissionId" TEXT, ADD COLUMN "remarks" TEXT;
UPDATE "participants" SET "submissionId" = m."intakeId" FROM "meetings" m WHERE m."id" = "participants"."meetingId";
CREATE INDEX "participants_submissionId_idx" ON "participants"("submissionId");
ALTER TABLE "participants" ADD CONSTRAINT "participants_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "intakes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- multiple files per submission
CREATE TABLE "submission_files" (
  "id" TEXT NOT NULL,
  "intakeId" TEXT NOT NULL,
  "fileKey" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "fileSize" INTEGER NOT NULL,
  "fileHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "submission_files_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "submission_files_intakeId_idx" ON "submission_files"("intakeId");
CREATE INDEX "submission_files_fileHash_idx" ON "submission_files"("fileHash");
ALTER TABLE "submission_files" ADD CONSTRAINT "submission_files_intakeId_fkey" FOREIGN KEY ("intakeId") REFERENCES "intakes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
INSERT INTO "submission_files" ("id", "intakeId", "fileKey", "fileName", "mimeType", "fileSize", "fileHash", "createdAt")
  SELECT gen_random_uuid()::text, "id", "fileKey", COALESCE("fileName", 'file'), COALESCE("mimeType", 'application/octet-stream'), COALESCE("fileSize", 0), COALESCE("fileHash", ''), "createdAt"
  FROM "intakes" WHERE "fileKey" IS NOT NULL;
