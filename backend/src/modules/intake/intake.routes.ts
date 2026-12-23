<<<<<<< HEAD
import { DuplicateResolution, IntakeStatus, type Prisma } from '@prisma/client';
=======
import { IntakeStatus, type Prisma } from '@prisma/client';
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
import { Router } from 'express';
import multer from 'multer';
import { pipeline } from 'node:stream/promises';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { pageSchema, skipTake } from '../../lib/pagination';
import { prisma } from '../../lib/prisma';
import { clientCtx, requireAuth, type AuthContext } from '../../lib/request';
<<<<<<< HEAD
import { intakeScope, isReviewer } from '../../lib/scope';
import { getObjectStream } from '../../lib/storage';
import { authenticate, requirePermission, requireRole } from '../../middleware/auth';
import { writeAudit } from '../audit/audit.service';
import { assertPermission } from '../permissions/permission.service';
import { runExtraction, scheduleExtraction } from './extraction.service';
import { detectFile, MAX_BULK_FILES, MAX_FILE_BYTES, REQUIRED_PERMISSION, sanitizeFileName } from './file-validation';
import { createIntake, meetingCode, submissionCode } from './intake.service';
import { applyReview, decide, reviewSchema } from './review.service';
=======
import { intakeScope, isStaff } from '../../lib/scope';
import { getObjectStream } from '../../lib/storage';
import { authenticate, requirePermission } from '../../middleware/auth';
import { writeAudit } from '../audit/audit.service';
import { assertPermission } from '../permissions/permission.service';
import { scheduleExtraction } from './extraction.service';
import { ALLOWED_DESCRIPTION, detectFile, MAX_FILES, MAX_FILE_BYTES, REQUIRED_PERMISSION, sanitizeFileName } from './file-validation';
import { createSubmission, submissionCode, type PreparedFile } from './intake.service';
import { applyReview, canReview, decide, editorFor, participantSchema, reviewSchema, submitSubmission } from './review.service';
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237

const router = Router();
router.use(authenticate);

<<<<<<< HEAD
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
=======
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_BYTES, files: MAX_FILES } });
const idParam = z.object({ id: z.string().uuid() });
const noteBody = z.object({ note: z.string().trim().max(2000).optional() }).strict();
const meetingId = z.string().uuid('Select a meeting');
const remarks = z.string().trim().max(2000).optional();

const requireView = async (actor: AuthContext): Promise<void> => {
  if (!isStaff(actor)) await assertPermission(actor, 'VIEW_OWN_SUBMISSIONS');
};

async function prepareFile(actor: AuthContext, f: Express.Multer.File): Promise<PreparedFile> {
  const name = sanitizeFileName(Buffer.from(f.originalname, 'latin1').toString('utf8'));
  const d = detectFile(f.buffer, name);
  if (!d.ok) throw new AppError(415, 'UNSUPPORTED_FILE', `${name}: ${d.reason}`);
  await assertPermission(actor, REQUIRED_PERMISSION[d.kind]);
  return { buffer: f.buffer, name, mime: d.mime, kind: d.kind };
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
}

async function loadAccessible(actor: AuthContext, id: string) {
  const intake = await prisma.intake.findFirst({ where: { AND: [{ id }, intakeScope(actor)] } });
<<<<<<< HEAD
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
=======
  if (!intake) throw new AppError(404, 'NOT_FOUND', 'Submission not found.'); // 404, not 403: never reveal existence
  return intake;
}

const created = (row: { id: string; seq: number; status: string }) => ({ id: row.id, code: submissionCode(row.seq), status: row.status });

// ---- create a draft (three sources) ----
router.post('/', requirePermission('SUBMIT_INVITATIONS'), async (req, res) => {
  const b = z.object({ meetingId, remarks, participants: z.array(participantSchema).min(1, 'Add at least one attendee').max(500) }).strict().parse(req.body);
  const row = await createSubmission(requireAuth(req), { meetingId: b.meetingId, remarks: b.remarks, source: { kind: 'MANUAL', participants: b.participants } }, clientCtx(req).ip);
  res.status(201).json(created(row));
});

router.post('/text', requirePermission('SUBMIT_INVITATIONS'), requirePermission('PASTE_TEXT'), async (req, res) => {
  const b = z.object({ meetingId, remarks, text: z.string().trim().min(20, 'Paste the full invitation text').max(50_000) }).strict().parse(req.body);
  const row = await createSubmission(requireAuth(req), { meetingId: b.meetingId, remarks: b.remarks, source: { kind: 'TEXT', text: b.text } }, clientCtx(req).ip);
  res.status(202).json(created(row));
});

router.post('/upload', requirePermission('SUBMIT_INVITATIONS'), upload.array('files', MAX_FILES), async (req, res) => {
  const files = (req.files ?? []) as Express.Multer.File[];
  if (files.length === 0) throw new AppError(400, 'FILE_REQUIRED', `Attach at least one file (${ALLOWED_DESCRIPTION}).`);
  const b = z.object({ meetingId, remarks }).parse(req.body);
  const actor = requireAuth(req);
  const prepared: PreparedFile[] = [];
  for (const f of files) prepared.push(await prepareFile(actor, f));
  const row = await createSubmission(actor, { meetingId: b.meetingId, remarks: b.remarks, source: { kind: 'FILES', files: prepared } }, clientCtx(req).ip);
  res.status(202).json(created(row));
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
});

// ---- read ----
router.get('/', async (req, res) => {
  const actor = requireAuth(req);
  await requireView(actor);
<<<<<<< HEAD
  const q = pageSchema.extend({ status: z.nativeEnum(IntakeStatus).optional(), channel: z.enum(['WEB_UPLOAD', 'TEXT', 'WHATSAPP', 'EMAIL']).optional(), submittedById: z.string().uuid().optional() }).parse(req.query);
  const where: Prisma.IntakeWhereInput = { AND: [intakeScope(actor), q.status ? { status: q.status } : {}, q.channel ? { channel: q.channel } : {}, q.submittedById ? { submittedById: q.submittedById } : {}] };
  const [rows, total] = await Promise.all([
    prisma.intake.findMany({ where, orderBy: { createdAt: 'desc' }, ...skipTake(q), include: { submittedBy: { select: { id: true, name: true, employeeCode: true } }, meeting: { select: { seq: true, title: true, meetingDate: true } } } }),
    prisma.intake.count({ where }),
  ]);
  res.json({ items: rows.map(brief), total, page: q.page, pageSize: q.pageSize });
=======
  const q = pageSchema.extend({ status: z.nativeEnum(IntakeStatus).optional(), meetingId: z.string().uuid().optional(), submittedById: z.string().uuid().optional() }).parse(req.query);
  const where: Prisma.IntakeWhereInput = { AND: [intakeScope(actor), q.status ? { status: q.status } : {}, q.meetingId ? { meetingId: q.meetingId } : {}, q.submittedById ? { submittedById: q.submittedById } : {}] };
  const [rows, total] = await Promise.all([
    prisma.intake.findMany({
      where, orderBy: { createdAt: 'desc' }, ...skipTake(q),
      select: { id: true, seq: true, status: true, channel: true, createdAt: true, submittedAt: true, extractionError: true, submittedBy: { select: { id: true, name: true, employeeCode: true } }, department: { select: { name: true } }, meetingRef: { select: { id: true, meetingCode: true, title: true, meetingDate: true } }, _count: { select: { participants: true } } },
    }),
    prisma.intake.count({ where }),
  ]);
  res.json({ total, page: q.page, pageSize: q.pageSize, items: rows.map(({ seq, meetingRef, _count, department, ...r }) => ({ ...r, code: submissionCode(seq), department: department.name, meeting: meetingRef, participantCount: _count.participants })) });
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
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
<<<<<<< HEAD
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
=======
      meetingRef: true,
      files: { select: { id: true, fileName: true, mimeType: true, fileSize: true }, orderBy: { createdAt: 'asc' } },
      participants: { orderBy: [{ serialNo: 'asc' }, { name: 'asc' }] },
      history: { orderBy: { createdAt: 'asc' } },
    },
  });
  const reviewer = await canReview(actor);
  const owner = i.submittedById === actor.id;
  const editor = editorFor(actor, i, reviewer);
  const reviewable = reviewer && (!owner || actor.role === 'SUPER_ADMIN');
  const { seq, meetingRef, fileKey: _fileKey, fileHash: _fileHash, textFingerprint: _fp, ...rest } = i; // never expose storage keys or hashes
  res.json({
    ...rest,
    code: submissionCode(seq),
    meeting: meetingRef,
    capabilities: {
      canEdit: editor !== null,
      editor,
      canSubmit: owner && (i.status === 'CORRECTION_REQUIRED' || (i.status === 'DRAFT' && meetingRef?.submissionStatus === 'OPEN')),
      canExtract: owner && i.status === 'DRAFT' && (i.files.length > 0 || Boolean(i.rawText)),
      canApprove: reviewable && i.status === 'PENDING_VERIFICATION',
      canRequestCorrection: reviewable && i.status === 'PENDING_VERIFICATION',
      canReject: reviewable && (i.status === 'PENDING_VERIFICATION' || i.status === 'CORRECTION_REQUIRED' || i.status === 'APPROVED'),
    },
  });
});

/** Streams an original through the API so storage stays private and every view is audited. */
router.get('/:id/files/:fileId', async (req, res) => {
  const actor = requireAuth(req);
  await requireView(actor);
  const { id, fileId } = z.object({ id: z.string().uuid(), fileId: z.string().uuid() }).parse(req.params);
  await loadAccessible(actor, id);
  const file = await prisma.submissionFile.findFirst({ where: { id: fileId, intakeId: id } });
  if (!file) throw new AppError(404, 'NO_FILE', 'File not found.');
  const { stream } = await getObjectStream(file.fileKey);
  await writeAudit(prisma, { actor, action: 'DOCUMENT_VIEWED', entity: 'Intake', entityId: id, changes: { fileId }, ip: clientCtx(req).ip });
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(file.fileName)}`);
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  res.setHeader('Cache-Control', 'private, no-store');
  await pipeline(stream, res);
});

<<<<<<< HEAD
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
=======
// ---- author actions ----
router.post('/:id/extract', async (req, res) => {
  const actor = requireAuth(req);
  const { id } = idParam.parse(req.params);
  const i = await loadAccessible(actor, id);
  if (i.submittedById !== actor.id) throw new AppError(403, 'FORBIDDEN', 'Only the author can re-run extraction.');
  if (i.status === IntakeStatus.PROCESSING) throw new AppError(409, 'BUSY', 'Extraction is already running.');
  if (i.status !== IntakeStatus.DRAFT) throw new AppError(409, 'INVALID_TRANSITION', 'Extraction can only be run on a draft.');
  scheduleExtraction(id);
  res.status(202).json({ ok: true });
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
});

router.put('/:id/review', async (req, res) => {
  const actor = requireAuth(req);
  const { id } = idParam.parse(req.params);
<<<<<<< HEAD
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
=======
  const i = await loadAccessible(actor, id);
  const editor = editorFor(actor, i, await canReview(actor));
  if (!editor) throw new AppError(409, 'NOT_EDITABLE', 'This submission cannot be edited right now.');
  await applyReview(actor, i, editor, reviewSchema.parse(req.body), clientCtx(req).ip);
  res.json({ ok: true });
});

router.post('/:id/submit', async (req, res) => {
  const actor = requireAuth(req);
  const { id } = idParam.parse(req.params);
  await submitSubmission(actor, await loadAccessible(actor, id), clientCtx(req).ip);
  res.json({ ok: true });
});

// ---- Super Admin actions (role, scope and self-review rules are enforced in decide()) ----
const decision = (path: string, d: 'APPROVE' | 'REJECT' | 'REQUEST_CORRECTION') =>
  router.post(path, async (req, res) => {
    const actor = requireAuth(req);
    const { id } = idParam.parse(req.params);
    await decide(actor, await loadAccessible(actor, id), d, noteBody.parse(req.body ?? {}).note, clientCtx(req).ip);
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
    res.json({ ok: true });
  });
decision('/:id/approve', 'APPROVE');
decision('/:id/reject', 'REJECT');
decision('/:id/request-correction', 'REQUEST_CORRECTION');

<<<<<<< HEAD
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

=======
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
export default router;
