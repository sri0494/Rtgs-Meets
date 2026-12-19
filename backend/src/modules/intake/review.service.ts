import { IntakeStatus, MeetingMode, Prisma } from '@prisma/client';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import type { AuthContext } from '../../lib/request';
import { isReviewer } from '../../lib/scope';
import { writeAudit, type AuditAction } from '../audit/audit.service';

const str = (max: number) => z.string().trim().max(max).nullable().transform((v) => (v === '' ? null : v));
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date').nullable();
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:MM').nullable();

export const meetingPatchSchema = z
  .object({
    title: str(500), agenda: str(5000), meetingDate: isoDate, startTime: hhmm, endTime: hhmm, venue: str(500), location: str(500),
    organizer: str(300), issuingDepartment: str(300), issuingOfficer: str(300), referenceNumber: str(200), issueDate: isoDate,
    mode: z.nativeEnum(MeetingMode).nullable(), vcLink: str(1000), language: str(50),
  })
  .partial()
  .strict();

export const participantSchema = z.object({
  serialNo: z.number().int().min(0).max(100000).nullish(),
  name: z.string().trim().min(1).max(300),
  designation: str(300).optional(), department: str(300).optional(), organization: str(300).optional(),
  mobile: str(30).optional(), email: str(254).optional(), attendanceCategory: str(100).optional(), roleInMeeting: str(200).optional(),
});

export const reviewSchema = z
  .object({ meeting: meetingPatchSchema.optional(), participants: z.array(participantSchema).max(500).optional(), note: z.string().trim().max(2000).optional() })
  .strict();

export type ReviewInput = z.infer<typeof reviewSchema>;
const dateFields = new Set(['meetingDate', 'issueDate']);
const EDITABLE: IntakeStatus[] = [IntakeStatus.PENDING_VERIFICATION, IntakeStatus.CORRECTION_REQUIRED];

interface IntakeRef { id: string; status: IntakeStatus; submittedById: string }

/** Reviewers edit any non-final record; owners only their own, and only with EDIT_SUBMISSIONS (checked by the route). */
export async function applyReview(actor: AuthContext, intake: IntakeRef, input: ReviewInput, ip?: string): Promise<void> {
  if (!EDITABLE.includes(intake.status)) throw new AppError(409, 'NOT_EDITABLE', `A record in status ${intake.status} cannot be edited.`);
  if (!isReviewer(actor) && intake.submittedById !== actor.id) throw new AppError(403, 'FORBIDDEN', 'You can only edit your own submissions.');

  await prisma.$transaction(async (tx) => {
    const meeting = await tx.meeting.findUnique({ where: { intakeId: intake.id } });
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    const data: Prisma.MeetingUncheckedUpdateInput = {};

    for (const [key, value] of Object.entries(input.meeting ?? {})) {
      const prev = meeting ? (meeting as Record<string, unknown>)[key] : null;
      const prevCmp = prev instanceof Date ? prev.toISOString().slice(0, 10) : prev ?? null;
      if (prevCmp === value) continue;
      before[key] = prevCmp;
      after[key] = value;
      (data as Record<string, unknown>)[key] = dateFields.has(key) && typeof value === 'string' ? new Date(`${value}T00:00:00.000Z`) : value;
    }

    const m = meeting
      ? Object.keys(data).length ? await tx.meeting.update({ where: { id: meeting.id }, data }) : meeting
      : await tx.meeting.create({ data: { ...(data as Prisma.MeetingUncheckedCreateInput), intakeId: intake.id } });

    if (input.participants) {
      await tx.participant.deleteMany({ where: { meetingId: m.id } });
      if (input.participants.length) {
        await tx.participant.createMany({ data: input.participants.map((p) => ({ meetingId: m.id, ...p, serialNo: p.serialNo ?? null })) });
      }
    }

    const reopened = intake.status === IntakeStatus.CORRECTION_REQUIRED && intake.submittedById === actor.id;
    if (reopened) await tx.intake.update({ where: { id: intake.id }, data: { status: IntakeStatus.PENDING_VERIFICATION } });
    const changes = { before, after, participantsReplaced: Boolean(input.participants), participantCount: input.participants?.length ?? null } as Prisma.InputJsonObject;
    await tx.verificationHistory.create({
      data: { intakeId: intake.id, actorId: actor.id, actorName: actor.name, action: 'EDITED', fromStatus: intake.status, toStatus: reopened ? IntakeStatus.PENDING_VERIFICATION : intake.status, note: input.note ?? null, changes },
    });
    await writeAudit(tx, { actor, action: 'INVITATION_EDITED', entity: 'Intake', entityId: intake.id, changes, ip });
  });
}

type Decision = 'APPROVE' | 'REJECT' | 'REQUEST_CORRECTION';
const RULES: Record<Decision, { from: IntakeStatus[]; to: IntakeStatus; audit: AuditAction; noteRequired: boolean }> = {
  APPROVE: { from: [IntakeStatus.PENDING_VERIFICATION], to: IntakeStatus.APPROVED, audit: 'INVITATION_APPROVED', noteRequired: false },
  REJECT: { from: [IntakeStatus.SUBMITTED, IntakeStatus.PENDING_VERIFICATION, IntakeStatus.CORRECTION_REQUIRED, IntakeStatus.DUPLICATE], to: IntakeStatus.REJECTED, audit: 'INVITATION_REJECTED', noteRequired: true },
  REQUEST_CORRECTION: { from: [IntakeStatus.PENDING_VERIFICATION], to: IntakeStatus.CORRECTION_REQUIRED, audit: 'CORRECTION_REQUESTED', noteRequired: true },
};

export async function decide(actor: AuthContext, intake: IntakeRef, decision: Decision, note: string | undefined, ip?: string): Promise<void> {
  const rule = RULES[decision];
  if (rule.noteRequired && !note?.trim()) throw new AppError(400, 'NOTE_REQUIRED', 'A reason is required.');
  if (!rule.from.includes(intake.status)) throw new AppError(409, 'INVALID_TRANSITION', `Cannot ${decision.toLowerCase().replace('_', ' ')} a record in status ${intake.status}.`);
  // Maker-checker: nobody but a Super Admin approves their own submission.
  if (decision === 'APPROVE' && intake.submittedById === actor.id && actor.role !== 'SUPER_ADMIN') {
    throw new AppError(403, 'SELF_APPROVAL', 'You cannot approve your own submission.');
  }

  await prisma.$transaction(async (tx) => {
    if (decision === 'APPROVE') {
      const m = await tx.meeting.findUnique({ where: { intakeId: intake.id }, select: { title: true, meetingDate: true } });
      if (!m?.title || !m.meetingDate) throw new AppError(422, 'INCOMPLETE_RECORD', 'Meeting title and date are required before approval.');
    }
    const claimed = await tx.intake.updateMany({
      where: { id: intake.id, status: intake.status },
      data: { status: rule.to, reviewedById: actor.id, reviewedAt: new Date(), reviewNote: note ?? null },
    });
    if (claimed.count !== 1) throw new AppError(409, 'CONFLICT', 'This record was changed by someone else. Reload and try again.');
    await tx.verificationHistory.create({ data: { intakeId: intake.id, actorId: actor.id, actorName: actor.name, action: decision, fromStatus: intake.status, toStatus: rule.to, note: note ?? null } });
    await writeAudit(tx, { actor, action: rule.audit, entity: 'Intake', entityId: intake.id, changes: { from: intake.status, to: rule.to, note: note ?? null }, ip });
  });
}
