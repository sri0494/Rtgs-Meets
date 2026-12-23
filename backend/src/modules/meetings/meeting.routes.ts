import { IntakeStatus, type Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { pageSchema, skipTake } from '../../lib/pagination';
import { prisma } from '../../lib/prisma';
import { requireAuth, type AuthContext } from '../../lib/request';
import { intakeScope, isReviewer } from '../../lib/scope';
import { authenticate } from '../../middleware/auth';
import { assertPermission } from '../permissions/permission.service';
import { meetingCode, submissionCode } from '../intake/intake.service';

const router = Router();

const date = z.coerce.date();
export const registerFilters = z.object({
  q: z.string().trim().max(200).optional(),
  from: date.optional(),
  to: date.optional(),
  departmentId: z.string().uuid().optional(),
  submittedById: z.string().uuid().optional(),
  channel: z.enum(['WEB_UPLOAD', 'TEXT', 'WHATSAPP', 'EMAIL']).optional(),
  status: z.nativeEnum(IntakeStatus).optional(),
  employeeName: z.string().trim().max(200).optional(),
  designation: z.string().trim().max(200).optional(),
});
export type RegisterFilters = z.infer<typeof registerFilters>;

/** Official register = APPROVED only, unless a status is asked for explicitly. Always row-scoped. */
export function intakeWhere(actor: AuthContext, f: RegisterFilters): Prisma.IntakeWhereInput {
  return {
    AND: [
      intakeScope(actor),
      { status: f.status ?? IntakeStatus.APPROVED },
      f.departmentId ? { departmentId: f.departmentId } : {},
      f.submittedById ? { submittedById: f.submittedById } : {},
      f.channel ? { channel: f.channel } : {},
    ],
  };
}

export function meetingWhere(actor: AuthContext, f: RegisterFilters): Prisma.MeetingWhereInput {
  const ci = (v: string) => ({ contains: v, mode: 'insensitive' as const });
  return {
    intake: intakeWhere(actor, f),
    ...(f.from || f.to ? { meetingDate: { ...(f.from ? { gte: f.from } : {}), ...(f.to ? { lte: f.to } : {}) } } : {}),
    ...(f.q ? { OR: [{ title: ci(f.q) }, { venue: ci(f.q) }, { organizer: ci(f.q) }, { issuingDepartment: ci(f.q) }, { referenceNumber: ci(f.q) }] } : {}),
    ...(f.employeeName || f.designation
      ? { participants: { some: { ...(f.employeeName ? { name: ci(f.employeeName) } : {}), ...(f.designation ? { designation: ci(f.designation) } : {}) } } }
      : {}),
  };
}

const requireView = async (actor: AuthContext): Promise<void> => {
  if (!isReviewer(actor)) await assertPermission(actor, 'VIEW_OWN_SUBMISSIONS');
};

router.get('/meetings', authenticate, async (req, res) => {
  const actor = requireAuth(req);
  await requireView(actor);
  const q = pageSchema.merge(registerFilters).parse(req.query);
  const where = meetingWhere(actor, q);
  const [rows, total] = await Promise.all([
    prisma.meeting.findMany({
      where,
      orderBy: [{ meetingDate: 'desc' }, { seq: 'desc' }],
      ...skipTake(q),
      include: { _count: { select: { participants: true } }, intake: { select: { id: true, seq: true, status: true, channel: true, createdAt: true, submittedBy: { select: { id: true, name: true, employeeCode: true } } } } },
    }),
    prisma.meeting.count({ where }),
  ]);
  res.json({
    total, page: q.page, pageSize: q.pageSize,
    items: rows.map((m) => ({
      id: m.id, code: meetingCode(m.seq), intakeId: m.intakeId, submissionCode: submissionCode(m.intake.seq), title: m.title,
      issuingDepartment: m.issuingDepartment, meetingDate: m.meetingDate, startTime: m.startTime, endTime: m.endTime, venue: m.venue,
      organizer: m.organizer, attendeeCount: m._count.participants, submittedBy: m.intake.submittedBy, submittedAt: m.intake.createdAt,
      channel: m.intake.channel, status: m.intake.status,
    })),
  });
});

router.get('/meetings/:id', authenticate, async (req, res) => {
  const actor = requireAuth(req);
  await requireView(actor);
  const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
  const m = await prisma.meeting.findFirst({
    where: { id, intake: intakeScope(actor) },
    include: {
      participants: { orderBy: [{ serialNo: 'asc' }, { name: 'asc' }] },
      intake: { select: { id: true, seq: true, status: true, channel: true, createdAt: true, fileName: true, mimeType: true, fileKey: true, submittedBy: { select: { id: true, name: true, employeeCode: true } } } },
    },
  });
  if (!m) throw new AppError(404, 'NOT_FOUND', 'Meeting not found.');
  const { intake, ...meeting } = m;
  res.json({ ...meeting, code: meetingCode(m.seq), intake: { ...intake, fileKey: undefined, hasFile: Boolean(intake.fileKey), code: submissionCode(intake.seq) } });
});

const partFilters = pageSchema.merge(registerFilters).extend({
  name: z.string().trim().max(200).optional(),
  department: z.string().trim().max(200).optional(),
  mobile: z.string().trim().max(30).optional(),
});

router.get('/participants', authenticate, async (req, res) => {
  const actor = requireAuth(req);
  await requireView(actor);
  const q = partFilters.parse(req.query);
  const ci = (v: string) => ({ contains: v, mode: 'insensitive' as const });
  const where: Prisma.ParticipantWhereInput = {
    meeting: meetingWhere(actor, { ...q, employeeName: undefined, designation: undefined }),
    ...(q.name || q.employeeName ? { name: ci((q.name ?? q.employeeName) as string) } : {}),
    ...(q.designation ? { designation: ci(q.designation) } : {}),
    ...(q.department ? { department: ci(q.department) } : {}),
    ...(q.mobile ? { mobile: { contains: q.mobile.replace(/\s+/g, '') } } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.participant.findMany({ where, orderBy: [{ meeting: { meetingDate: 'desc' } }, { serialNo: 'asc' }], ...skipTake(q), include: { meeting: { select: { id: true, seq: true, title: true, meetingDate: true } } } }),
    prisma.participant.count({ where }),
  ]);
  res.json({ total, page: q.page, pageSize: q.pageSize, items: rows.map(({ meeting, ...p }) => ({ ...p, meeting: { id: meeting.id, code: meetingCode(meeting.seq), title: meeting.title, meetingDate: meeting.meetingDate } })) });
});

router.get('/participants/:id', authenticate, async (req, res) => {
  const actor = requireAuth(req);
  await requireView(actor);
  const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
  const p = await prisma.participant.findFirst({ where: { id, meeting: { intake: intakeScope(actor) } }, include: { meeting: { select: { id: true, seq: true, title: true, meetingDate: true, venue: true } } } });
  if (!p) throw new AppError(404, 'NOT_FOUND', 'Attendee not found.');
  res.json({ ...p, meeting: { ...p.meeting, code: meetingCode(p.meeting.seq) } });
});

export default router;
