import { DuplicateKind, DuplicateResolution, IntakeStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { writeAudit } from '../audit/audit.service';
import { similarityScore, SIMILARITY_THRESHOLD, type MeetingSig } from './duplicate.util';

const LIVE: IntakeStatus[] = [IntakeStatus.SUBMITTED, IntakeStatus.PROCESSING, IntakeStatus.PENDING_VERIFICATION, IntakeStatus.CORRECTION_REQUIRED, IntakeStatus.APPROVED];

export async function findExactDuplicate(k: { fileHash?: string; textFingerprint?: string }): Promise<{ intakeId: string; kind: DuplicateKind } | null> {
  if (k.fileHash) {
    const hit = await prisma.intake.findFirst({ where: { fileHash: k.fileHash, status: { in: LIVE } }, orderBy: { createdAt: 'asc' }, select: { id: true } });
    if (hit) return { intakeId: hit.id, kind: DuplicateKind.EXACT_FILE };
  }
  if (k.textFingerprint) {
    const hit = await prisma.intake.findFirst({ where: { textFingerprint: k.textFingerprint, status: { in: LIVE } }, orderBy: { createdAt: 'asc' }, select: { id: true } });
    if (hit) return { intakeId: hit.id, kind: DuplicateKind.EXACT_TEXT };
  }
  return null;
}

const isoDate = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null);

/** Flags (never deletes) other meetings that look like the same meeting. Reviewer decides. */
export async function detectSimilar(intakeId: string): Promise<number> {
  const meeting = await prisma.meeting.findUnique({ where: { intakeId }, include: { participants: { select: { name: true } } } });
  if (!meeting) return 0;
  const sig: MeetingSig = {
    title: meeting.title,
    date: isoDate(meeting.meetingDate),
    startTime: meeting.startTime,
    venue: meeting.venue,
    organizer: meeting.organizer,
    attendees: meeting.participants.map((p) => p.name),
  };

  const or = [
    meeting.meetingDate ? { meetingDate: meeting.meetingDate } : null,
    meeting.title ? { title: { equals: meeting.title, mode: 'insensitive' as const } } : null,
  ].filter((x): x is NonNullable<typeof x> => x !== null);
  if (or.length === 0) return 0;

  const candidates = await prisma.meeting.findMany({
    where: { intakeId: { not: intakeId }, intake: { status: { in: LIVE } }, OR: or },
    include: { participants: { select: { name: true } } },
    take: 100,
  });

  let flagged = 0;
  for (const c of candidates) {
    const score = similarityScore(sig, {
      title: c.title,
      date: isoDate(c.meetingDate),
      startTime: c.startTime,
      venue: c.venue,
      organizer: c.organizer,
      attendees: c.participants.map((p) => p.name),
    });
<<<<<<< HEAD
    if (score < SIMILARITY_THRESHOLD) continue;
=======
    // Meetings created directly (not from a submission) have no intakeId to link to.
    if (!c.intakeId || score < SIMILARITY_THRESHOLD) continue;
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
    await prisma.duplicateRecord.upsert({
      where: { intakeId_matchedIntakeId: { intakeId, matchedIntakeId: c.intakeId } },
      create: { intakeId, matchedIntakeId: c.intakeId, kind: DuplicateKind.SIMILAR, score },
      update: { score },
    });
    flagged++;
  }
  if (flagged > 0) await writeAudit(prisma, { actor: null, action: 'DUPLICATE_IDENTIFIED', entity: 'Intake', entityId: intakeId, changes: { similarMeetings: flagged } });
  return flagged;
}

export { DuplicateResolution };
