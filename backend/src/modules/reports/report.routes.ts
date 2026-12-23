import { IntakeStatus, type Prisma } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { buildSheet, newWorkbook, sendWorkbook, toIst } from '../../lib/excel';
import { prisma } from '../../lib/prisma';
import { clientCtx, requireAuth, type AuthContext } from '../../lib/request';
import { employeeScope, intakeScope, isReviewer } from '../../lib/scope';
import { authenticate } from '../../middleware/auth';
import { writeAudit } from '../audit/audit.service';
import { meetingCode } from '../intake/intake.service';
import { AppError } from '../../lib/errors';
import { assertPermission } from '../permissions/permission.service';
import { meetingWhere, registerFilters } from '../meetings/meeting.routes';

const router = Router();
router.use(authenticate);

const MAX_ROWS = 50_000;
const query = registerFilters.extend({
  format: z.enum(['xlsx', 'csv']).default('xlsx'),
  status: z.union([z.nativeEnum(IntakeStatus), z.literal('all')]).optional(),
  period: z.enum(['daily', 'monthly']).default('monthly'),
});

/** Reviewers download freely; employees need DOWNLOAD_REPORTS. Non-approved exports are reviewer-only. */
async function authorise(actor: AuthContext, status: IntakeStatus | 'all' | undefined): Promise<void> {
  if (!isReviewer(actor)) await assertPermission(actor, 'DOWNLOAD_REPORTS');
  if (status && status !== IntakeStatus.APPROVED && !isReviewer(actor)) throw new AppError(403, 'FORBIDDEN', 'Only administrators can export unapproved records.');
}

const audited = (name: string, handler: (actor: AuthContext, q: z.infer<typeof query>, res: Parameters<RequestHandler>[1]) => Promise<void>): RequestHandler =>
  async (req, res) => {
    const actor = requireAuth(req);
    const q = query.parse(req.query);
    await authorise(actor, q.status);
    await handler(actor, q, res);
    await writeAudit(prisma, { actor, action: 'REPORT_DOWNLOADED', entity: 'Report', entityId: name, changes: { ...q, from: q.from?.toISOString() ?? null, to: q.to?.toISOString() ?? null }, ip: clientCtx(req).ip });
  };

const d = (v: Date | null) => v ?? null;

/** Status filter for meeting-based reports: default APPROVED, 'all' drops the filter. */
function scopedWhere(actor: AuthContext, q: z.infer<typeof query>): Prisma.MeetingWhereInput {
  const { status, ...rest } = q;
  if (status === 'all') {
    const w = meetingWhere(actor, { ...rest, status: IntakeStatus.APPROVED });
    return { ...w, intake: { AND: [intakeScope(actor), ...(rest.departmentId ? [{ departmentId: rest.departmentId }] : []), ...(rest.submittedById ? [{ submittedById: rest.submittedById }] : [])] } };
  }
  return meetingWhere(actor, { ...rest, status: status === undefined ? undefined : status });
}

// Report 1 and Report 6 (?status=PENDING_VERIFICATION)
router.get('/meetings.xlsx', audited('meetings', async (actor, q, res) => {
  const rows = await prisma.meeting.findMany({
    where: scopedWhere(actor, q), orderBy: [{ meetingDate: 'desc' }, { seq: 'desc' }], take: MAX_ROWS,
    include: { _count: { select: { participants: true } }, intake: { select: { status: true } } },
  });
  const wb = newWorkbook();
  buildSheet(wb, 'Meeting Summary', [
    { header: 'Meeting ID', width: 14, value: (m) => meetingCode(m.seq) },
    { header: 'Meeting Title', width: 44, value: (m) => m.title },
    { header: 'Agenda', width: 50, value: (m) => m.agenda },
    { header: 'Department', width: 30, value: (m) => m.issuingDepartment },
    { header: 'Date', width: 14, kind: 'date', value: (m) => d(m.meetingDate) },
    { header: 'Start Time', width: 12, value: (m) => m.startTime },
    { header: 'End Time', width: 12, value: (m) => m.endTime },
    { header: 'Venue', width: 36, value: (m) => m.venue },
    { header: 'Organizer', width: 30, value: (m) => m.organizer },
    { header: 'Total Attendees', width: 16, value: (m) => m._count.participants },
    { header: 'Verification Status', width: 22, value: (m) => m.intake.status },
  ], rows);
  await sendWorkbook(res, wb, q.status === 'PENDING_VERIFICATION' ? 'rtgs-pending-verification' : 'rtgs-meeting-summary', q.format);
}));

// Report 2
router.get('/participants.xlsx', audited('participants', async (actor, q, res) => {
  const rows = await prisma.participant.findMany({
    where: { meeting: scopedWhere(actor, q) }, orderBy: [{ meeting: { meetingDate: 'desc' } }, { meetingId: 'asc' }, { serialNo: 'asc' }], take: MAX_ROWS,
    include: { meeting: { select: { seq: true, title: true, meetingDate: true } } },
  });
  const wb = newWorkbook();
  buildSheet(wb, 'Attendee Register', [
    { header: 'Meeting ID', width: 14, value: (p) => meetingCode(p.meeting.seq) },
    { header: 'Meeting Title', width: 40, value: (p) => p.meeting.title },
    { header: 'Meeting Date', width: 14, kind: 'date', value: (p) => d(p.meeting.meetingDate) },
    { header: 'Attendee Name', width: 30, value: (p) => p.name },
    { header: 'Designation', width: 28, value: (p) => p.designation },
    { header: 'Department', width: 28, value: (p) => p.department },
    { header: 'Organization', width: 28, value: (p) => p.organization },
    { header: 'Mobile', width: 16, value: (p) => p.mobile },
    { header: 'Email', width: 30, value: (p) => p.email },
  ], rows);
  await sendWorkbook(res, wb, 'rtgs-attendee-register', q.format);
}));

const adminOnly: RequestHandler = (req, _res, next) => {
  if (!isReviewer(requireAuth(req))) throw new AppError(403, 'FORBIDDEN', 'Only administrators can run this report.');
  next();
};

// Report 7
router.get('/employees.xlsx', adminOnly, audited('employees', async (actor, q, res) => {
  const rows = await prisma.employee.findMany({
    where: { AND: [employeeScope(actor), q.departmentId ? { departmentId: q.departmentId } : {}] }, orderBy: { employeeCode: 'asc' }, take: MAX_ROWS,
    select: { employeeCode: true, name: true, designation: true, section: true, email: true, mobile: true, role: true, status: true, loginEnabled: true, lastLoginAt: true, department: { select: { name: true } }, reportsTo: { select: { name: true } } },
  });
  const wb = newWorkbook();
  buildSheet(wb, 'Employee Master', [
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
    { header: 'Reporting Admin', width: 24, value: (e) => e.reportsTo?.name },
    { header: 'Last Login', width: 20, kind: 'datetime', value: (e) => toIst(e.lastLoginAt) },
  ], rows);
  await sendWorkbook(res, wb, 'rtgs-employee-master', q.format);
}));

// Report 3
router.get('/submissions.xlsx', adminOnly, audited('submissions', async (actor, q, res) => {
  const emps = await prisma.employee.findMany({ where: { AND: [employeeScope(actor), q.departmentId ? { departmentId: q.departmentId } : {}, q.submittedById ? { id: q.submittedById } : {}] }, select: { id: true, employeeCode: true, name: true, department: { select: { name: true } } }, orderBy: { employeeCode: 'asc' } });
  const intakes = await prisma.intake.findMany({
    where: { submittedById: { in: emps.map((e) => e.id) }, ...(q.from || q.to ? { createdAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } } : {}) },
    select: { submittedById: true, status: true, createdAt: true },
  });
  const stats = new Map<string, { total: number; approved: number; pending: number; rejected: number; duplicate: number; last: Date | null }>();
  for (const i of intakes) {
    const s = stats.get(i.submittedById) ?? { total: 0, approved: 0, pending: 0, rejected: 0, duplicate: 0, last: null };
    s.total++;
    if (i.status === 'APPROVED') s.approved++;
    else if (i.status === 'REJECTED') s.rejected++;
    else if (i.status === 'DUPLICATE') s.duplicate++;
    else s.pending++;
    if (!s.last || i.createdAt > s.last) s.last = i.createdAt;
    stats.set(i.submittedById, s);
  }
  const rows = emps.map((e) => ({ e, s: stats.get(e.id) ?? { total: 0, approved: 0, pending: 0, rejected: 0, duplicate: 0, last: null } }));
  const wb = newWorkbook();
  buildSheet(wb, 'Employee Submissions', [
    { header: 'Employee ID', width: 16, value: (r) => r.e.employeeCode },
    { header: 'Employee Name', width: 28, value: (r) => r.e.name },
    { header: 'Department', width: 28, value: (r) => r.e.department.name },
    { header: 'Total Submissions', width: 18, value: (r) => r.s.total },
    { header: 'Approved', width: 12, value: (r) => r.s.approved },
    { header: 'Pending', width: 12, value: (r) => r.s.pending },
    { header: 'Rejected', width: 12, value: (r) => r.s.rejected },
    { header: 'Duplicate', width: 12, value: (r) => r.s.duplicate },
    { header: 'Last Submission', width: 20, kind: 'datetime', value: (r) => toIst(r.s.last) },
  ], rows);
  await sendWorkbook(res, wb, 'rtgs-employee-submissions', q.format);
}));

// Report 4
router.get('/departments.xlsx', adminOnly, audited('departments', async (actor, q, res) => {
  const intakes = await prisma.intake.findMany({
    where: { AND: [intakeScope(actor), q.from || q.to ? { createdAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } } : {}] },
    select: { status: true, department: { select: { name: true } }, meeting: { select: { _count: { select: { participants: true } } } } },
  });
  const by = new Map<string, { total: number; approved: number; pending: number; rejected: number; attendees: number }>();
  for (const i of intakes) {
    const s = by.get(i.department.name) ?? { total: 0, approved: 0, pending: 0, rejected: 0, attendees: 0 };
    s.total++;
    if (i.status === 'APPROVED') { s.approved++; s.attendees += i.meeting?._count.participants ?? 0; }
    else if (i.status === 'REJECTED') s.rejected++;
    else if (i.status !== 'DUPLICATE') s.pending++;
    by.set(i.department.name, s);
  }
  const rows = [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([name, s]) => ({ name, ...s }));
  const wb = newWorkbook();
  buildSheet(wb, 'Department-wise', [
    { header: 'Department', width: 34, value: (r) => r.name },
    { header: 'Total Submissions', width: 18, value: (r) => r.total },
    { header: 'Approved Meetings', width: 18, value: (r) => r.approved },
    { header: 'Pending', width: 12, value: (r) => r.pending },
    { header: 'Rejected', width: 12, value: (r) => r.rejected },
    { header: 'Verified Attendees', width: 18, value: (r) => r.attendees },
  ], rows);
  await sendWorkbook(res, wb, 'rtgs-department-wise', q.format);
}));

// Report 5
router.get('/periodic.xlsx', audited('periodic', async (actor, q, res) => {
  const meetings = await prisma.meeting.findMany({
    where: { AND: [scopedWhere(actor, q), { meetingDate: { not: null } }] }, select: { meetingDate: true, _count: { select: { participants: true } } }, take: MAX_ROWS,
  });
  const key = (dt: Date) => (q.period === 'daily' ? dt.toISOString().slice(0, 10) : dt.toISOString().slice(0, 7));
  const by = new Map<string, { meetings: number; attendees: number }>();
  for (const m of meetings) {
    const k = key(m.meetingDate as Date);
    const s = by.get(k) ?? { meetings: 0, attendees: 0 };
    s.meetings++;
    s.attendees += m._count.participants;
    by.set(k, s);
  }
  const rows = [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([period, s]) => ({ period, ...s }));
  const wb = newWorkbook();
  buildSheet(wb, q.period === 'daily' ? 'Daily' : 'Monthly', [
    { header: q.period === 'daily' ? 'Date' : 'Month', width: 16, value: (r) => r.period },
    { header: 'Meetings', width: 12, value: (r) => r.meetings },
    { header: 'Attendees', width: 12, value: (r) => r.attendees },
  ], rows);
  await sendWorkbook(res, wb, `rtgs-${q.period}-meetings`, q.format);
}));

export default router;
