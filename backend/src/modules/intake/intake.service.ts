<<<<<<< HEAD
import { IntakeChannel, IntakeStatus, type Intake } from '@prisma/client';
import { randomUUID } from 'node:crypto';
=======
import { IntakeChannel, IntakeStatus, MeetingStatus, type Intake } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AppError } from '../../lib/errors';
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
import { prisma } from '../../lib/prisma';
import type { AuthContext } from '../../lib/request';
import { putObject } from '../../lib/storage';
import { writeAudit } from '../audit/audit.service';
<<<<<<< HEAD
import { findExactDuplicate } from './duplicate.service';
import { fingerprintText, hashBuffer } from './duplicate.util';
import { scheduleExtraction } from './extraction.service';
import { sanitizeFileName, type FileKind } from './file-validation';

export type IntakeInput =
  | { channel: 'WEB_UPLOAD'; file: { buffer: Buffer; name: string; mime: string; kind: FileKind } }
  | { channel: 'TEXT'; text: string };

export async function createIntake(actor: AuthContext, input: IntakeInput, ip?: string): Promise<Intake> {
  const id = randomUUID();
  let fileKey: string | undefined;
  let fileHash: string | undefined;
  let textFingerprint: string | undefined;

  if (input.channel === 'WEB_UPLOAD') {
    fileHash = hashBuffer(input.file.buffer);
    fileKey = `intakes/${new Date().getUTCFullYear()}/${id}/${sanitizeFileName(input.file.name)}`;
  } else {
    textFingerprint = fingerprintText(input.text);
  }

  const exact = await findExactDuplicate({ fileHash, textFingerprint });
  if (input.channel === 'WEB_UPLOAD' && fileKey) await putObject(fileKey, input.file.buffer, input.file.mime);

  const status = exact ? IntakeStatus.DUPLICATE : IntakeStatus.SUBMITTED;
  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.intake.create({
      data: {
        id,
        submittedById: actor.id,
        departmentId: actor.departmentId,
        channel: input.channel === 'TEXT' ? IntakeChannel.TEXT : IntakeChannel.WEB_UPLOAD,
        status,
        fileKey,
        fileName: input.channel === 'WEB_UPLOAD' ? sanitizeFileName(input.file.name) : undefined,
        mimeType: input.channel === 'WEB_UPLOAD' ? input.file.mime : undefined,
        fileSize: input.channel === 'WEB_UPLOAD' ? input.file.buffer.length : undefined,
        fileHash,
        rawText: input.channel === 'TEXT' ? input.text : undefined,
        textFingerprint,
      },
    });
    await tx.verificationHistory.create({
      data: { intakeId: id, actorId: actor.id, actorName: actor.name, action: 'SUBMITTED', toStatus: status, note: exact ? 'Exact duplicate of an earlier submission' : null },
    });
    if (exact) await tx.duplicateRecord.create({ data: { intakeId: id, matchedIntakeId: exact.intakeId, kind: exact.kind, score: 1 } });
    await writeAudit(tx, { actor, action: 'INVITATION_SUBMITTED', entity: 'Intake', entityId: id, changes: { channel: row.channel, fileName: row.fileName ?? null, duplicate: Boolean(exact) }, ip });
    return row;
  });

  if (!exact) scheduleExtraction(id);
  return created;
}

export const submissionCode = (seq: number): string => `SUB-${String(seq).padStart(5, '0')}`;
export const meetingCode = (seq: number): string => `MTG-${String(seq).padStart(5, '0')}`;
=======
import { fingerprintText, hashBuffer } from './duplicate.util';
import { scheduleExtraction } from './extraction.service';
import { sanitizeFileName, type FileKind } from './file-validation';
import type { ParticipantInput } from './review.service';

export interface PreparedFile { buffer: Buffer; name: string; mime: string; kind: FileKind }
export interface SubmissionInput {
  meetingId: string;
  remarks?: string;
  source: { kind: 'MANUAL'; participants: ParticipantInput[] } | { kind: 'TEXT'; text: string } | { kind: 'FILES'; files: PreparedFile[] };
}

export const submissionCode = (seq: number): string => `SUB-${String(seq).padStart(5, '0')}`;
const label = (s: string): string => s.replace(/_/g, ' ').toLowerCase();

/** Creates a DRAFT list against an OPEN meeting. Files/text are queued for AI extraction; nothing is submitted until the author sends it. */
export async function createSubmission(actor: AuthContext, input: SubmissionInput, ip?: string): Promise<Intake> {
  const meeting = await prisma.meeting.findUnique({ where: { id: input.meetingId }, select: { id: true, submissionStatus: true, allowResubmission: true } });
  if (!meeting) throw new AppError(404, 'NOT_FOUND', 'Meeting not found.');
  if (meeting.submissionStatus !== MeetingStatus.OPEN) throw new AppError(409, 'MEETING_NOT_OPEN', 'Submissions are not open for this meeting.');

  const mine = await prisma.intake.findMany({ where: { meetingId: meeting.id, submittedById: actor.id }, select: { id: true, seq: true, status: true } });
  const active = mine.find((m) => m.status !== IntakeStatus.REJECTED && m.status !== IntakeStatus.DUPLICATE);
  if (active && !meeting.allowResubmission) {
    throw new AppError(409, 'ALREADY_SUBMITTED', `You already have ${submissionCode(active.seq)} (${label(active.status)}) for this meeting. Open it to continue, or ask an administrator to allow resubmission.`, { submissionId: active.id });
  }

  const id = randomUUID();
  const year = new Date().getUTCFullYear();
  const files = input.source.kind === 'FILES' ? input.source.files.map((f) => ({ ...f, id: randomUUID(), hash: hashBuffer(f.buffer), key: `intakes/${year}/${id}/${randomUUID()}-${sanitizeFileName(f.name)}` })) : [];
  let fingerprint: string | undefined;

  if (files.length) {
    if (new Set(files.map((f) => f.hash)).size !== files.length) throw new AppError(409, 'DUPLICATE_FILE', 'The same file was attached twice.');
    const dup = await prisma.submissionFile.findFirst({ where: { fileHash: { in: files.map((f) => f.hash) }, intake: { meetingId: meeting.id, status: { not: IntakeStatus.REJECTED } } }, include: { intake: { select: { seq: true } } } });
    if (dup) throw new AppError(409, 'DUPLICATE_FILE', `"${dup.fileName}" was already submitted for this meeting (${submissionCode(dup.intake.seq)}).`);
  }
  if (input.source.kind === 'TEXT') {
    fingerprint = fingerprintText(input.source.text);
    const dup = await prisma.intake.findFirst({ where: { meetingId: meeting.id, textFingerprint: fingerprint, status: { not: IntakeStatus.REJECTED } }, select: { seq: true } });
    if (dup) throw new AppError(409, 'DUPLICATE_TEXT', `This text was already submitted for this meeting (${submissionCode(dup.seq)}).`);
  }

  for (const f of files) await putObject(f.key, f.buffer, f.mime);

  const channel = input.source.kind === 'MANUAL' ? IntakeChannel.MANUAL : input.source.kind === 'TEXT' ? IntakeChannel.TEXT : IntakeChannel.WEB_UPLOAD;
  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.intake.create({
      data: {
        id, submittedById: actor.id, departmentId: actor.departmentId, meetingId: meeting.id, channel, status: IntakeStatus.DRAFT,
        remarks: input.remarks, submissionNumber: mine.length + 1,
        rawText: input.source.kind === 'TEXT' ? input.source.text : undefined, textFingerprint: fingerprint,
      },
    });
    if (files.length) await tx.submissionFile.createMany({ data: files.map((f) => ({ id: f.id, intakeId: id, fileKey: f.key, fileName: sanitizeFileName(f.name), mimeType: f.mime, fileSize: f.buffer.length, fileHash: f.hash })) });
    if (input.source.kind === 'MANUAL') {
      await tx.participant.createMany({ data: input.source.participants.map((p, i) => ({ ...p, meetingId: meeting.id, submissionId: id, serialNo: p.serialNo ?? i + 1 })) });
    }
    await tx.verificationHistory.create({ data: { intakeId: id, actorId: actor.id, actorName: actor.name, action: 'DRAFT_CREATED', toStatus: IntakeStatus.DRAFT } });
    await writeAudit(tx, { actor, action: 'SUBMISSION_DRAFT_CREATED', entity: 'Intake', entityId: id, changes: { meetingId: meeting.id, channel, files: files.length }, ip });
    return row;
  });

  if (input.source.kind !== 'MANUAL') scheduleExtraction(id);
  return created;
}
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
