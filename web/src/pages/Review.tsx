import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError, fetchBlob, useFetch } from '../api';
import { useAuth } from '../auth';
import { Alert, Badge, fmtDate, fmtDateTime, PageTitle } from '../ui';

interface Part { serialNo: number | null; name: string; designation: string | null; department: string | null; organization: string | null; mobile: string | null; email: string | null; attendanceCategory: string | null; roleInMeeting: string | null }
interface Meeting { [k: string]: unknown; participants: Part[]; originalText: string | null; confidence: { fields?: { field: string; confidence: number }[]; uncertain?: string[] } | null }
interface Detail {
  id: string; code: string; status: string; channel: string; fileName: string | null; mimeType: string | null; hasFile: boolean; rawText: string | null;
  extractionError: string | null; reviewNote: string | null; submittedBy: { id: string; name: string; employeeCode: string; designation: string };
  meetingDetail: Meeting | null;
  history: { id: string; action: string; actorName: string; fromStatus: string | null; toStatus: string; note: string | null; createdAt: string }[];
  duplicates: { id: string; kind: string; score: number; resolution: string; matched: { id: string; code: string; status: string; meeting: { title: string | null; meetingDate: string | null; venue: string | null } | null } }[];
}

const FIELDS: { key: string; label: string; type?: 'date' | 'time' | 'area' | 'mode'; wide?: boolean }[] = [
  { key: 'title', label: 'Meeting title / subject', wide: true }, { key: 'agenda', label: 'Purpose / agenda', type: 'area', wide: true },
  { key: 'meetingDate', label: 'Meeting date', type: 'date' }, { key: 'startTime', label: 'Start time', type: 'time' }, { key: 'endTime', label: 'End time', type: 'time' },
  { key: 'mode', label: 'Mode', type: 'mode' }, { key: 'venue', label: 'Venue' }, { key: 'location', label: 'Location' },
  { key: 'organizer', label: 'Organizer' }, { key: 'issuingDepartment', label: 'Issuing department' }, { key: 'issuingOfficer', label: 'Issuing officer' },
  { key: 'referenceNumber', label: 'Reference number' }, { key: 'issueDate', label: 'Invitation issue date', type: 'date' }, { key: 'vcLink', label: 'VC link' }, { key: 'language', label: 'Language' },
];
const PART_COLS: { key: keyof Part; label: string; w: string }[] = [
  { key: 'serialNo', label: 'S.No', w: 'w-16' }, { key: 'name', label: 'Name', w: 'w-48' }, { key: 'designation', label: 'Designation', w: 'w-44' }, { key: 'department', label: 'Department', w: 'w-40' },
  { key: 'organization', label: 'Organization', w: 'w-40' }, { key: 'mobile', label: 'Mobile', w: 'w-32' }, { key: 'email', label: 'Email', w: 'w-44' },
  { key: 'attendanceCategory', label: 'Category', w: 'w-32' }, { key: 'roleInMeeting', label: 'Role', w: 'w-32' },
];
const blank = (): Part => ({ serialNo: null, name: '', designation: null, department: null, organization: null, mobile: null, email: null, attendanceCategory: null, roleInMeeting: null });
const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v));
const nul = (v: string): string | null => (v.trim() === '' ? null : v.trim());

function Original({ d }: { d: Detail }): JSX.Element {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!d.hasFile) return;
    let obj: string | null = null;
    let live = true;
    fetchBlob(`/intake/${d.id}/file`).then((b) => { if (live) { obj = URL.createObjectURL(b); setUrl(obj); } }).catch((e: unknown) => live && setErr(e instanceof Error ? e.message : 'Could not load the document'));
    return () => { live = false; if (obj) URL.revokeObjectURL(obj); };
  }, [d.id, d.hasFile]);
  if (!d.hasFile) return <pre className="h-[70vh] overflow-auto whitespace-pre-wrap rounded border bg-white p-3 text-sm">{d.rawText}</pre>;
  if (err) return <Alert>{err}</Alert>;
  if (!url) return <p className="text-sm text-slate-500">Loading document…</p>;
  if (d.mimeType?.startsWith('image/')) return <img src={url} alt="Original invitation" className="max-h-[75vh] w-full rounded border bg-white object-contain" />;
  if (d.mimeType === 'application/pdf') return <iframe src={url} title="Original invitation" className="h-[75vh] w-full rounded border bg-white" />;
  return <div className="space-y-2"><Alert kind="info">Word documents cannot be previewed in the browser.</Alert><a className="btn-ghost" href={url} download={d.fileName ?? 'invitation.docx'}>Download original</a></div>;
}

export default function Review(): JSX.Element {
  const { id = '' } = useParams();
  const { user, isReviewer, perms } = useAuth();
  const { data: d, loading, error, reload } = useFetch<Detail>(`/intake/${id}`);
  const [m, setM] = useState<Record<string, string>>({});
  const [parts, setParts] = useState<Part[]>([]);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const md = d?.meetingDetail;
    const init: Record<string, string> = {};
    for (const f of FIELDS) init[f.key] = f.type === 'date' ? str(md?.[f.key]).slice(0, 10) : str(md?.[f.key]);
    setM(init);
    setParts(md?.participants.map((p) => ({ ...p })) ?? []);
    setNote('');
  }, [d]);

  if (loading && !d) return <p>Loading…</p>;
  if (error || !d) return <Alert>{error ?? 'Not found'}</Alert>;

  const owner = d.submittedBy.id === user?.id;
  const editable = ['PENDING_VERIFICATION', 'CORRECTION_REQUIRED'].includes(d.status) && (isReviewer || (owner && perms.EDIT_SUBMISSIONS));
  const conf = d.meetingDetail?.confidence;
  const flag = (key: string): string => {
    if (!editable) return '';
    if (!(m[key] ?? '').trim()) return 'border-red-400 bg-red-50';
    const c = conf?.fields?.find((f) => f.field === key)?.confidence;
    return conf?.uncertain?.includes(key) || (c !== undefined && c < 0.7) ? 'border-amber-400 bg-amber-50' : '';
  };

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

  const save = (): Promise<unknown> => {
    const meeting: Record<string, string | null> = {};
    for (const f of FIELDS) meeting[f.key] = nul(m[f.key] ?? '');
    const participants = parts.filter((p) => p.name.trim()).map((p) => ({
      serialNo: p.serialNo === null || Number.isNaN(Number(p.serialNo)) ? null : Number(p.serialNo), name: p.name.trim(),
      designation: nul(str(p.designation)), department: nul(str(p.department)), organization: nul(str(p.organization)),
      mobile: nul(str(p.mobile)), email: nul(str(p.email)), attendanceCategory: nul(str(p.attendanceCategory)), roleInMeeting: nul(str(p.roleInMeeting)),
    }));
    return api(`/intake/${id}/review`, { method: 'PUT', json: { meeting, participants, note: nul(note) ?? undefined } });
  };
  const decide = (path: string): Promise<unknown> => api(`/intake/${id}/${path}`, { method: 'POST', json: note.trim() ? { note: note.trim() } : {} });

  return (
    <>
      <PageTitle actions={<Link className="btn-ghost" to="/intakes">← Back</Link>}>{d.code} <Badge value={d.status} /></PageTitle>
      <p className="mb-3 text-sm text-slate-600">Submitted by {d.submittedBy.name} ({d.submittedBy.employeeCode}) via {d.channel.replace('_', ' ')}{d.fileName ? ` · ${d.fileName}` : ''}</p>
      {msg && <div className="mb-3"><Alert kind={msg.kind}>{msg.text}</Alert></div>}
      {d.extractionError && <div className="mb-3"><Alert>{d.extractionError}</Alert></div>}
      {d.status === 'SUBMITTED' && <button className="btn-primary mb-3" disabled={busy} onClick={() => void run('Extraction', () => api(`/intake/${id}/extract`, { method: 'POST' }))}>Run AI extraction</button>}
      {d.duplicates.length > 0 && (
        <div className="card mb-3 border-purple-300">
          <h2 className="mb-2 text-sm font-semibold text-purple-800">Possible duplicates</h2>
          {d.duplicates.map((x) => (
            <div key={x.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2 text-sm first:border-0">
              <div><Link className="text-brand underline" to={`/intakes/${x.matched.id}`}>{x.matched.code}</Link> · {x.kind.replace('_', ' ')} · {(x.score * 100).toFixed(0)}% match · {x.matched.meeting?.title ?? '—'} ({fmtDate(x.matched.meeting?.meetingDate)}) <Badge value={x.resolution} /></div>
              {isReviewer && x.resolution === 'PENDING' && (
                <div className="flex gap-2">
                  <button className="btn-ghost" disabled={busy} onClick={() => void run('Marked duplicate', () => api(`/intake/${id}/duplicates/${x.id}/resolve`, { json: { resolution: 'MARKED_DUPLICATE' } }))}>Mark duplicate</button>
                  <button className="btn-ghost" disabled={busy} onClick={() => void run('Kept separate', () => api(`/intake/${id}/duplicates/${x.id}/resolve`, { json: { resolution: 'KEPT_SEPARATE' } }))}>Keep separate</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        <section><h2 className="mb-2 text-sm font-semibold">Original invitation</h2><Original d={d} /></section>
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Extracted details {editable && <span className="ml-2 text-xs font-normal text-slate-500">red = missing, amber = low confidence</span>}</h2>
          {!d.meetingDetail && <Alert kind="info">No extracted data yet.</Alert>}
          <div className="grid gap-3 sm:grid-cols-2">
            {FIELDS.map((f) => (
              <label key={f.key} className={`block text-sm ${f.wide ? 'sm:col-span-2' : ''}`}>
                <span className="mb-1 block font-medium">{f.label}</span>
                {f.type === 'area' ? <textarea className={`input h-24 ${flag(f.key)}`} disabled={!editable} value={m[f.key] ?? ''} onChange={(e) => setM({ ...m, [f.key]: e.target.value })} />
                : f.type === 'mode' ? <select className={`input ${flag(f.key)}`} disabled={!editable} value={m[f.key] ?? ''} onChange={(e) => setM({ ...m, [f.key]: e.target.value })}><option value="">—</option><option>PHYSICAL</option><option>VIRTUAL</option><option>HYBRID</option></select>
                : <input className={`input ${flag(f.key)}`} type={f.type ?? 'text'} disabled={!editable} value={m[f.key] ?? ''} onChange={(e) => setM({ ...m, [f.key]: e.target.value })} />}
              </label>
            ))}
          </div>
          <h2 className="pt-2 text-sm font-semibold">Attendees ({parts.length})</h2>
          <div className="max-h-96 overflow-auto rounded border bg-white">
            <table className="min-w-full text-sm">
              <thead className="sticky top-0 bg-slate-50"><tr>{PART_COLS.map((c) => <th key={c.key} className="th">{c.label}</th>)}{editable && <th className="th" />}</tr></thead>
              <tbody>
                {parts.map((p, i) => (
                  <tr key={i} className="border-t">
                    {PART_COLS.map((c) => (
                      <td key={c.key} className="p-1"><input className={`input ${c.w}`} disabled={!editable} value={str(p[c.key])} onChange={(e) => setParts(parts.map((x, j) => (j === i ? { ...x, [c.key]: c.key === 'name' ? e.target.value : c.key === 'serialNo' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value } : x)))} /></td>
                    ))}
                    {editable && <td className="p-1"><button className="text-red-600" aria-label="Remove attendee" onClick={() => setParts(parts.filter((_, j) => j !== i))}>✕</button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {editable && <button className="btn-ghost" onClick={() => setParts([...parts, blank()])}>+ Add attendee</button>}
          {(editable || (isReviewer && ['PENDING_VERIFICATION', 'CORRECTION_REQUIRED', 'DUPLICATE', 'SUBMITTED'].includes(d.status))) && (
            <div className="space-y-2 rounded-lg border bg-white p-3">
              <textarea className="input h-16" placeholder="Note / reason (required to reject or request correction)" value={note} onChange={(e) => setNote(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                {editable && <button className="btn-primary" disabled={busy} onClick={() => void run('Saved', save)}>Save changes</button>}
                {isReviewer && d.status === 'PENDING_VERIFICATION' && <button className="btn-primary" disabled={busy} onClick={() => void run('Approved', async () => { await save(); await decide('approve'); })}>Save &amp; approve</button>}
                {isReviewer && d.status === 'PENDING_VERIFICATION' && <button className="btn-ghost" disabled={busy} onClick={() => void run('Correction requested', () => decide('request-correction'))}>Request correction</button>}
                {isReviewer && d.status !== 'APPROVED' && d.status !== 'REJECTED' && <button className="btn-danger" disabled={busy} onClick={() => void run('Rejected', () => decide('reject'))}>Reject</button>}
              </div>
            </div>
          )}
          {d.reviewNote && <Alert kind="info">Reviewer note: {d.reviewNote}</Alert>}
          <h2 className="pt-2 text-sm font-semibold">History</h2>
          <ul className="space-y-1 text-xs text-slate-600">{d.history.map((h) => <li key={h.id}>{fmtDateTime(h.createdAt)} · <b>{h.actorName}</b> · {h.action.replace(/_/g, ' ')}{h.note ? ` — ${h.note}` : ''}</li>)}</ul>
        </section>
      </div>
    </>
  );
}
