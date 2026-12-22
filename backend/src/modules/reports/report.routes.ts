import { IntakeStatus, type Prisma } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { buildSheet, newWorkbook, sendWorkbook, toIst } from '../../lib/excel';
import { prisma } from '../../lib/prisma';
import { clientCtx, requireAuth, type AuthContext } from '../../lib/request';
import { employeeScope, intakeScope } from '../../lib/scope';
import { authenticate } from '../../middleware/auth';
import { writeAudit } from '../audit/audit.service';
import { submissionCode } from '../intake/intake.service';
import { assertPermission } from '../permissions/permission.service';

const router = Router();
router.use(authenticate);

const MAX_ROWS = 50_000;
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const query = z.object({
  from: dateStr.optional(), to: dateStr.optional(), meetingId: z.string().uuid().optional(), departmentId: z.string().uuid().optional(), submittedById: z.string().uuid().optional(),
  status: z.union([z.nativeEnum(IntakeStatus), z.literal('all')]).optional(), format: z.enum(['xlsx', 'csv']).default('xlsx'),
});
type Q = z.infer<typeof query>;
const day = (v: string): Date => new Date(`${v}T00:00:00.000Z`);
const d = (v: Date | null | undefined): Date | null => v ?? null;

/** Super Admin / Admin: yes. Manager: only if granted DOWNLOAD_REPORTS. Employee: never. Unapproved exports are Admin-only. */
async function authorise(actor: AuthContext, q: Q): Promise<void> {
  if (actor.role === 'EMPLOYEE') throw new AppError(403, 'FORBIDDEN', 'Reports are available to managers and administrators.');
  if (actor.role === 'MANAGER') await assertPermission(actor, 'DOWNLOAD_REPORTS');
  if (q.status && q.status !== IntakeStatus.APPROVED && actor.role === 'MANAGER') throw new AppError(403, 'FORBIDDEN', 'Only administrators can export unapproved records.');
}
const adminOnly: RequestHandler = (req, _res, next) => {
  const r = requireAuth(req).role;
  if (r !== 'SUPER_ADMIN' && r !== 'ADMIN') throw new AppError(403, 'FORBIDDEN', 'Only administrators can run this report.');
  next();
};

const dateRange = (q: Q): Prisma.MeetingWhereInput => (q.from || q.to ? { meetingDate: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lte: day(q.to) } : {}) } } : {});
/** Official reports default to APPROVED only; status=all or a specific status is for authorised administrators. */
const intakeWhere = (actor: AuthContext, q: Q, withStatus = true): Prisma.IntakeWhereInput => ({
  AND: [
    intakeScope(actor),
    withStatus && q.status !== 'all' ? { status: q.status ?? IntakeStatus.APPROVED } : {},
    q.meetingId ? { meetingId: q.meetingId } : {}, q.departmentId ? { departmentId: q.departmentId } : {}, q.submittedById ? { submittedById: q.submittedById } : {},
    q.from || q.to ? { meetingRef: dateRange(q) } : {},
  ],
});

const audited = (name: string, run: (actor: AuthContext, q: Q, res: Parameters<RequestHandler>[1]) => Promise<void>): RequestHandler =>
  async (req, res) => {
    const actor = requireAuth(req);
    const q = query.parse(req.query);
    await authorise(actor, q);
    await run(actor, q, res);
    await writeAudit(prisma, { actor, action: 'REPORT_DOWNLOADED', entity: 'Report', entityId: name, changes: { ...q }, ip: clientCtx(req).ip });
  };

// Meeting-wise consolidated report
router.get('/meetings.xlsx', audited('meetings', async (actor, q, res) => {
  const meetings = await prisma.meeting.findMany({
    where: { AND: [actor.role === 'MANAGER' ? { submissions: { some: intakeScope(actor) } } : {}, dateRange(q), q.meetingId ? { id: q.meetingId } : {}] },
    orderBy: [{ meetingDate: 'desc' }, { seq: 'desc' }], take: MAX_ROWS,
  });
  const ids = meetings.map((m) => m.id);
  const [byStatus, people] = await Promise.all([
    prisma.intake.groupBy({ by: ['meetingId', 'status'], where: { AND: [{ meetingId: { in: ids } }, intakeScope(actor)] }, _count: { _all: true } }),
    prisma.participant.groupBy({ by: ['meetingId'], where: { meetingId: { in: ids }, submission: { AND: [{ status: IntakeStatus.APPROVED }, intakeScope(actor)] } }, _count: { _all: true } }),
  ]);
  const n = (id: string, f: (s: IntakeStatus) => boolean): number => byStatus.filter((x) => x.meetingId === id && f(x.status)).reduce((a, x) => a + x._count._all, 0);
  const wb = newWorkbook();
  buildSheet(wb, 'Meeting-wise', [
    { header: 'Meeting ID', width: 16, value: (m) => m.meetingCode },
    { header: 'Meeting Title', width: 44, value: (m) => m.title },
    { header: 'Purpose', width: 44, value: (m) => m.purpose },
    { header: 'Agenda', width: 44, value: (m) => m.agenda },
    { header: 'Date', width: 14, kind: 'date', value: (m) => d(m.meetingDate) },
    { header: 'Start Time', width: 11, value: (m) => m.startTime },
    { header: 'End Time', width: 11, value: (m) => m.endTime },
    { header: 'Venue', width: 34, value: (m) => m.venue },
    { header: 'Submission Status', width: 18, value: (m) => m.submissionStatus },
    { header: 'Total Submissions', width: 18, value: (m) => n(m.id, (s) => s !== 'DRAFT' && s !== 'PROCESSING') },
    { header: 'Approved Submissions', width: 20, value: (m) => n(m.id, (s) => s === 'APPROVED') },
    { header: 'Pending Submissions', width: 20, value: (m) => n(m.id, (s) => s === 'PENDING_VERIFICATION' || s === 'CORRECTION_REQUIRED') },
    { header: 'Total Approved Attendees', width: 24, value: (m) => people.find((p) => p.meetingId === m.id)?._count._all ?? 0 },
  ], meetings);
  await sendWorkbook(res, wb, 'rtgs-meeting-consolidated', q.format);
}));

// Employee-wise submission report
router.get('/submissions.xlsx', audited('submissions', async (actor, q, res) => {
  const rows = await prisma.intake.findMany({
    where: intakeWhere(actor, { ...q, status: q.status ?? 'all' }), orderBy: [{ createdAt: 'desc' }], take: MAX_ROWS,
    select: { seq: true, status: true, submittedAt: true, createdAt: true, submittedBy: { select: { employeeCode: true, name: true } }, department: { select: { name: true } }, meetingRef: { select: { meetingCode: true, title: true } }, _count: { select: { participants: true } } },
  });
  const wb = newWorkbook();
  buildSheet(wb, 'Employee submissions', [
    { header: 'Employee ID', width: 16, value: (r) => r.submittedBy.employeeCode },
    { header: 'Employee Name', width: 28, value: (r) => r.submittedBy.name },
    { header: 'Department', width: 28, value: (r) => r.department.name },
    { header: 'Meeting ID', width: 16, value: (r) => r.meetingRef?.meetingCode },
    { header: 'Meeting Title', width: 40, value: (r) => r.meetingRef?.title },
    { header: 'Submission No.', width: 16, value: (r) => submissionCode(r.seq) },
    { header: 'Submission Date', width: 20, kind: 'datetime', value: (r) => toIst(r.submittedAt ?? r.createdAt) },
    { header: 'Participants', width: 13, value: (r) => r._count.participants },
    { header: 'Approval Status', width: 22, value: (r) => r.status },
  ], rows);
  await sendWorkbook(res, wb, 'rtgs-employee-submissions', q.format);
}));

// Detailed attendee report
router.get('/participants.xlsx', audited('participants', async (actor, q, res) => {
  const rows = await prisma.participant.findMany({
    where: { submission: intakeWhere(actor, q) }, orderBy: [{ meeting: { meetingDate: 'desc' } }, { meetingId: 'asc' }, { serialNo: 'asc' }], take: MAX_ROWS,
    include: { meeting: { select: { meetingCode: true, title: true, meetingDate: true } }, submission: { select: { status: true, submittedBy: { select: { name: true } }, department: { select: { name: true } } } } },
  });
  const wb = newWorkbook();
  buildSheet(wb, 'Attendee register', [
    { header: 'Meeting ID', width: 16, value: (p) => p.meeting.meetingCode },
    { header: 'Meeting Title', width: 40, value: (p) => p.meeting.title },
    { header: 'Meeting Date', width: 14, kind: 'date', value: (p) => d(p.meeting.meetingDate) },
    { header: 'S.No', width: 7, value: (p) => p.serialNo },
    { header: 'Attendee Name', width: 30, value: (p) => p.name },
    { header: 'Designation', width: 28, value: (p) => p.designation },
    { header: 'Department', width: 28, value: (p) => p.department },
    { header: 'Organization', width: 28, value: (p) => p.organization },
    { header: 'Mobile', width: 16, value: (p) => p.mobile },
    { header: 'Email', width: 30, value: (p) => p.email },
    { header: 'Category', width: 18, value: (p) => p.attendanceCategory },
    { header: 'Submitted By', width: 26, value: (p) => p.submission?.submittedBy.name },
    { header: 'Submitter Department', width: 26, value: (p) => p.submission?.department.name },
    { header: 'Approval Status', width: 22, value: (p) => p.submission?.status },
  ], rows);
  await sendWorkbook(res, wb, 'rtgs-attendee-register', q.format);
}));

// Department-wise attendee totals
router.get('/departments.xlsx', adminOnly, audited('departments', async (actor, q, res) => {
  const subs = await prisma.intake.findMany({
    where: intakeWhere(actor, { ...q, status: 'all' }), take: MAX_ROWS,
    select: { status: true, department: { select: { name: true } }, _count: { select: { participants: true } } },
  });
  const by = new Map<string, { submissions: number; approved: number; pending: number; rejected: number; attendees: number }>();
  for (const s of subs) {
    if (s.status === 'DRAFT' || s.status === 'PROCESSING') continue;
    const x = by.get(s.department.name) ?? { submissions: 0, approved: 0, pending: 0, rejected: 0, attendees: 0 };
    x.submissions++;
    if (s.status === 'APPROVED') { x.approved++; x.attendees += s._count.participants; }
    else if (s.status === 'REJECTED') x.rejected++;
    else x.pending++;
    by.set(s.department.name, x);
  }
  const rows = [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([name, x]) => ({ name, ...x }));
  const wb = newWorkbook();
  buildSheet(wb, 'Department-wise', [
    { header: 'Department', width: 34, value: (r) => r.name },
    { header: 'Submissions', width: 14, value: (r) => r.submissions },
    { header: 'Approved', width: 12, value: (r) => r.approved },
    { header: 'Pending', width: 12, value: (r) => r.pending },
    { header: 'Rejected', width: 12, value: (r) => r.rejected },
    { header: 'Approved Attendees', width: 20, value: (r) => r.attendees },
  ], rows);
  await sendWorkbook(res, wb, 'rtgs-department-wise', q.format);
}));

// Employee master register
router.get('/employees.xlsx', adminOnly, audited('employees', async (actor, q, res) => {
  const rows = await prisma.employee.findMany({
    where: { AND: [employeeScope(actor), q.departmentId ? { departmentId: q.departmentId } : {}] }, orderBy: { employeeCode: 'asc' }, take: MAX_ROWS,
    select: { employeeCode: true, name: true, designation: true, section: true, email: true, mobile: true, role: true, status: true, loginEnabled: true, lastLoginAt: true, department: { select: { name: true } }, reportsTo: { select: { name: true } } },
  });
  const wb = newWorkbook();
  buildSheet(wb, 'Employee master', [
    { header: 'Employee ID', width: 16, value: (e) => e.employeeCode },
    { header: 'Name', width: 28, value: (e) => e.name },
    { header: 'Designation', width: 26, value: (e) => e.designation },
    { header: 'Department', width: 28, value: (e) => e.department.name },
    { header: 'Section', width: 20, value: (e) => e.section },
    { header: 'Email', width: 32, value: (e) => e.email },
    { header: 'Mobile', width: 16, value: (e) => e.mobile },
    { header: 'Role', width: 14, value: (e) => e.role },
    { header: 'Status', width: 20, value: (e) => e.status },
    { header: 'Login Enabled', width: 14, value: (e) => (e.loginEnabled ? 'Yes' : 'No') },
    { header: 'Reporting Manager', width: 24, value: (e) => e.reportsTo?.name },
    { header: 'Last Login', width: 20, kind: 'datetime', value: (e) => toIst(e.lastLoginAt) },
  ], rows);
  await sendWorkbook(res, wb, 'rtgs-employee-master', q.format);
}));

export default router;
