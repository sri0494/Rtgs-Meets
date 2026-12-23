<<<<<<< HEAD
import { IntakeStatus, MeetingMode, Prisma } from '@prisma/client';
=======
import { IntakeStatus, MeetingStatus, type Prisma } from '@prisma/client';
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import type { AuthContext } from '../../lib/request';
<<<<<<< HEAD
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
=======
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
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  });
}

type Decision = 'APPROVE' | 'REJECT' | 'REQUEST_CORRECTION';
const RULES: Record<Decision, { from: IntakeStatus[]; to: IntakeStatus; audit: AuditAction; noteRequired: boolean }> = {
  APPROVE: { from: [IntakeStatus.PENDING_VERIFICATION], to: IntakeStatus.APPROVED, audit: 'INVITATION_APPROVED', noteRequired: false },
<<<<<<< HEAD
  REJECT: { from: [IntakeStatus.SUBMITTED, IntakeStatus.PENDING_VERIFICATION, IntakeStatus.CORRECTION_REQUIRED, IntakeStatus.DUPLICATE], to: IntakeStatus.REJECTED, audit: 'INVITATION_REJECTED', noteRequired: true },
=======
  REJECT: { from: [IntakeStatus.PENDING_VERIFICATION, IntakeStatus.CORRECTION_REQUIRED], to: IntakeStatus.REJECTED, audit: 'INVITATION_REJECTED', noteRequired: true },
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  REQUEST_CORRECTION: { from: [IntakeStatus.PENDING_VERIFICATION], to: IntakeStatus.CORRECTION_REQUIRED, audit: 'CORRECTION_REQUESTED', noteRequired: true },
};

export async function decide(actor: AuthContext, intake: IntakeRef, decision: Decision, note: string | undefined, ip?: string): Promise<void> {
<<<<<<< HEAD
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
=======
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
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
    await tx.verificationHistory.create({ data: { intakeId: intake.id, actorId: actor.id, actorName: actor.name, action: decision, fromStatus: intake.status, toStatus: rule.to, note: note ?? null } });
    await writeAudit(tx, { actor, action: rule.audit, entity: 'Intake', entityId: intake.id, changes: { from: intake.status, to: rule.to, note: note ?? null }, ip });
  });
}
