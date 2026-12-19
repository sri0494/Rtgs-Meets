import { IntakeStatus, Prisma, type Intake } from '@prisma/client';
import { AppError } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { prisma } from '../../lib/prisma';
import { getObjectBuffer } from '../../lib/storage';
import { writeAudit } from '../audit/audit.service';
import { detectSimilar } from './duplicate.service';
import { extractInvitation } from './gemini';

const toDate = (iso: string | null): Date | null => (iso ? new Date(`${iso}T00:00:00.000Z`) : null);

async function buildInput(intake: Intake): Promise<Parameters<typeof extractInvitation>[0]> {
  if (intake.fileKey && intake.mimeType) return { file: { data: await getObjectBuffer(intake.fileKey), mime: intake.mimeType } };
  if (intake.rawText) return { text: intake.rawText };
  throw new AppError(422, 'NO_CONTENT', 'The submission has no content to extract.');
}

/**
 * Runs AI extraction for a SUBMITTED intake. The status claim is atomic, so concurrent triggers are harmless.
 * On failure the intake returns to SUBMITTED with extractionError set, and can be retried.
 */
export async function runExtraction(intakeId: string): Promise<void> {
  const claimed = await prisma.intake.updateMany({ where: { id: intakeId, status: IntakeStatus.SUBMITTED }, data: { status: IntakeStatus.PROCESSING, extractionError: null } });
  if (claimed.count !== 1) return;
  const intake = await prisma.intake.findUniqueOrThrow({ where: { id: intakeId } });

  try {
    const r = await extractInvitation(await buildInput(intake));
    const m = r.meeting;
    const data = {
      title: m.title, agenda: m.agenda, meetingDate: toDate(m.meetingDate), startTime: m.startTime, endTime: m.endTime,
      venue: m.venue, location: m.location, organizer: m.organizer, issuingDepartment: m.issuingDepartment,
      issuingOfficer: m.issuingOfficer, referenceNumber: m.referenceNumber, issueDate: toDate(m.issueDate),
      mode: m.mode, vcLink: m.vcLink, language: m.language, originalText: m.originalText,
      confidence: { fields: r.fieldConfidence, uncertain: r.uncertainFields } as Prisma.InputJsonValue,
    };
    await prisma.$transaction(async (tx) => {
      const meeting = await tx.meeting.upsert({ where: { intakeId }, create: { intakeId, ...data }, update: data });
      await tx.participant.deleteMany({ where: { meetingId: meeting.id } });
      if (r.attendees.length) {
        await tx.participant.createMany({
          data: r.attendees.map((a) => ({
            meetingId: meeting.id, serialNo: a.serialNo, name: a.name, designation: a.designation, department: a.department,
            organization: a.organization, mobile: a.mobile, email: a.email, attendanceCategory: a.attendanceCategory, roleInMeeting: a.roleInMeeting,
          })),
        });
      }
      await tx.intake.update({ where: { id: intakeId }, data: { status: IntakeStatus.PENDING_VERIFICATION, extractedAt: new Date() } });
      await tx.verificationHistory.create({
        data: { intakeId, actorName: 'AI', action: 'AI_EXTRACTED', fromStatus: IntakeStatus.PROCESSING, toStatus: IntakeStatus.PENDING_VERIFICATION, changes: { attendees: r.attendees.length } },
      });
      await writeAudit(tx, { actor: null, action: 'AI_EXTRACTION_COMPLETED', entity: 'Intake', entityId: intakeId, changes: { attendees: r.attendees.length } });
    });
    await detectSimilar(intakeId).catch((err) => logger.error({ err, intakeId }, 'similar-meeting detection failed'));
  } catch (err) {
    logger.error({ err, intakeId }, 'AI extraction failed');
    const message = err instanceof AppError ? err.message : 'Automatic extraction failed. You can retry or enter the details manually.';
    await prisma.intake.update({ where: { id: intakeId }, data: { status: IntakeStatus.SUBMITTED, extractionError: message } });
    await writeAudit(prisma, { actor: null, action: 'AI_EXTRACTION_FAILED', entity: 'Intake', entityId: intakeId, changes: { message } });
  }
}

export function scheduleExtraction(intakeId: string): void {
  setImmediate(() => {
    runExtraction(intakeId).catch((err) => logger.error({ err, intakeId }, 'extraction crashed'));
  });
}
