import { IntakeStatus, MeetingStatus } from '@prisma/client';
import { AppError } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { prisma } from '../../lib/prisma';
import { getObjectBuffer } from '../../lib/storage';
import { writeAudit } from '../audit/audit.service';
import { extractAttendees, type Attendee, type Source } from './gemini';

/**
 * Reads the attendee list from a draft's files or pasted text and stores it as editable participants.
 * The original files are never touched. On any failure the draft is kept with a readable reason so the
 * employee can retry or type the attendees in manually.
 */
export async function runExtraction(intakeId: string): Promise<void> {
  const claimed = await prisma.intake.updateMany({
    where: { id: intakeId, status: { in: [IntakeStatus.DRAFT, IntakeStatus.SUBMITTED] } },
    data: { status: IntakeStatus.PROCESSING, extractionError: null },
  });
  if (claimed.count !== 1) return;

  try {
    const intake = await prisma.intake.findUniqueOrThrow({ where: { id: intakeId }, include: { files: true } });
    if (!intake.meetingId) throw new AppError(422, 'NO_MEETING', 'This submission is not linked to a meeting.');
    const meetingId = intake.meetingId;

    const sources: Source[] = intake.files.length
      ? await Promise.all(intake.files.map(async (f) => ({ kind: 'file' as const, data: await getObjectBuffer(f.fileKey), mime: f.mimeType })))
      : intake.rawText
        ? [{ kind: 'text' as const, text: intake.rawText }]
        : [];
    if (sources.length === 0) throw new AppError(422, 'NO_CONTENT', 'There is no document or text to read.');

    const found: Attendee[] = [];
    for (const s of sources) found.push(...(await extractAttendees(s)));

    await prisma.$transaction(async (tx) => {
      await tx.participant.deleteMany({ where: { submissionId: intakeId } });
      if (found.length) {
        await tx.participant.createMany({
          data: found.map((a, i) => ({ meetingId, submissionId: intakeId, serialNo: a.serialNo ?? i + 1, name: a.name, designation: a.designation, department: a.department, organization: a.organization, mobile: a.mobile, email: a.email, attendanceCategory: a.attendanceCategory, roleInMeeting: a.roleInMeeting })),
        });
      }
      // Auto-approve when names were read and the meeting still accepts submissions; otherwise keep the draft.
      const meeting = await tx.meeting.findUnique({ where: { id: meetingId }, select: { submissionStatus: true } });
      const open = meeting?.submissionStatus === MeetingStatus.OPEN;
      const approve = found.length > 0 && open;
      const status = approve ? IntakeStatus.APPROVED : IntakeStatus.DRAFT;
      const problem = !found.length
        ? 'No attendee names could be read from the document. Check the file, or add the attendees manually.'
        : open ? null : 'Submissions are closed for this meeting, so this list was not approved.';
      await tx.intake.update({
        where: { id: intakeId },
        data: { status, extractedAt: new Date(), extractionError: problem, ...(approve ? { submittedAt: new Date(), reviewedAt: new Date() } : {}) },
      });
      await tx.verificationHistory.create({ data: { intakeId, actorName: 'AI', action: 'AI_EXTRACTED', fromStatus: IntakeStatus.PROCESSING, toStatus: status, changes: { attendees: found.length, autoApproved: approve } } });
      await writeAudit(tx, { actor: null, action: 'AI_EXTRACTION_COMPLETED', entity: 'Intake', entityId: intakeId, changes: { attendees: found.length, autoApproved: approve } });
    });
  } catch (err) {
    logger.error({ err, intakeId }, 'AI extraction failed');
    const message = err instanceof AppError ? err.message : 'Automatic extraction failed. The file is saved; you can retry or add the attendees manually.';
    await prisma.intake.update({ where: { id: intakeId }, data: { status: IntakeStatus.DRAFT, extractionError: message } });
    await writeAudit(prisma, { actor: null, action: 'AI_EXTRACTION_FAILED', entity: 'Intake', entityId: intakeId, changes: { message } });
  }
}

export function scheduleExtraction(intakeId: string): void {
  setImmediate(() => {
    runExtraction(intakeId).catch((err) => logger.error({ err, intakeId }, 'extraction crashed'));
  });
}
