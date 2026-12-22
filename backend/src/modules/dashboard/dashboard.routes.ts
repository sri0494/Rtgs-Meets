import { IntakeStatus, MeetingStatus } from '@prisma/client';
import { Router } from 'express';
import { prisma } from '../../lib/prisma';
import { requireAuth } from '../../lib/request';
import { employeeScope, intakeScope, isStaff } from '../../lib/scope';
import { authenticate } from '../../middleware/auth';
import { submissionCode } from '../intake/intake.service';
import { resolvePermissions } from '../permissions/permission.service';

const router = Router();
const IST_MS = 5.5 * 3600_000;
const startOfTodayIst = (): Date => new Date(Math.floor((Date.now() + IST_MS) / 86_400_000) * 86_400_000 - IST_MS);

router.get('/', authenticate, async (req, res) => {
  const actor = requireAuth(req);
  const scope = intakeScope(actor);
  const staff = isStaff(actor);
  const admin = actor.role === 'SUPER_ADMIN' || actor.role === 'ADMIN';
  const approved = { AND: [scope, { status: IntakeStatus.APPROVED }] };
  const todayStart = startOfTodayIst();

  const [byStatus, byDeptRaw, byEmpRaw, attendees, todayCount, recent, upcoming, meetingsByStatus] = await Promise.all([
    prisma.intake.groupBy({ by: ['status'], where: scope, _count: { _all: true } }),
    staff ? prisma.intake.groupBy({ by: ['departmentId'], where: scope, _count: { _all: true }, orderBy: { _count: { departmentId: 'desc' } }, take: 10 }) : [],
    staff ? prisma.intake.groupBy({ by: ['submittedById'], where: scope, _count: { _all: true }, orderBy: { _count: { submittedById: 'desc' } }, take: 10 }) : [],
    prisma.participant.count({ where: { submission: approved } }),
    prisma.intake.count({ where: { AND: [scope, { createdAt: { gte: todayStart } }] } }),
    prisma.intake.findMany({ where: scope, orderBy: { createdAt: 'desc' }, take: 8, select: { id: true, seq: true, status: true, createdAt: true, submittedBy: { select: { name: true } }, meetingRef: { select: { meetingCode: true, title: true } } } }),
    prisma.meeting.findMany({ where: { submissionStatus: MeetingStatus.OPEN, meetingDate: { gte: todayStart } }, orderBy: [{ meetingDate: 'asc' }, { startTime: 'asc' }], take: 8, select: { id: true, meetingCode: true, title: true, meetingDate: true, startTime: true, venue: true } }),
    admin ? prisma.meeting.groupBy({ by: ['submissionStatus'], _count: { _all: true } }) : [],
  ]);
  const [depts, emps] = await Promise.all([
    prisma.department.findMany({ where: { id: { in: byDeptRaw.map((r) => r.departmentId) } }, select: { id: true, name: true } }),
    prisma.employee.findMany({ where: { id: { in: byEmpRaw.map((r) => r.submittedById) } }, select: { id: true, name: true } }),
  ]);
  const count = (...s: IntakeStatus[]): number => byStatus.filter((x) => s.includes(x.status)).reduce((n, x) => n + x._count._all, 0);

  let activeEmployees: number | null = null;
  let authorizedToSubmit: number | null = null;
  if (admin) {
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
      submissions: count('PENDING_VERIFICATION', 'CORRECTION_REQUIRED', 'APPROVED', 'REJECTED'),
      approved: count('APPROVED'), pendingApproval: count('PENDING_VERIFICATION'), correctionRequired: count('CORRECTION_REQUIRED'), rejected: count('REJECTED'),
      drafts: count('DRAFT', 'PROCESSING'), approvedAttendees: attendees, today: todayCount,
      openMeetings: admin ? meetingsByStatus.find((m) => m.submissionStatus === 'OPEN')?._count._all ?? 0 : null, activeEmployees, authorizedToSubmit,
    },
    byStatus: byStatus.map((x) => ({ key: x.status, count: x._count._all })),
    byDepartment: byDeptRaw.map((r) => ({ key: depts.find((x) => x.id === r.departmentId)?.name ?? '—', count: r._count._all })),
    byEmployee: byEmpRaw.map((r) => ({ key: emps.find((x) => x.id === r.submittedById)?.name ?? '—', count: r._count._all })),
    byMeetingStatus: meetingsByStatus.map((m) => ({ key: m.submissionStatus, count: m._count._all })),
    recent: recent.map((r) => ({ id: r.id, code: submissionCode(r.seq), status: r.status, createdAt: r.createdAt, submittedBy: r.submittedBy.name, meeting: r.meetingRef ? `${r.meetingRef.meetingCode} · ${r.meetingRef.title ?? ''}` : null })),
    upcoming,
  });
});

export default router;
