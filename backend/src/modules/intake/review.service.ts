import { IntakeStatus, MeetingStatus, type Prisma } from '@prisma/client';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import type { AuthContext } from '../../lib/request';
import { writeAudit, type AuditAction } from '../audit/audit.service';

const str = (max: number) => z.string().trim().max(max).nullable().transform((v) => (v === '' ? null : v));
const emailField = str(254).refine((v) => v === null || z.string().email().safeParse(v).success, 'Invalid email address');

export const participantSchema = z.object({
  serialNo: z.number().int().min(0).max(100000).nullish(),
  name: z.string().trim().min(1, 'Name is required').max(300),
  designation: str(300).optional(), department: str(300).optional(), organization: str(300).optional(),
  mobile: str(30).optional(), email: emailField.optional(), attendanceCategory: str(100).optional(), roleInMeeting: str(200).optional(), remarks: str(500).optional(),
});
export type ParticipantInput = z.infer<typeof participantSchema>;

export const reviewSchema = z.object({ participants: z.array(participantSchema).max(500).optional(), remarks: z.string().trim().max(2000).nullable().optional(), note: z.string().trim().max(2000).optional() }).strict();
export type ReviewInput = z.infer<typeof reviewSchema>;

interface IntakeRef { id: string; status: IntakeStatus; submittedById: string; meetingId: string | null }

/** There is no middle approval step: lists are approved automatically and only a Super Admin reviews or corrects them. */
export async function canReview(actor: AuthContext): Promise<boolean> {
  return actor.role === 'SUPER_ADMIN';
}

export type Editor = 'owner' | 'reviewer';
/** Who may edit right now: the author while it is a draft or returned for correction; a reviewer while it awaits approval. */
export function editorFor(actor: AuthContext, i: IntakeRef, reviewer: boolean): Editor | null {
  const owner = i.submittedById === actor.id;
  if (owner && (i.status === IntakeStatus.DRAFT || i.status === IntakeStatus.CORRECTION_REQUIRED)) return 'owner';
  if (reviewer && (!owner || actor.role === 'SUPER_ADMIN') && i.status === IntakeStatus.PENDING_VERIFICATION) return 'reviewer';
  // A Super Admin can correct an automatically approved list.
  if (reviewer && actor.role === 'SUPER_ADMIN' && i.status === IntakeStatus.APPROVED) return 'reviewer';
  return null;
}

const keyOf = (p: { name: string; mobile?: string | null }): string => `${p.name.trim().toLowerCase()}|${(p.mobile ?? '').trim()}`;

export async function applyReview(actor: AuthContext, intake: IntakeRef, editor: Editor, input: ReviewInput, ip?: string): Promise<void> {
  if (!intake.meetingId) throw new AppError(409, 'NO_MEETING', 'This submission is not linked to a meeting.');
  const meetingId = intake.meetingId;

  await prisma.$transaction(async (tx) => {
    const changes: Record<string, unknown> = {};
    if (input.participants) {
      if (intake.status === IntakeStatus.APPROVED && input.participants.length === 0) throw new AppError(422, 'NO_PARTICIPANTS', 'An approved list must keep at least one attendee.');
      const before = await tx.participant.findMany({ where: { submissionId: intake.id }, select: { name: true, mobile: true } });
      await tx.participant.deleteMany({ where: { submissionId: intake.id } });
      if (input.participants.length) {
        await tx.participant.createMany({
          data: input.participants.map((p, i) => ({ ...p, meetingId, submissionId: intake.id, serialNo: p.serialNo ?? i + 1 })),
        });
      }
      const oldKeys = new Set(before.map(keyOf));
      const newKeys = new Set(input.participants.map(keyOf));
      changes.added = input.participants.filter((p) => !oldKeys.has(keyOf(p))).map((p) => p.name);
      changes.removed = before.filter((p) => !newKeys.has(keyOf(p))).map((p) => p.name);
      changes.participantCount = input.participants.length;
    }
    if (input.remarks !== undefined) {
      await tx.intake.update({ where: { id: intake.id }, data: { remarks: input.remarks } });
      changes.remarksChanged = true;
    }
    const json = { ...changes, editedBy: editor } as Prisma.InputJsonObject;
    await tx.verificationHistory.create({ data: { intakeId: intake.id, actorId: actor.id, actorName: actor.name, action: 'EDITED', fromStatus: intake.status, toStatus: intake.status, note: input.note ?? null, changes: json } });
    await writeAudit(tx, { actor, action: 'INVITATION_EDITED', entity: 'Intake', entityId: intake.id, changes: json, ip });
  });
}

/** Author submits the list; it is approved immediately. */
export async function submitSubmission(actor: AuthContext, intake: IntakeRef, ip?: string): Promise<void> {
  if (intake.submittedById !== actor.id) throw new AppError(403, 'FORBIDDEN', 'Only the person who created this list can submit it.');
  if (intake.status !== IntakeStatus.DRAFT && intake.status !== IntakeStatus.CORRECTION_REQUIRED) {
    throw new AppError(409, 'INVALID_TRANSITION', `A submission in status ${intake.status.replace(/_/g, ' ').toLowerCase()} cannot be submitted.`);
  }
  await prisma.$transaction(async (tx) => {
    if ((await tx.participant.count({ where: { submissionId: intake.id } })) === 0) throw new AppError(422, 'NO_PARTICIPANTS', 'Add at least one attendee before submitting.');
    if (intake.status === IntakeStatus.DRAFT) {
      const m = intake.meetingId ? await tx.meeting.findUnique({ where: { id: intake.meetingId }, select: { submissionStatus: true } }) : null;
      if (m?.submissionStatus !== MeetingStatus.OPEN) throw new AppError(409, 'MEETING_NOT_OPEN', 'Submissions are closed for this meeting.');
    }
    const claimed = await tx.intake.updateMany({ where: { id: intake.id, status: intake.status }, data: { status: IntakeStatus.APPROVED, submittedAt: new Date(), reviewedAt: new Date(), reviewedById: null, reviewNote: null } });
    if (claimed.count !== 1) throw new AppError(409, 'CONFLICT', 'This submission was changed. Reload and try again.');
    await tx.verificationHistory.create({ data: { intakeId: intake.id, actorId: actor.id, actorName: actor.name, action: 'SUBMITTED_AUTO_APPROVED', fromStatus: intake.status, toStatus: IntakeStatus.APPROVED } });
    await writeAudit(tx, { actor, action: 'SUBMISSION_SUBMITTED', entity: 'Intake', entityId: intake.id, ip });
  });
}

type Decision = 'APPROVE' | 'REJECT' | 'REQUEST_CORRECTION';
const RULES: Record<Decision, { from: IntakeStatus[]; to: IntakeStatus; audit: AuditAction; noteRequired: boolean }> = {
  APPROVE: { from: [IntakeStatus.PENDING_VERIFICATION], to: IntakeStatus.APPROVED, audit: 'INVITATION_APPROVED', noteRequired: false },
  REJECT: { from: [IntakeStatus.PENDING_VERIFICATION, IntakeStatus.CORRECTION_REQUIRED], to: IntakeStatus.REJECTED, audit: 'INVITATION_REJECTED', noteRequired: true },
  REQUEST_CORRECTION: { from: [IntakeStatus.PENDING_VERIFICATION], to: IntakeStatus.CORRECTION_REQUIRED, audit: 'CORRECTION_REQUESTED', noteRequired: true },
};

export async function decide(actor: AuthContext, intake: IntakeRef, decision: Decision, note: string | undefined, ip?: string): Promise<void> {
  if (!(await canReview(actor))) throw new AppError(403, 'FORBIDDEN', 'You are not authorised to review submissions.');
  // Nobody reviews their own list (only a Super Admin may, for emergencies).
  if (intake.submittedById === actor.id && actor.role !== 'SUPER_ADMIN') throw new AppError(403, 'SELF_APPROVAL', 'You cannot review your own submission.');
  const rule = RULES[decision];
  if (rule.noteRequired && !note?.trim()) throw new AppError(400, 'NOTE_REQUIRED', 'A reason is required.');
  const revoking = decision === 'REJECT' && intake.status === IntakeStatus.APPROVED; // Super Admin only, enforced by canReview
  if (!revoking && !rule.from.includes(intake.status)) throw new AppError(409, 'INVALID_TRANSITION', `This action is not allowed while the submission is ${intake.status.replace(/_/g, ' ').toLowerCase()}.`);

  await prisma.$transaction(async (tx) => {
    if (decision === 'APPROVE' && (await tx.participant.count({ where: { submissionId: intake.id } })) === 0) {
      throw new AppError(422, 'NO_PARTICIPANTS', 'A list without attendees cannot be approved.');
    }
    const claimed = await tx.intake.updateMany({ where: { id: intake.id, status: intake.status }, data: { status: rule.to, reviewedById: actor.id, reviewedAt: new Date(), reviewNote: note ?? null } });
    if (claimed.count !== 1) throw new AppError(409, 'CONFLICT', 'This submission was changed by someone else. Reload and try again.');
    await tx.verificationHistory.create({ data: { intakeId: intake.id, actorId: actor.id, actorName: actor.name, action: decision, fromStatus: intake.status, toStatus: rule.to, note: note ?? null } });
    await writeAudit(tx, { actor, action: rule.audit, entity: 'Intake', entityId: intake.id, changes: { from: intake.status, to: rule.to, note: note ?? null }, ip });
  });
}
