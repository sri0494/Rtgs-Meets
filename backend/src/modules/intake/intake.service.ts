import { IntakeChannel, IntakeStatus, type Intake } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { prisma } from '../../lib/prisma';
import type { AuthContext } from '../../lib/request';
import { putObject } from '../../lib/storage';
import { writeAudit } from '../audit/audit.service';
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
