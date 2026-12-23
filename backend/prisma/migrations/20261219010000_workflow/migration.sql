-- CreateEnum
CREATE TYPE "IntakeStatus" AS ENUM ('SUBMITTED', 'PROCESSING', 'PENDING_VERIFICATION', 'CORRECTION_REQUIRED', 'APPROVED', 'REJECTED', 'DUPLICATE');

-- CreateEnum
CREATE TYPE "IntakeChannel" AS ENUM ('WEB_UPLOAD', 'TEXT', 'WHATSAPP', 'EMAIL');

-- CreateEnum
CREATE TYPE "MeetingMode" AS ENUM ('PHYSICAL', 'VIRTUAL', 'HYBRID');

-- CreateEnum
CREATE TYPE "DuplicateKind" AS ENUM ('EXACT_FILE', 'EXACT_TEXT', 'SIMILAR');

-- CreateEnum
CREATE TYPE "DuplicateResolution" AS ENUM ('PENDING', 'MARKED_DUPLICATE', 'KEPT_SEPARATE');

-- CreateTable
CREATE TABLE "intakes" (
    "id" TEXT NOT NULL,
    "seq" SERIAL NOT NULL,
    "submittedById" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "channel" "IntakeChannel" NOT NULL,
    "status" "IntakeStatus" NOT NULL DEFAULT 'SUBMITTED',
    "fileKey" TEXT,
    "fileName" TEXT,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "fileHash" TEXT,
    "rawText" TEXT,
    "textFingerprint" TEXT,
    "extractionError" TEXT,
    "extractedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "intakes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meetings" (
    "id" TEXT NOT NULL,
    "seq" SERIAL NOT NULL,
    "intakeId" TEXT NOT NULL,
    "title" TEXT,
    "agenda" TEXT,
    "meetingDate" DATE,
    "startTime" TEXT,
    "endTime" TEXT,
    "venue" TEXT,
    "location" TEXT,
    "organizer" TEXT,
    "issuingDepartment" TEXT,
    "issuingOfficer" TEXT,
    "referenceNumber" TEXT,
    "issueDate" DATE,
    "mode" "MeetingMode",
    "vcLink" TEXT,
    "language" TEXT,
    "originalText" TEXT,
    "confidence" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "meetings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "participants" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "serialNo" INTEGER,
    "name" TEXT NOT NULL,
    "designation" TEXT,
    "department" TEXT,
    "organization" TEXT,
    "mobile" TEXT,
    "email" TEXT,
    "attendanceCategory" TEXT,
    "roleInMeeting" TEXT,

    CONSTRAINT "participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_history" (
    "id" TEXT NOT NULL,
    "intakeId" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "fromStatus" "IntakeStatus",
    "toStatus" "IntakeStatus" NOT NULL,
    "note" TEXT,
    "changes" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "duplicate_records" (
    "id" TEXT NOT NULL,
    "intakeId" TEXT NOT NULL,
    "matchedIntakeId" TEXT NOT NULL,
    "kind" "DuplicateKind" NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "resolution" "DuplicateResolution" NOT NULL DEFAULT 'PENDING',
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "duplicate_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_batches" (
    "id" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "total" INTEGER NOT NULL,
    "imported" INTEGER NOT NULL,
    "rejected" INTEGER NOT NULL,
    "errors" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "intakes_seq_key" ON "intakes"("seq");
CREATE INDEX "intakes_submittedById_status_idx" ON "intakes"("submittedById", "status");
CREATE INDEX "intakes_status_createdAt_idx" ON "intakes"("status", "createdAt");
CREATE INDEX "intakes_departmentId_idx" ON "intakes"("departmentId");
CREATE INDEX "intakes_fileHash_idx" ON "intakes"("fileHash");
CREATE INDEX "intakes_textFingerprint_idx" ON "intakes"("textFingerprint");

CREATE UNIQUE INDEX "meetings_seq_key" ON "meetings"("seq");
CREATE UNIQUE INDEX "meetings_intakeId_key" ON "meetings"("intakeId");
CREATE INDEX "meetings_meetingDate_idx" ON "meetings"("meetingDate");

CREATE INDEX "participants_meetingId_idx" ON "participants"("meetingId");
CREATE INDEX "participants_name_idx" ON "participants"("name");
CREATE INDEX "participants_mobile_idx" ON "participants"("mobile");

CREATE INDEX "verification_history_intakeId_createdAt_idx" ON "verification_history"("intakeId", "createdAt");

CREATE UNIQUE INDEX "duplicate_records_intakeId_matchedIntakeId_key" ON "duplicate_records"("intakeId", "matchedIntakeId");

CREATE INDEX "import_batches_uploadedById_createdAt_idx" ON "import_batches"("uploadedById", "createdAt");

-- AddForeignKey
ALTER TABLE "intakes" ADD CONSTRAINT "intakes_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "intakes" ADD CONSTRAINT "intakes_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "intakes" ADD CONSTRAINT "intakes_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_intakeId_fkey" FOREIGN KEY ("intakeId") REFERENCES "intakes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "participants" ADD CONSTRAINT "participants_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "meetings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "verification_history" ADD CONSTRAINT "verification_history_intakeId_fkey" FOREIGN KEY ("intakeId") REFERENCES "intakes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "duplicate_records" ADD CONSTRAINT "duplicate_records_intakeId_fkey" FOREIGN KEY ("intakeId") REFERENCES "intakes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "duplicate_records" ADD CONSTRAINT "duplicate_records_matchedIntakeId_fkey" FOREIGN KEY ("matchedIntakeId") REFERENCES "intakes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
