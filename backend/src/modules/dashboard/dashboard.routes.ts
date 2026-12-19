import { IntakeStatus } from '@prisma/client';
import { Router } from 'express';
import { prisma } from '../../lib/prisma';
import { requireAuth } from '../../lib/request';
import { employeeScope, intakeScope, isReviewer } from '../../lib/scope';
import { authenticate } from '../../middleware/auth';
import { meetingCode, submissionCode } from '../intake/intake.service';
import { resolvePermissions } from '../permissions/permission.service';

const router = Router();
const IST_MS = 5.5 * 3600_000;
const startOfTodayIst = (): Date => new Date(Math.floor((Date.now() + IST_MS) / 86_400_000) * 86_400_000 - IST_MS);

router.get('/', authenticate, async (req, res) => {
  const actor = requireAuth(req);
  const scope = intakeScope(actor);
  const approved = { AND: [scope, { status: IntakeStatus.APPROVED }] };
  const reviewer = isReviewer(actor);
  const todayStart = startOfTodayIst();
  const yearAgo = new Date(Date.now() - 365 * 86_400_000);

  const [byStatus, byChannel, byDeptRaw, byEmpRaw, attendees, todayCount, recent, upcoming, approvedDates] = await Promise.all([
    prisma.intake.groupBy({ by: ['status'], where: scope, _count: { _all: true } }),
    prisma.intake.groupBy({ by: ['channel'], where: scope, _count: { _all: true } }),
    reviewer ? prisma.intake.groupBy({ by: ['departmentId'], where: scope, _count: { _all: true }, orderBy: { _count: { departmentId: 'desc' } }, take: 10 }) : [],
    reviewer ? prisma.intake.groupBy({ by: ['submittedById'], where: scope, _count: { _all: true }, orderBy: { _count: { submittedById: 'desc' } }, take: 10 }) : [],
    prisma.participant.count({ where: { meeting: { intake: approved } } }),
    prisma.intake.count({ where: { AND: [scope, { createdAt: { gte: todayStart } }] } }),
    prisma.intake.findMany({ where: scope, orderBy: { createdAt: 'desc' }, take: 8, select: { id: true, seq: true, status: true, channel: true, createdAt: true, submittedBy: { select: { name: true } }, meeting: { select: { title: true } } } }),
    prisma.meeting.findMany({ where: { intake: approved, meetingDate: { gte: todayStart } }, orderBy: [{ meetingDate: 'asc' }, { startTime: 'asc' }], take: 8, select: { id: true, seq: true, title: true, meetingDate: true, startTime: true, venue: true } }),
    prisma.meeting.findMany({ where: { intake: approved, meetingDate: { gte: yearAgo } }, select: { meetingDate: true } }),
  ]);

  const [depts, emps] = await Promise.all([
    prisma.department.findMany({ where: { id: { in: byDeptRaw.map((r) => r.departmentId) } }, select: { id: true, name: true } }),
    prisma.employee.findMany({ where: { id: { in: byEmpRaw.map((r) => r.submittedById) } }, select: { id: true, name: true } }),
  ]);

  const monthly = new Map<string, number>();
  for (const m of approvedDates) if (m.meetingDate) monthly.set(m.meetingDate.toISOString().slice(0, 7), (monthly.get(m.meetingDate.toISOString().slice(0, 7)) ?? 0) + 1);

  const count = (s: IntakeStatus): number => byStatus.find((x) => x.status === s)?._count._all ?? 0;
  const total = byStatus.reduce((n, x) => n + x._count._all, 0);

  let activeEmployees: number | null = null;
  let authorizedToSubmit: number | null = null;
  if (reviewer) {
    const list = await prisma.employee.findMany({ where: { AND: [employeeScope(actor), { status: 'ACTIVE', loginEnabled: true }] }, select: { id: true, role: true, departmentId: true } });
    activeEmployees = list.length;
    const [eg, dg] = await Promise.all([
      prisma.employeePermission.findMany({ where: { permission: 'SUBMIT_INVITATIONS', employeeId: { in: list.map((e) => e.id) } } }),
      prisma.departmentPermission.findMany({ where: { permission: 'SUBMIT_INVITATIONS' } }),
    ]);
    authorizedToSubmit = list.filter((e) => resolvePermissions(e.role, eg.filter((g) => g.employeeId === e.id), dg.filter((g) => g.departmentId === e.departmentId)).SUBMIT_INVITATIONS).length;
  }

  res.json({
    totals: {
      received: total, verified: count('APPROVED'), pending: count('PENDING_VERIFICATION') + count('SUBMITTED') + count('PROCESSING'),
      correctionRequired: count('CORRECTION_REQUIRED'), rejected: count('REJECTED'), duplicate: count('DUPLICATE'),
      attendees, today: todayCount, activeEmployees, authorizedToSubmit,
    },
    byStatus: byStatus.map((x) => ({ key: x.status, count: x._count._all })),
    byChannel: byChannel.map((x) => ({ key: x.channel, count: x._count._all })),
    byDepartment: byDeptRaw.map((r) => ({ key: depts.find((d) => d.id === r.departmentId)?.name ?? '—', count: r._count._all })),
    byEmployee: byEmpRaw.map((r) => ({ key: emps.find((e) => e.id === r.submittedById)?.name ?? '—', count: r._count._all })),
    monthly: [...monthly.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([key, c]) => ({ key, count: c })),
    recent: recent.map((r) => ({ id: r.id, code: submissionCode(r.seq), status: r.status, channel: r.channel, createdAt: r.createdAt, submittedBy: r.submittedBy.name, title: r.meeting?.title ?? null })),
    upcoming: upcoming.map((m) => ({ id: m.id, code: meetingCode(m.seq), title: m.title, meetingDate: m.meetingDate, startTime: m.startTime, venue: m.venue })),
  });
});

export default router;
