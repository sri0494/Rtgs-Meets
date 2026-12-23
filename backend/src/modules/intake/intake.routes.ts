import { DuplicateResolution, IntakeStatus, type Prisma } from '@prisma/client';
import { Router } from 'express';
import multer from 'multer';
import { pipeline } from 'node:stream/promises';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { pageSchema, skipTake } from '../../lib/pagination';
import { prisma } from '../../lib/prisma';
import { clientCtx, requireAuth, type AuthContext } from '../../lib/request';
import { intakeScope, isReviewer } from '../../lib/scope';
import { getObjectStream } from '../../lib/storage';
import { authenticate, requirePermission, requireRole } from '../../middleware/auth';
import { writeAudit } from '../audit/audit.service';
import { assertPermission } from '../permissions/permission.service';
import { runExtraction, scheduleExtraction } from './extraction.service';
import { detectFile, MAX_BULK_FILES, MAX_FILE_BYTES, REQUIRED_PERMISSION, sanitizeFileName } from './file-validation';
import { createIntake, meetingCode, submissionCode } from './intake.service';
import { applyReview, decide, reviewSchema } from './review.service';

const router = Router();
router.use(authenticate);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_BYTES, files: MAX_BULK_FILES } });
const idParam = z.object({ id: z.string().uuid() });
const noteBody = z.object({ note: z.string().trim().max(2000).optional() }).strict();

/** Employees need VIEW_OWN_SUBMISSIONS to look at their own records; reviewers always can. */
const requireView = async (actor: AuthContext): Promise<void> => {
  if (!isReviewer(actor)) await assertPermission(actor, 'VIEW_OWN_SUBMISSIONS');
};

async function prepareFile(actor: AuthContext, f: Express.Multer.File) {
  const detected = detectFile(f.buffer);
  if (!detected) throw new AppError(415, 'UNSUPPORTED_FILE', 'Unsupported or corrupt file. Upload a PDF, JPG, PNG or DOCX.');
  await assertPermission(actor, REQUIRED_PERMISSION[detected.kind]);
  return { buffer: f.buffer, name: sanitizeFileName(Buffer.from(f.originalname, 'latin1').toString('utf8')), mime: detected.mime, kind: detected.kind };
}

async function loadAccessible(actor: AuthContext, id: string) {
  const intake = await prisma.intake.findFirst({ where: { AND: [{ id }, intakeScope(actor)] } });
  if (!intake) throw new AppError(404, 'NOT_FOUND', 'Submission not found.'); // 404, not 403: do not reveal existence
  return intake;
}

const brief = (i: { id: string; seq: number; status: IntakeStatus; channel: string; createdAt: Date; fileName: string | null; extractionError: string | null; submittedBy: { id: string; name: string; employeeCode: string }; meeting: { seq: number; title: string | null; meetingDate: Date | null } | null }) => ({
  id: i.id,
  code: submissionCode(i.seq),
  status: i.status,
  channel: i.channel,
  createdAt: i.createdAt,
  fileName: i.fileName,
  extractionError: i.extractionError,
  submittedBy: i.submittedBy,
  meeting: i.meeting ? { code: meetingCode(i.meeting.seq), title: i.meeting.title, meetingDate: i.meeting.meetingDate } : null,
});

// ---- submit ----
router.post('/text', requirePermission('SUBMIT_INVITATIONS'), requirePermission('PASTE_TEXT'), async (req, res) => {
  const { text } = z.object({ text: z.string().trim().min(20, 'Paste the full invitation text').max(50_000) }).strict().parse(req.body);
  const row = await createIntake(requireAuth(req), { channel: 'TEXT', text }, clientCtx(req).ip);
  res.status(202).json({ id: row.id, code: submissionCode(row.seq), status: row.status });
});

router.post('/upload', requirePermission('SUBMIT_INVITATIONS'), upload.single('file'), async (req, res) => {
  if (!req.file) throw new AppError(400, 'FILE_REQUIRED', 'Attach a file in the "file" field.');
  const actor = requireAuth(req);
  const row = await createIntake(actor, { channel: 'WEB_UPLOAD', file: await prepareFile(actor, req.file) }, clientCtx(req).ip);
  res.status(202).json({ id: row.id, code: submissionCode(row.seq), status: row.status });
});

router.post('/bulk-upload', requirePermission('SUBMIT_INVITATIONS'), requirePermission('BULK_UPLOAD'), upload.array('files', MAX_BULK_FILES), async (req, res) => {
  const files = (req.files ?? []) as Express.Multer.File[];
  if (files.length === 0) throw new AppError(400, 'FILE_REQUIRED', 'Attach one or more files in the "files" field.');
  const actor = requireAuth(req);
  const results: { fileName: string; ok: boolean; id?: string; code?: string; status?: IntakeStatus; error?: string }[] = [];
  for (const f of files) {
    const fileName = Buffer.from(f.originalname, 'latin1').toString('utf8');
    try {
      const row = await createIntake(actor, { channel: 'WEB_UPLOAD', file: await prepareFile(actor, f) }, clientCtx(req).ip);
      results.push({ fileName, ok: true, id: row.id, code: submissionCode(row.seq), status: row.status });
    } catch (err) {
      results.push({ fileName, ok: false, error: err instanceof AppError ? err.message : 'Upload failed' });
    }
  }
  res.status(207).json({ results });
});

// ---- read ----
router.get('/', async (req, res) => {
  const actor = requireAuth(req);
  await requireView(actor);
  const q = pageSchema.extend({ status: z.nativeEnum(IntakeStatus).optional(), channel: z.enum(['WEB_UPLOAD', 'TEXT', 'WHATSAPP', 'EMAIL']).optional(), submittedById: z.string().uuid().optional() }).parse(req.query);
  const where: Prisma.IntakeWhereInput = { AND: [intakeScope(actor), q.status ? { status: q.status } : {}, q.channel ? { channel: q.channel } : {}, q.submittedById ? { submittedById: q.submittedById } : {}] };
  const [rows, total] = await Promise.all([
    prisma.intake.findMany({ where, orderBy: { createdAt: 'desc' }, ...skipTake(q), include: { submittedBy: { select: { id: true, name: true, employeeCode: true } }, meeting: { select: { seq: true, title: true, meetingDate: true } } } }),
    prisma.intake.count({ where }),
  ]);
  res.json({ items: rows.map(brief), total, page: q.page, pageSize: q.pageSize });
});

router.get('/:id', async (req, res) => {
  const actor = requireAuth(req);
  await requireView(actor);
  const { id } = idParam.parse(req.params);
  await loadAccessible(actor, id);
  const i = await prisma.intake.findUniqueOrThrow({
    where: { id },
    include: {
      submittedBy: { select: { id: true, name: true, employeeCode: true, designation: true } },
      reviewedBy: { select: { id: true, name: true } },
      department: { select: { id: true, name: true } },
      meeting: { include: { participants: { orderBy: [{ serialNo: 'asc' }, { name: 'asc' }] } } },
      history: { orderBy: { createdAt: 'asc' } },
      duplicates: { include: { matchedIntake: { select: { id: true, seq: true, status: true, meeting: { select: { title: true, meetingDate: true, venue: true } } } } } },
    },
  });
  res.json({
    ...brief(i),
    department: i.department,
    mimeType: i.mimeType,
    fileSize: i.fileSize,
    hasFile: Boolean(i.fileKey),
    rawText: i.rawText,
    reviewNote: i.reviewNote,
    reviewedBy: i.reviewedBy,
    reviewedAt: i.reviewedAt,
    meetingDetail: i.meeting,
    history: i.history,
    duplicates: i.duplicates.map((d) => ({ id: d.id, kind: d.kind, score: d.score, resolution: d.resolution, matched: { id: d.matchedIntake.id, code: submissionCode(d.matchedIntake.seq), status: d.matchedIntake.status, meeting: d.matchedIntake.meeting } })),
  });
});

/** Streams the original through the API so storage stays private and every view is audited. */
router.get('/:id/file', async (req, res) => {
  const actor = requireAuth(req);
  await requireView(actor);
  const { id } = idParam.parse(req.params);
  const intake = await loadAccessible(actor, id);
  if (!intake.fileKey || !intake.mimeType) throw new AppError(404, 'NO_FILE', 'This submission has no stored file.');
  const { stream } = await getObjectStream(intake.fileKey);
  await writeAudit(prisma, { actor, action: 'DOCUMENT_VIEWED', entity: 'Intake', entityId: id, ip: clientCtx(req).ip });
  res.setHeader('Content-Type', intake.mimeType);
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(intake.fileName ?? 'invitation')}`);
  res.setHeader('Cache-Control', 'private, no-store');
  await pipeline(stream, res);
});

// ---- processing & workflow ----
router.post('/:id/extract', async (req, res) => {
  const actor = requireAuth(req);
  const { id } = idParam.parse(req.params);
  const intake = await loadAccessible(actor, id);
  if (!isReviewer(actor)) await assertPermission(actor, 'EDIT_SUBMISSIONS');
  if (intake.status !== IntakeStatus.SUBMITTED) throw new AppError(409, 'INVALID_TRANSITION', 'Only submissions awaiting extraction can be processed.');
  await runExtraction(id);
  const after = await prisma.intake.findUniqueOrThrow({ where: { id }, select: { status: true, extractionError: true } });
  res.json(after);
});

router.put('/:id/review', async (req, res) => {
  const actor = requireAuth(req);
  const { id } = idParam.parse(req.params);
  const intake = await loadAccessible(actor, id);
  if (!isReviewer(actor)) await assertPermission(actor, 'EDIT_SUBMISSIONS');
  await applyReview(actor, intake, reviewSchema.parse(req.body), clientCtx(req).ip);
  res.json({ ok: true });
});

const decision = (path: string, d: 'APPROVE' | 'REJECT' | 'REQUEST_CORRECTION') =>
  router.post(path, requireRole('SUPER_ADMIN', 'ADMIN'), async (req, res) => {
    const actor = requireAuth(req);
    const { id } = idParam.parse(req.params);
    const intake = await loadAccessible(actor, id);
    await decide(actor, intake, d, noteBody.parse(req.body ?? {}).note, clientCtx(req).ip);
    res.json({ ok: true });
  });
decision('/:id/approve', 'APPROVE');
decision('/:id/reject', 'REJECT');
decision('/:id/request-correction', 'REQUEST_CORRECTION');

router.post('/:id/duplicates/:dupId/resolve', requireRole('SUPER_ADMIN', 'ADMIN'), async (req, res) => {
  const actor = requireAuth(req);
  const { id, dupId } = z.object({ id: z.string().uuid(), dupId: z.string().uuid() }).parse(req.params);
  const { resolution } = z.object({ resolution: z.enum(['MARKED_DUPLICATE', 'KEPT_SEPARATE']) }).strict().parse(req.body);
  const intake = await loadAccessible(actor, id);
  const dup = await prisma.duplicateRecord.findFirst({ where: { id: dupId, intakeId: id } });
  if (!dup) throw new AppError(404, 'NOT_FOUND', 'Duplicate record not found.');

  await prisma.$transaction(async (tx) => {
    await tx.duplicateRecord.update({ where: { id: dupId }, data: { resolution: DuplicateResolution[resolution], resolvedById: actor.id, resolvedAt: new Date() } });
    let toStatus = intake.status;
    if (resolution === 'MARKED_DUPLICATE' && ([IntakeStatus.PENDING_VERIFICATION, IntakeStatus.CORRECTION_REQUIRED, IntakeStatus.SUBMITTED] as IntakeStatus[]).includes(intake.status)) toStatus = IntakeStatus.DUPLICATE;
    if (resolution === 'KEPT_SEPARATE' && intake.status === IntakeStatus.DUPLICATE) toStatus = IntakeStatus.SUBMITTED; // goes through extraction like a normal submission
    if (toStatus !== intake.status) await tx.intake.update({ where: { id }, data: { status: toStatus } });
    await tx.verificationHistory.create({ data: { intakeId: id, actorId: actor.id, actorName: actor.name, action: `DUPLICATE_${resolution}`, fromStatus: intake.status, toStatus, note: `Matched ${dup.matchedIntakeId}` } });
    await writeAudit(tx, { actor, action: 'DUPLICATE_RESOLVED', entity: 'Intake', entityId: id, changes: { duplicateId: dupId, resolution }, ip: clientCtx(req).ip });
  });

  const after = await prisma.intake.findUniqueOrThrow({ where: { id }, select: { status: true, meeting: { select: { id: true } } } });
  if (after.status === IntakeStatus.SUBMITTED && !after.meeting) scheduleExtraction(id);
  res.json({ ok: true, status: after.status });
});

export default router;
