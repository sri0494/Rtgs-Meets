<<<<<<< HEAD
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Alert, Badge, PageTitle } from '../ui';

interface One { id: string; code: string; status: string }
interface Bulk { results: { fileName: string; ok: boolean; id?: string; code?: string; status?: string; error?: string }[] }

export default function Submit(): JSX.Element {
  const { perms } = useAuth();
  const { t } = useI18n();
  const canFile = perms.UPLOAD_PDF || perms.UPLOAD_IMAGE || perms.UPLOAD_WORD;
  const [tab, setTab] = useState<'file' | 'text'>(canFile ? 'file' : 'text');
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<One | Bulk | null>(null);

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setErr(null);
    setDone(null);
    setBusy(true);
    try {
      if (tab === 'text') setDone(await api<One>('/intake/text', { json: { text } }));
      else {
        const form = new FormData();
        if (files.length === 1) {
          form.append('file', files[0] as File);
          setDone(await api<One>('/intake/upload', { form }));
        } else {
          files.forEach((f) => form.append('files', f));
          setDone(await api<Bulk>('/intake/bulk-upload', { form }));
        }
      }
      setText('');
      setFiles([]);
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : 'Submission failed');
=======
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError, upload, useFetch } from '../api';
import { useAuth } from '../auth';
import ParticipantsEditor, { blankPart, toPayload, type Part } from '../components/ParticipantsEditor';
import { Alert, Field, fmtDate, PageTitle } from '../ui';

interface OpenMeeting { id: string; meetingCode: string; title: string; purpose: string | null; meetingDate: string; startTime: string; endTime: string | null; venue: string | null; mode: string; instructions: string | null; allowResubmission: boolean }

const MAX_BYTES = 12 * 1024 * 1024;
const MAX_FILES = 10;
const TYPES: Record<string, string[]> = {
  pdf: ['application/pdf'], docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'], xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  csv: ['text/csv', 'application/vnd.ms-excel', 'text/plain'], jpg: ['image/jpeg'], jpeg: ['image/jpeg'], png: ['image/png'],
};
function checkFile(f: File): string | null {
  const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
  if (!TYPES[ext]) return `${f.name}: unsupported type. Allowed: PDF, DOCX, XLSX, CSV, JPG, PNG.`;
  if (f.type && !TYPES[ext]?.includes(f.type)) return `${f.name}: the file content does not match its .${ext} extension.`;
  if (f.size === 0) return `${f.name}: the file is empty.`;
  if (f.size > MAX_BYTES) return `${f.name}: larger than 12 MB.`;
  return null;
}
const size = (n: number): string => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`);

function Thumb({ file }: { file: File }): JSX.Element {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file.type.startsWith('image/')) return;
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url ? <img src={url} alt="" className="h-12 w-12 rounded object-cover" /> : <div className="flex h-12 w-12 items-center justify-center rounded bg-slate-100 text-xs font-semibold uppercase text-slate-500">{file.name.split('.').pop()}</div>;
}

export default function Submit(): JSX.Element {
  const { user, perms } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const meetings = useFetch<{ items: OpenMeeting[] }>('/meetings/open');
  const [meetingId, setMeetingId] = useState(params.get('meetingId') ?? '');
  const canFiles = Boolean(perms.UPLOAD_PDF || perms.UPLOAD_IMAGE || perms.UPLOAD_WORD || perms.UPLOAD_SPREADSHEET);
  const [mode, setMode] = useState<'manual' | 'files' | 'text'>('manual');
  const [parts, setParts] = useState<Part[]>([blankPart(1)]);
  const [files, setFiles] = useState<File[]>([]);
  const [text, setText] = useState('');
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [err, setErr] = useState<{ text: string; submissionId?: string } | null>(null);
  const [fileErrs, setFileErrs] = useState<string[]>([]);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const m = meetings.data?.items.find((x) => x.id === meetingId);

  function addFiles(list: FileList | File[]): void {
    const errs: string[] = [];
    const next = [...files];
    for (const f of Array.from(list)) {
      const e = checkFile(f);
      if (e) errs.push(e);
      else if (next.some((x) => x.name === f.name && x.size === f.size)) errs.push(`${f.name}: already added.`);
      else if (next.length >= MAX_FILES) errs.push(`Only ${MAX_FILES} files can be uploaded at once.`);
      else next.push(f);
    }
    setFiles(next);
    setFileErrs(errs);
  }
  const onDrop = (e: DragEvent): void => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); };

  async function create(andSubmit: boolean): Promise<void> {
    if (!meetingId) return setErr({ text: 'Select a meeting first.' });
    setErr(null);
    setBusy(true);
    setProgress(null);
    let id: string | null = null;
    try {
      if (mode === 'files') {
        if (files.length === 0) throw new Error('Choose at least one file.');
        const form = new FormData();
        form.append('meetingId', meetingId);
        if (remarks.trim()) form.append('remarks', remarks.trim());
        files.forEach((f) => form.append('files', f));
        setProgress(0);
        id = (await upload<{ id: string }>('/intake/upload', form, setProgress)).id;
      } else if (mode === 'text') {
        id = (await api<{ id: string }>('/intake/text', { json: { meetingId, text, remarks: remarks.trim() || undefined } })).id;
      } else {
        const participants = toPayload(parts);
        if (participants.length === 0) throw new Error('Add at least one attendee with a name.');
        id = (await api<{ id: string }>('/intake', { json: { meetingId, participants, remarks: remarks.trim() || undefined } })).id;
        if (andSubmit) await api(`/intake/${id}/submit`, { method: 'POST' });
      }
      nav(`/submissions/${id}`);
    } catch (e) {
      const api_ = e instanceof ApiError ? e : null;
      setErr({ text: e instanceof Error ? e.message : 'Submission failed', submissionId: id ?? (api_?.details as { submissionId?: string } | undefined)?.submissionId });
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
<<<<<<< HEAD
      <PageTitle>{t('submit')}</PageTitle>
      <div className="card max-w-2xl space-y-3">
        <div className="flex gap-2">
          {canFile && <button className={tab === 'file' ? 'btn-primary' : 'btn-ghost'} onClick={() => setTab('file')}>Upload file(s)</button>}
          {perms.PASTE_TEXT && <button className={tab === 'text' ? 'btn-primary' : 'btn-ghost'} onClick={() => setTab('text')}>Paste text</button>}
        </div>
        <form onSubmit={(e) => void submit(e)} className="space-y-3">
          {tab === 'text' ? (
            <textarea className="input h-56" placeholder="Paste the invitation (Telugu or English)…" value={text} onChange={(e) => setText(e.target.value)} required minLength={20} />
          ) : (
            <>
              <input className="input" type="file" multiple={Boolean(perms.BULK_UPLOAD)} accept=".pdf,.jpg,.jpeg,.png,.docx" onChange={(e) => setFiles([...(e.target.files ?? [])])} required />
              <p className="text-xs text-slate-500">PDF, JPG, PNG or DOCX, up to 12 MB each{perms.BULK_UPLOAD ? ', up to 10 files at once' : ''}. Scans and screenshots are supported.</p>
            </>
          )}
          {err && <Alert>{err}</Alert>}
          <button className="btn-primary" disabled={busy}>{busy ? t('loading') : t('submit')}</button>
        </form>
        {done && 'results' in done && (
          <ul className="space-y-1 text-sm">
            {done.results.map((r) => <li key={r.fileName} className="flex items-center gap-2">{r.ok ? '✅' : '❌'} {r.fileName} {r.ok ? <Link className="text-brand underline" to={`/intakes/${r.id}`}>{r.code}</Link> : <span className="text-red-700">{r.error}</span>}{r.status && <Badge value={r.status} />}</li>)}
          </ul>
        )}
        {done && 'code' in done && (
          <Alert kind="ok">Submitted as <Link className="underline" to={`/intakes/${done.id}`}>{done.code}</Link>. {done.status === 'DUPLICATE' ? 'It matches an earlier submission and awaits review.' : 'AI extraction is running; it will appear for verification shortly.'}</Alert>
        )}
=======
      <PageTitle>Submit attendee list</PageTitle>
      <div className="max-w-4xl space-y-4">
        <div className="card space-y-3">
          <Field label="1. Select the meeting">
            <select className="input" value={meetingId} onChange={(e) => setMeetingId(e.target.value)} disabled={meetings.loading}>
              <option value="">{meetings.loading ? 'Loading…' : meetings.data?.items.length ? 'Choose a meeting…' : 'No meetings are open for submissions'}</option>
              {meetings.data?.items.map((x) => <option key={x.id} value={x.id}>{x.meetingCode} · {x.title} · {fmtDate(x.meetingDate)} {x.startTime}{x.purpose ? ` · ${x.purpose.slice(0, 60)}` : ''}</option>)}
            </select>
          </Field>
          {m && (
            <div className="rounded-md bg-brand-light p-3 text-sm">
              <div className="font-semibold text-brand-dark">{m.meetingCode} · {m.title}</div>
              <div>{fmtDate(m.meetingDate)}, {m.startTime}{m.endTime ? `–${m.endTime}` : ''} · {m.venue} · {m.mode}</div>
              {m.purpose && <div className="mt-1"><b>Purpose:</b> {m.purpose}</div>}
              {m.instructions && <div className="mt-1"><b>Instructions:</b> {m.instructions}</div>}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Meeting ID"><input className="input bg-slate-50" value={m?.meetingCode ?? ''} readOnly /></Field>
            <Field label="Meeting title"><input className="input bg-slate-50" value={m?.title ?? ''} readOnly /></Field>
            <Field label="Submitted by"><input className="input bg-slate-50" value={user?.name ?? ''} readOnly /></Field>
            <Field label="Department"><input className="input bg-slate-50" value={user?.departmentName ?? ''} readOnly /></Field>
          </div>
        </div>

        <div className={`card space-y-3 ${m ? '' : 'pointer-events-none opacity-50'}`} aria-disabled={!m}>
          <h2 className="font-semibold">2. Add the attendee list</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={mode === 'manual' ? 'btn-primary' : 'btn-ghost'} onClick={() => setMode('manual')}>Manual entry</button>
            {canFiles && <button type="button" className={mode === 'files' ? 'btn-primary' : 'btn-ghost'} onClick={() => setMode('files')}>Upload files</button>}
            {perms.PASTE_TEXT && <button type="button" className={mode === 'text' ? 'btn-primary' : 'btn-ghost'} onClick={() => setMode('text')}>Paste text</button>}
          </div>

          {mode === 'manual' && <ParticipantsEditor value={parts} onChange={setParts} />}

          {mode === 'files' && (
            <div className="space-y-3">
              <div
                onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}
                className={`rounded-lg border-2 border-dashed p-6 text-center ${drag ? 'border-brand bg-brand-light' : 'border-slate-300'}`}
              >
                <p className="text-sm">Drag and drop files here, or</p>
                <button type="button" className="btn-primary mt-2" onClick={() => input.current?.click()}>Browse files</button>
                <input ref={input} type="file" multiple className="hidden" accept=".pdf,.docx,.xlsx,.csv,.jpg,.jpeg,.png" onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ''; }} />
                <p className="mt-2 text-xs text-slate-500">Allowed: PDF (text or scanned), DOCX, XLSX, CSV, JPG, PNG. Up to 12 MB each, {MAX_FILES} files. Older .doc/.xls files must be saved as .docx/.xlsx first.</p>
              </div>
              {fileErrs.map((e) => <Alert key={e}>{e}</Alert>)}
              <ul className="space-y-2">
                {files.map((f) => (
                  <li key={f.name + f.size} className="flex items-center gap-3 rounded border p-2 text-sm">
                    <Thumb file={f} /><div className="min-w-0 flex-1"><div className="truncate font-medium">{f.name}</div><div className="text-xs text-slate-500">{size(f.size)}</div></div>
                    <button type="button" className="btn-ghost" onClick={() => setFiles(files.filter((x) => x !== f))} disabled={busy}>Remove</button>
                  </li>
                ))}
              </ul>
              {progress !== null && <div role="progressbar" aria-valuenow={progress} className="h-2 rounded bg-slate-200"><div className="h-2 rounded bg-brand transition-all" style={{ width: `${progress}%` }} /></div>}
              <p className="text-xs text-slate-500">After upload the AI reads the files and you review the extracted attendees before submitting.</p>
            </div>
          )}

          {mode === 'text' && <textarea className="input h-56" placeholder="Paste the invitation or attendee list (Telugu or English)…" value={text} onChange={(e) => setText(e.target.value)} />}

          <Field label="Remarks (optional)"><textarea className="input h-16" value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={2000} /></Field>
          {err && <Alert>{err.text}{err.submissionId && <> <Link className="underline" to={`/submissions/${err.submissionId}`}>Open the existing submission</Link></>}</Alert>}
          <div className="flex flex-col gap-2 sm:flex-row">
            {mode === 'manual' ? (
              <>
                <button type="button" className="btn-ghost w-full sm:w-auto" disabled={busy || !m} onClick={() => void create(false)}>Save draft</button>
                <button type="button" className="btn-primary w-full sm:w-auto" disabled={busy || !m} onClick={() => void create(true)}>{busy ? 'Please wait…' : 'Submit'}</button>
              </>
            ) : (
              <button type="button" className="btn-primary w-full sm:w-auto" disabled={busy || !m} onClick={() => void create(false)}>{busy ? 'Uploading…' : err ? 'Retry' : 'Upload & extract attendees'}</button>
            )}
          </div>
        </div>
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
      </div>
    </>
  );
}
