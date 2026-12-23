<<<<<<< HEAD
import { IntakeStatus, type Prisma } from '@prisma/client';
=======
import { IntakeStatus, MeetingMode, MeetingStatus, Prisma } from '@prisma/client';
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { pageSchema, skipTake } from '../../lib/pagination';
import { prisma } from '../../lib/prisma';
<<<<<<< HEAD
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
=======
import { clientCtx, requireAuth, type AuthContext } from '../../lib/request';
import { intakeScope } from '../../lib/scope';
import { authenticate, requireRole } from '../../middleware/auth';
import { writeAudit } from '../audit/audit.service';
import { submissionCode } from '../intake/intake.service';
import { assertPermission } from '../permissions/permission.service';

const router = Router();

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use yyyy-mm-dd').refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date');
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:MM');
const optText = (max: number) => z.string().trim().max(max).transform((v) => (v === '' ? null : v)).nullable().optional();
const toDate = (v: string): Date => new Date(`${v}T00:00:00.000Z`);

const base = z
  .object({
    title: z.string().trim().min(3).max(500),
    purpose: z.string().trim().min(3).max(3000),
    agenda: optText(5000),
    meetingDate: dateStr,
    startTime: hhmm,
    endTime: hhmm.nullable().optional(),
    venue: z.string().trim().min(2).max(500),
    organizer: z.string().trim().min(2).max(300),
    mode: z.nativeEnum(MeetingMode).default('PHYSICAL'),
    vcLink: z.union([z.string().trim().url().max(1000), z.literal('')]).transform((v) => (v === '' ? null : v)).nullable().optional(),
    instructions: optText(3000),
    allowResubmission: z.boolean().default(false),
    submissionStatus: z.enum(['DRAFT', 'OPEN']).default('OPEN'),
  })
  .strict();
const timeOrder = (m: { startTime?: string; endTime?: string | null }): boolean => !m.endTime || !m.startTime || m.endTime > m.startTime;
const createSchema = base.refine(timeOrder, { message: 'End time must be after start time', path: ['endTime'] });
const updateSchema = base.omit({ submissionStatus: true }).partial().refine(timeOrder, { message: 'End time must be after start time', path: ['endTime'] });

async function nextCode(tx: Prisma.TransactionClient): Promise<string> {
  const year = new Date().getFullYear();
  const row = await tx.meetingCounter.upsert({ where: { year }, create: { year, last: 1 }, update: { last: { increment: 1 } } });
  return `MTG-${year}-${String(row.last).padStart(4, '0')}`;
}

const idParam = z.object({ id: z.string().uuid() });
const iso = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null);
const isAdminRole = (a: AuthContext): boolean => a.role === 'SUPER_ADMIN' || a.role === 'ADMIN';

interface Summary { total: number; approved: number; pending: number; correction: number; rejected: number; draft: number; approvedParticipants: number }
const emptySummary = (): Summary => ({ total: 0, approved: 0, pending: 0, correction: 0, rejected: 0, draft: 0, approvedParticipants: 0 });
function addStatus(s: Summary, status: IntakeStatus, n: number): void {
  s.total += n;
  if (status === 'APPROVED') s.approved += n;
  else if (status === 'REJECTED') s.rejected += n;
  else if (status === 'CORRECTION_REQUIRED') s.correction += n;
  else if (status === 'DRAFT' || status === 'PROCESSING') s.draft += n;
  else s.pending += n;
}

// ---- create / edit / status (Admin & Super Admin only) ----
router.post('/meetings', authenticate, requireRole('SUPER_ADMIN', 'ADMIN'), async (req, res) => {
  const b = createSchema.parse(req.body);
  const actor = requireAuth(req);
  const meeting = await prisma.$transaction(async (tx) => {
    const m = await tx.meeting.create({
      data: {
        meetingCode: await nextCode(tx), title: b.title, purpose: b.purpose, agenda: b.agenda ?? null, meetingDate: toDate(b.meetingDate), startTime: b.startTime, endTime: b.endTime ?? null,
        venue: b.venue, organizer: b.organizer, mode: b.mode, vcLink: b.vcLink ?? null, instructions: b.instructions ?? null, allowResubmission: b.allowResubmission, submissionStatus: b.submissionStatus, createdById: actor.id,
      },
    });
    await writeAudit(tx, { actor, action: 'MEETING_CREATED', entity: 'Meeting', entityId: m.id, changes: { meetingCode: m.meetingCode, title: m.title }, ip: clientCtx(req).ip });
    return m;
  });
  res.status(201).json(meeting);
});

router.put('/meetings/:id', authenticate, requireRole('SUPER_ADMIN', 'ADMIN'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const b = updateSchema.parse(req.body);
  const actor = requireAuth(req);
  const m = await prisma.meeting.findUnique({ where: { id } });
  if (!m) throw new AppError(404, 'NOT_FOUND', 'Meeting not found.');
  if (m.submissionStatus === MeetingStatus.CANCELLED) throw new AppError(409, 'MEETING_CANCELLED', 'A cancelled meeting cannot be edited.');
  const data: Prisma.MeetingUncheckedUpdateInput = { ...b, ...(b.meetingDate ? { meetingDate: toDate(b.meetingDate) } : {}) };
  const before: Record<string, unknown> = {};
  for (const k of Object.keys(b)) before[k] = k === 'meetingDate' ? iso(m.meetingDate) : (m as Record<string, unknown>)[k] ?? null;
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.meeting.update({ where: { id }, data });
    await writeAudit(tx, { actor, action: 'MEETING_UPDATED', entity: 'Meeting', entityId: id, changes: { before: before as Prisma.InputJsonObject, after: b as Prisma.InputJsonObject }, ip: clientCtx(req).ip });
    return u;
  });
  res.json(updated);
});

router.patch('/meetings/:id/status', authenticate, requireRole('SUPER_ADMIN', 'ADMIN'), async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { submissionStatus } = z.object({ submissionStatus: z.nativeEnum(MeetingStatus) }).strict().parse(req.body);
  const actor = requireAuth(req);
  const m = await prisma.meeting.findUnique({ where: { id }, select: { submissionStatus: true } });
  if (!m) throw new AppError(404, 'NOT_FOUND', 'Meeting not found.');
  if (m.submissionStatus === MeetingStatus.CANCELLED) throw new AppError(409, 'MEETING_CANCELLED', 'A cancelled meeting cannot be changed.');
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.meeting.update({ where: { id }, data: { submissionStatus } });
    await writeAudit(tx, { actor, action: 'MEETING_STATUS_CHANGED', entity: 'Meeting', entityId: id, changes: { from: m.submissionStatus, to: submissionStatus }, ip: clientCtx(req).ip });
    return u;
  });
  res.json(updated);
});

// ---- lists ----
/** Meetings an employee can submit a list for. */
router.get('/meetings/open', authenticate, async (_req, res) => {
  const items = await prisma.meeting.findMany({
    where: { submissionStatus: MeetingStatus.OPEN },
    orderBy: [{ meetingDate: 'asc' }, { startTime: 'asc' }],
    select: { id: true, meetingCode: true, title: true, purpose: true, agenda: true, meetingDate: true, startTime: true, endTime: true, venue: true, organizer: true, mode: true, vcLink: true, instructions: true, allowResubmission: true },
  });
  res.json({ items });
});

router.get('/meetings', authenticate, async (req, res) => {
  const actor = requireAuth(req);
  const q = pageSchema.extend({ q: z.string().trim().max(200).optional(), status: z.nativeEnum(MeetingStatus).optional(), from: dateStr.optional(), to: dateStr.optional() }).parse(req.query);
  const ci = (v: string) => ({ contains: v, mode: 'insensitive' as const });
  const where: Prisma.MeetingWhereInput = {
    AND: [
      isAdminRole(actor) ? {} : { submissions: { some: intakeScope(actor) } },
      q.status ? { submissionStatus: q.status } : {},
      q.from || q.to ? { meetingDate: { ...(q.from ? { gte: toDate(q.from) } : {}), ...(q.to ? { lte: toDate(q.to) } : {}) } } : {},
      q.q ? { OR: [{ title: ci(q.q) }, { meetingCode: ci(q.q) }, { venue: ci(q.q) }, { organizer: ci(q.q) }] } : {},
    ],
  };
  const [rows, total] = await Promise.all([
    prisma.meeting.findMany({ where, orderBy: [{ meetingDate: 'desc' }, { seq: 'desc' }], ...skipTake(q), select: { id: true, meetingCode: true, title: true, purpose: true, meetingDate: true, startTime: true, endTime: true, venue: true, organizer: true, submissionStatus: true } }),
    prisma.meeting.count({ where }),
  ]);
  const ids = rows.map((m) => m.id);
  const [byStatus, people] = await Promise.all([
    prisma.intake.groupBy({ by: ['meetingId', 'status'], where: { AND: [{ meetingId: { in: ids } }, intakeScope(actor)] }, _count: { _all: true } }),
    prisma.participant.groupBy({ by: ['meetingId'], where: { meetingId: { in: ids }, submission: { AND: [{ status: IntakeStatus.APPROVED }, intakeScope(actor)] } }, _count: { _all: true } }),
  ]);
  const items = rows.map((m) => {
    const s = emptySummary();
    byStatus.filter((x) => x.meetingId === m.id).forEach((x) => addStatus(s, x.status, x._count._all));
    s.approvedParticipants = people.find((p) => p.meetingId === m.id)?._count._all ?? 0;
    return { ...m, summary: s };
  });
  res.json({ items, total, page: q.page, pageSize: q.pageSize });
});

router.get('/meetings/:id', authenticate, async (req, res) => {
  const { id } = idParam.parse(req.params);
  const actor = requireAuth(req);
  const m = await prisma.meeting.findUnique({ where: { id }, include: { creator: { select: { id: true, name: true } } } });
  if (!m) throw new AppError(404, 'NOT_FOUND', 'Meeting not found.');
  const subs = await prisma.intake.findMany({
    where: { AND: [{ meetingId: id }, intakeScope(actor)] },
    orderBy: [{ createdAt: 'asc' }],
    select: { id: true, seq: true, status: true, submissionNumber: true, submittedAt: true, createdAt: true, submittedBy: { select: { id: true, name: true, employeeCode: true } }, department: { select: { name: true } }, _count: { select: { participants: true } } },
  });
  if (!isAdminRole(actor) && m.submissionStatus !== MeetingStatus.OPEN && subs.length === 0) throw new AppError(404, 'NOT_FOUND', 'Meeting not found.');

  const summary = emptySummary();
  const dept = new Map<string, { department: string; submissions: number; approvedParticipants: number }>();
  for (const s of subs) {
    addStatus(summary, s.status, 1);
    if (s.status === IntakeStatus.APPROVED) {
      summary.approvedParticipants += s._count.participants;
      const d = dept.get(s.department.name) ?? { department: s.department.name, submissions: 0, approvedParticipants: 0 };
      d.submissions++;
      d.approvedParticipants += s._count.participants;
      dept.set(s.department.name, d);
    }
  }
  res.json({
    meeting: m,
    summary,
    byDepartment: [...dept.values()].sort((a, b) => a.department.localeCompare(b.department)),
    submissions: subs.map((s) => ({ id: s.id, code: submissionCode(s.seq), status: s.status, submissionNumber: s.submissionNumber, submittedAt: s.submittedAt ?? s.createdAt, employee: s.submittedBy, department: s.department.name, participantCount: s._count.participants })),
  });
});

// ---- attendee register: approved participants only unless a status is requested ----
router.get('/participants', authenticate, async (req, res) => {
  const actor = requireAuth(req);
  if (actor.role === 'EMPLOYEE') await assertPermission(actor, 'VIEW_OWN_SUBMISSIONS');
  const q = pageSchema
    .extend({ meetingId: z.string().uuid().optional(), name: z.string().trim().max(200).optional(), designation: z.string().trim().max(200).optional(), department: z.string().trim().max(200).optional(), mobile: z.string().trim().max(30).optional(), from: dateStr.optional(), to: dateStr.optional(), status: z.nativeEnum(IntakeStatus).optional(), submittedById: z.string().uuid().optional() })
    .parse(req.query);
  const ci = (v: string) => ({ contains: v, mode: 'insensitive' as const });
  const where: Prisma.ParticipantWhereInput = {
    submission: { AND: [intakeScope(actor), { status: q.status ?? IntakeStatus.APPROVED }, q.submittedById ? { submittedById: q.submittedById } : {}] },
    ...(q.meetingId ? { meetingId: q.meetingId } : {}),
    ...(q.from || q.to ? { meeting: { meetingDate: { ...(q.from ? { gte: toDate(q.from) } : {}), ...(q.to ? { lte: toDate(q.to) } : {}) } } } : {}),
    ...(q.name ? { name: ci(q.name) } : {}),
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
    ...(q.designation ? { designation: ci(q.designation) } : {}),
    ...(q.department ? { department: ci(q.department) } : {}),
    ...(q.mobile ? { mobile: { contains: q.mobile.replace(/\s+/g, '') } } : {}),
  };
  const [rows, total] = await Promise.all([
<<<<<<< HEAD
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
=======
    prisma.participant.findMany({
      where, orderBy: [{ meeting: { meetingDate: 'desc' } }, { meetingId: 'asc' }, { serialNo: 'asc' }], ...skipTake(q),
      include: { meeting: { select: { id: true, meetingCode: true, title: true, meetingDate: true } }, submission: { select: { id: true, seq: true, status: true, submittedBy: { select: { name: true } } } } },
    }),
    prisma.participant.count({ where }),
  ]);
  res.json({ total, page: q.page, pageSize: q.pageSize, items: rows.map(({ submission, ...p }) => ({ ...p, submission: submission ? { id: submission.id, code: submissionCode(submission.seq), status: submission.status, submittedBy: submission.submittedBy.name } : null })) });
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
});

export default router;
