import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError, fetchBlob, useFetch } from '../api';
import ParticipantsEditor, { toPayload, type Part } from '../components/ParticipantsEditor';
import { Alert, Badge, fmtDate, fmtDateTime, PageTitle } from '../ui';

interface Meeting { id: string; meetingCode: string; title: string | null; purpose: string | null; agenda: string | null; meetingDate: string | null; startTime: string | null; endTime: string | null; venue: string | null; organizer: string | null; mode: string | null; vcLink: string | null; instructions: string | null; submissionStatus: string }
interface Detail {
  id: string; code: string; status: string; channel: string; remarks: string | null; extractionError: string | null; reviewNote: string | null; rawText: string | null; submissionNumber: number;
  submittedBy: { name: string; employeeCode: string; designation: string }; department: { name: string }; reviewedBy: { name: string } | null; reviewedAt: string | null;
  meeting: Meeting | null; files: { id: string; fileName: string; mimeType: string; fileSize: number }[]; participants: Part[];
  history: { id: string; action: string; actorName: string; note: string | null; createdAt: string }[];
  capabilities: { canEdit: boolean; editor: 'owner' | 'reviewer' | null; canSubmit: boolean; canExtract: boolean; canApprove: boolean; canRequestCorrection: boolean; canReject: boolean };
}
const STATUS_LABEL: Record<string, string> = { PENDING_VERIFICATION: 'PENDING MANAGER APPROVAL' };

function FilePreview({ id, file }: { id: string; file: Detail['files'][number] }): JSX.Element {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let obj: string | null = null;
    let live = true;
    setUrl(null);
    setErr(null);
    fetchBlob(`/intake/${id}/files/${file.id}`).then((b) => { if (live) { obj = URL.createObjectURL(b); setUrl(obj); } }).catch((e: unknown) => live && setErr(e instanceof Error ? e.message : 'Could not load the document'));
    return () => { live = false; if (obj) URL.revokeObjectURL(obj); };
  }, [id, file.id]);
  if (err) return <Alert>{err}</Alert>;
  if (!url) return <p className="text-sm text-slate-500">Loading document…</p>;
  if (file.mimeType.startsWith('image/')) return <img src={url} alt={file.fileName} className="max-h-[70vh] w-full rounded border bg-white object-contain" />;
  if (file.mimeType === 'application/pdf') return <iframe src={url} title={file.fileName} className="h-[70vh] w-full rounded border bg-white" />;
  return <div className="space-y-2"><Alert kind="info">This file type cannot be previewed in the browser.</Alert><a className="btn-ghost" href={url} download={file.fileName}>Download {file.fileName}</a></div>;
}

export default function Submission(): JSX.Element {
  const { id = '' } = useParams();
  const { data: d, loading, error, reload } = useFetch<Detail>(`/intake/${id}`);
  const [parts, setParts] = useState<Part[]>([]);
  const [remarks, setRemarks] = useState('');
  const [note, setNote] = useState('');
  const [fileId, setFileId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!d) return;
    setParts(d.participants.map((p) => ({ ...p })));
    setRemarks(d.remarks ?? '');
    setNote('');
    setFileId((cur) => cur ?? d.files[0]?.id ?? null);
  }, [d]);
  useEffect(() => {
    if (d?.status !== 'PROCESSING') return;
    const t = setInterval(reload, 3000);
    return () => clearInterval(t);
  }, [d?.status, reload]);

  if (loading && !d) return <p>Loading…</p>;
  if (error || !d) return <Alert>{error ?? 'Not found'}</Alert>;
  const c = d.capabilities;
  const file = d.files.find((f) => f.id === fileId) ?? d.files[0];

  async function run(label: string, fn: () => Promise<unknown>): Promise<void> {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ kind: 'ok', text: `${label} done.` });
      reload();
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof ApiError ? e.message : 'Failed' });
    } finally {
      setBusy(false);
    }
  }
  const save = (): Promise<unknown> => api(`/intake/${id}/review`, { method: 'PUT', json: { participants: toPayload(parts), remarks: remarks.trim() || null } });
  const decide = (path: string, needNote: boolean): Promise<unknown> => {
    if (needNote && !note.trim()) throw new Error('Enter a reason first.');
    return api(`/intake/${id}/${path}`, { method: 'POST', json: note.trim() ? { note: note.trim() } : {} });
  };
  const m = d.meeting;

  return (
    <>
      <PageTitle actions={<Link className="btn-ghost" to="/submissions">← Back</Link>}>{d.code} <Badge value={STATUS_LABEL[d.status] ?? d.status} /></PageTitle>
      <p className="mb-3 text-sm text-slate-600">By {d.submittedBy.name} ({d.submittedBy.employeeCode}) · {d.department.name} · {d.channel.replace('_', ' ').toLowerCase()} · attempt {d.submissionNumber}</p>
      {msg && <div className="mb-3"><Alert kind={msg.kind}>{msg.text}</Alert></div>}
      {d.status === 'PROCESSING' && <div className="mb-3"><Alert kind="info">The AI is reading the document… this page refreshes automatically.</Alert></div>}
      {d.extractionError && <div className="mb-3"><Alert>{d.extractionError} {c.canEdit && 'Your files are saved; you can add attendees manually below.'}</Alert></div>}
      {d.reviewNote && <div className="mb-3"><Alert kind="info">Reviewer note{d.reviewedBy ? ` (${d.reviewedBy.name})` : ''}: {d.reviewNote}</Alert></div>}

      {m && (
        <div className="card mb-4 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2 lg:col-span-3"><Link className="font-semibold text-brand underline" to={`/meetings/${m.id}`}>{m.meetingCode} · {m.title}</Link></div>
          <div><span className="text-xs uppercase text-slate-500">Date</span><br />{fmtDate(m.meetingDate)} {m.startTime}{m.endTime ? `–${m.endTime}` : ''}</div>
          <div><span className="text-xs uppercase text-slate-500">Venue</span><br />{m.venue ?? '—'}</div>
          <div><span className="text-xs uppercase text-slate-500">Organizer</span><br />{m.organizer ?? '—'}</div>
          {m.purpose && <div className="sm:col-span-2 lg:col-span-3"><span className="text-xs uppercase text-slate-500">Purpose</span><br />{m.purpose}</div>}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {(d.files.length > 0 || d.rawText) && (
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Original {d.files.length ? 'documents' : 'text'}</h2>
            {d.files.length > 1 && <div className="flex flex-wrap gap-2">{d.files.map((f) => <button key={f.id} className={f.id === file?.id ? 'btn-primary' : 'btn-ghost'} onClick={() => setFileId(f.id)}>{f.fileName}</button>)}</div>}
            {file ? <FilePreview id={d.id} file={file} /> : <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap rounded border bg-white p-3 text-sm">{d.rawText}</pre>}
          </section>
        )}
        <section className={`space-y-3 ${d.files.length === 0 && !d.rawText ? 'xl:col-span-2' : ''}`}>
          <h2 className="text-sm font-semibold">Attendees ({parts.length})</h2>
          <ParticipantsEditor value={parts} onChange={setParts} disabled={!c.canEdit || busy} />
          <label className="block text-sm font-medium">Remarks<textarea className="input mt-1 h-16" value={remarks} onChange={(e) => setRemarks(e.target.value)} disabled={!c.canEdit} /></label>

          {(c.canEdit || c.canSubmit || c.canExtract || c.canApprove || c.canReject) && (
            <div className="space-y-2 rounded-lg border bg-white p-3">
              {(c.canApprove || c.canRequestCorrection || c.canReject) && <textarea className="input h-16" placeholder="Reason / note (required to reject or request correction)" value={note} onChange={(e) => setNote(e.target.value)} />}
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                {c.canEdit && <button className="btn-ghost w-full sm:w-auto" disabled={busy} onClick={() => void run('Saved', save)}>Save changes</button>}
                {c.canExtract && <button className="btn-ghost w-full sm:w-auto" disabled={busy} onClick={() => { if (window.confirm('Re-run AI extraction? This replaces the attendee list below.')) void run('Extraction started', () => api(`/intake/${id}/extract`, { method: 'POST' })); }}>Re-run AI extraction</button>}
                {c.canSubmit && <button className="btn-primary w-full sm:w-auto" disabled={busy} onClick={() => void run('Submitted for approval', async () => { if (c.canEdit) await save(); await api(`/intake/${id}/submit`, { method: 'POST' }); })}>Submit for approval</button>}
                {c.canApprove && <button className="btn-primary w-full sm:w-auto" disabled={busy} onClick={() => void run('Approved', async () => { if (c.canEdit) await save(); await decide('approve', false); })}>{c.canEdit ? 'Save & approve' : 'Approve'}</button>}
                {c.canRequestCorrection && <button className="btn-ghost w-full sm:w-auto" disabled={busy} onClick={() => void run('Returned for correction', () => decide('request-correction', true))}>Return for correction</button>}
                {c.canReject && <button className="btn-danger w-full sm:w-auto" disabled={busy} onClick={() => void run('Rejected', () => decide('reject', true))}>Reject</button>}
              </div>
            </div>
          )}

          <h2 className="pt-2 text-sm font-semibold">History</h2>
          <ul className="space-y-1 text-xs text-slate-600">{d.history.map((h) => <li key={h.id}>{fmtDateTime(h.createdAt)} · <b>{h.actorName}</b> · {h.action.replace(/_/g, ' ').toLowerCase()}{h.note ? ` — ${h.note}` : ''}</li>)}</ul>
        </section>
      </div>
    </>
  );
}
