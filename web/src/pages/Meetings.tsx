import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError, download, qs, useFetch } from '../api';
import { useAuth } from '../auth';
import { Alert, Badge, Field, fmtDate, PageTitle, Pager, Table } from '../ui';

interface Summary { total: number; approved: number; pending: number; correction: number; rejected: number; draft: number; approvedParticipants: number }
interface Row { id: string; meetingCode: string; title: string | null; meetingDate: string | null; startTime: string | null; endTime: string | null; venue: string | null; submissionStatus: string; summary: Summary }
const MEETING_STATUSES = ['', 'DRAFT', 'OPEN', 'CLOSED', 'CANCELLED'];

export function Meetings(): JSX.Element {
  const { user, perms } = useAuth();
  const admin = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';
  const [f, setF] = useState({ q: '', status: '', from: '', to: '' });
  const [applied, setApplied] = useState(f);
  const [page, setPage] = useState(1);
  const { data, loading } = useFetch<{ items: Row[]; total: number; pageSize: number }>(`/meetings${qs({ ...applied, page })}`);
  return (
    <>
      <PageTitle actions={<>{admin && <Link className="btn-primary w-full sm:w-auto" to="/meetings/new">+ Create meeting</Link>}<button className="btn-ghost" onClick={() => window.print()}>Print</button></>}>{admin ? 'Meeting register' : 'Meetings'}</PageTitle>
      <form className="no-print mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5" onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied(f); }}>
        <input className="input lg:col-span-2" placeholder="ID, title, venue, organizer…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <select className="input" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{MEETING_STATUSES.map((s) => <option key={s} value={s}>{s || 'All statuses'}</option>)}</select>
        <input className="input" type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} aria-label="From date" />
        <input className="input" type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} aria-label="To date" />
        <button className="btn-primary w-full sm:w-auto">Search</button>
      </form>
      <Table head={['Meeting ID', 'Title', 'Date & time', 'Venue', 'Status', 'Lists (total / approved / pending)', 'Approved attendees', '']} empty={!loading && data?.items.length === 0}>
        {data?.items.map((m) => (
          <tr key={m.id} className="hover:bg-slate-50">
            <td className="td"><Link className="text-brand underline" to={`/meetings/${m.id}`}>{m.meetingCode}</Link></td>
            <td className="td">{m.title}</td><td className="td">{fmtDate(m.meetingDate)}<div className="text-xs text-slate-500">{m.startTime}{m.endTime ? `–${m.endTime}` : ''}</div></td>
            <td className="td">{m.venue}</td><td className="td"><Badge value={m.submissionStatus} /></td>
            <td className="td">{m.summary.total} / {m.summary.approved} / {m.summary.pending}</td><td className="td">{m.summary.approvedParticipants}</td>
            <td className="td">{m.submissionStatus === 'OPEN' && perms.SUBMIT_INVITATIONS && <Link className="btn-ghost" to={`/submit?meetingId=${m.id}`}>Submit list</Link>}</td>
          </tr>
        ))}
      </Table>
      {data && <Pager page={page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
    </>
  );
}

const blank = { title: '', purpose: '', agenda: '', meetingDate: '', startTime: '', endTime: '', venue: '', organizer: '', mode: 'PHYSICAL', vcLink: '', instructions: '', submissionStatus: 'OPEN', allowResubmission: false };

export function MeetingForm(): JSX.Element {
  const { id } = useParams();
  const nav = useNavigate();
  const existing = useFetch<{ meeting: Record<string, unknown> & { meetingCode: string } }>(id ? `/meetings/${id}` : null);
  const [f, setF] = useState(blank);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const m = existing.data?.meeting;
    if (!m) return;
    const s = (k: string): string => (m[k] === null || m[k] === undefined ? '' : String(m[k]));
    setF({ title: s('title'), purpose: s('purpose'), agenda: s('agenda'), meetingDate: s('meetingDate').slice(0, 10), startTime: s('startTime'), endTime: s('endTime'), venue: s('venue'), organizer: s('organizer'), mode: s('mode') || 'PHYSICAL', vcLink: s('vcLink'), instructions: s('instructions'), submissionStatus: s('submissionStatus'), allowResubmission: Boolean(m.allowResubmission) });
  }, [existing.data]);
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }): void => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    const body = { title: f.title, purpose: f.purpose, agenda: f.agenda || null, meetingDate: f.meetingDate, startTime: f.startTime, endTime: f.endTime || null, venue: f.venue, organizer: f.organizer, mode: f.mode, vcLink: f.vcLink, instructions: f.instructions || null, allowResubmission: f.allowResubmission };
    try {
      const saved = id ? await api<{ id: string }>(`/meetings/${id}`, { method: 'PUT', json: body }) : await api<{ id: string }>('/meetings', { json: { ...body, submissionStatus: f.submissionStatus } });
      nav(`/meetings/${saved.id}`);
    } catch (x) {
      const details = x instanceof ApiError ? (x.details as { fieldErrors?: Record<string, string[]> } | undefined)?.fieldErrors : undefined;
      setErr(details ? Object.entries(details).map(([k, v]) => `${k}: ${v.join(', ')}`).join(' · ') : x instanceof Error ? x.message : 'Failed');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageTitle actions={<Link className="btn-ghost" to={id ? `/meetings/${id}` : '/meetings'}>Cancel</Link>}>{id ? `Edit ${existing.data?.meeting.meetingCode ?? 'meeting'}` : 'Create meeting'}</PageTitle>
      <form onSubmit={(e) => void submit(e)} className="card max-w-3xl space-y-3">
        {!id && <Alert kind="info">The Meeting ID (for example MTG-2026-0001) is generated automatically when you save.</Alert>}
        <Field label="Meeting title / subject"><input className="input" value={f.title} onChange={set('title')} required minLength={3} /></Field>
        <Field label="Purpose of meeting"><textarea className="input h-20" value={f.purpose} onChange={set('purpose')} required minLength={3} /></Field>
        <Field label="Agenda / discussion points"><textarea className="input h-24" value={f.agenda} onChange={set('agenda')} /></Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Meeting date"><input className="input" type="date" value={f.meetingDate} onChange={set('meetingDate')} required /></Field>
          <Field label="Start time"><input className="input" type="time" value={f.startTime} onChange={set('startTime')} required /></Field>
          <Field label="End time"><input className="input" type="time" value={f.endTime} onChange={set('endTime')} /></Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Venue / location"><input className="input" value={f.venue} onChange={set('venue')} required /></Field>
          <Field label="Organizer / department"><input className="input" value={f.organizer} onChange={set('organizer')} required /></Field>
          <Field label="Meeting mode"><select className="input" value={f.mode} onChange={set('mode')}><option value="PHYSICAL">Physical</option><option value="VIRTUAL">Virtual</option><option value="HYBRID">Hybrid</option></select></Field>
          <Field label="VC link (optional)"><input className="input" type="url" value={f.vcLink} onChange={set('vcLink')} placeholder="https://" /></Field>
        </div>
        <Field label="Additional instructions"><textarea className="input h-20" value={f.instructions} onChange={set('instructions')} /></Field>
        {!id && <Field label="Submission status"><select className="input max-w-xs" value={f.submissionStatus} onChange={set('submissionStatus')}><option value="OPEN">Open (employees can submit)</option><option value="DRAFT">Draft (hidden from employees)</option></select></Field>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.allowResubmission} onChange={(e) => setF({ ...f, allowResubmission: e.target.checked })} />Allow an employee to submit more than one list for this meeting</label>
        {err && <Alert>{err}</Alert>}
        <button className="btn-primary w-full sm:w-auto" disabled={busy}>{busy ? 'Saving…' : id ? 'Save changes' : 'Create meeting'}</button>
      </form>
    </>
  );
}

interface Detail {
  meeting: { id: string; meetingCode: string; title: string; purpose: string | null; agenda: string | null; meetingDate: string; startTime: string; endTime: string | null; venue: string; organizer: string; mode: string; vcLink: string | null; instructions: string | null; submissionStatus: string; allowResubmission: boolean; creator: { name: string } | null };
  summary: Summary; byDepartment: { department: string; submissions: number; approvedParticipants: number }[];
  submissions: { id: string; code: string; status: string; submittedAt: string; employee: { name: string; employeeCode: string }; department: string; participantCount: number }[];
}

export function MeetingDetail(): JSX.Element {
  const { id = '' } = useParams();
  const { user, perms } = useAuth();
  const admin = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';
  const canReports = admin || (user?.role === 'MANAGER' && perms.DOWNLOAD_REPORTS);
  const { data, loading, error, reload } = useFetch<Detail>(`/meetings/${id}`);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  if (loading && !data) return <p>Loading…</p>;
  if (error || !data) return <Alert>{error ?? 'Not found'}</Alert>;
  const { meeting: m, summary: s } = data;

  async function setStatus(submissionStatus: string, confirmText?: string): Promise<void> {
    if (confirmText && !window.confirm(confirmText)) return;
    try { await api(`/meetings/${id}/status`, { method: 'PATCH', json: { submissionStatus } }); setMsg({ kind: 'ok', text: 'Meeting updated.' }); reload(); } catch (e) { setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'Failed' }); }
  }
  const dl = (extra: Record<string, string>) => async (): Promise<void> => { try { await download(`/reports/participants.xlsx${qs({ meetingId: id, ...extra })}`); } catch (e) { setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'Download failed' }); } };
  const cancelled = m.submissionStatus === 'CANCELLED';

  return (
    <>
      <PageTitle actions={<Link className="btn-ghost" to="/meetings">← Back</Link>}>{m.meetingCode} · {m.title} <Badge value={m.submissionStatus} /></PageTitle>
      {msg && <div className="mb-3"><Alert kind={msg.kind}>{msg.text}</Alert></div>}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {m.submissionStatus === 'OPEN' && perms.SUBMIT_INVITATIONS && <Link className="btn-primary w-full sm:w-auto" to={`/submit?meetingId=${m.id}`}>Submit attendee list</Link>}
        {admin && !cancelled && <Link className="btn-ghost w-full sm:w-auto" to={`/meetings/${m.id}/edit`}>Edit meeting</Link>}
        {admin && (m.submissionStatus === 'DRAFT' || m.submissionStatus === 'CLOSED') && <button className="btn-primary w-full sm:w-auto" onClick={() => void setStatus('OPEN')}>Open submissions</button>}
        {admin && m.submissionStatus === 'OPEN' && <button className="btn-ghost w-full sm:w-auto" onClick={() => void setStatus('CLOSED')}>Close submissions</button>}
        {admin && !cancelled && <button className="btn-danger w-full sm:w-auto" onClick={() => void setStatus('CANCELLED', 'Cancel this meeting? This cannot be undone and employees can no longer submit.')}>Cancel meeting</button>}
        {canReports && <button className="btn-ghost w-full sm:w-auto" onClick={() => void dl({})()}>Download approved attendees (Excel)</button>}
        {admin && <button className="btn-ghost w-full sm:w-auto" onClick={() => void dl({ status: 'PENDING_VERIFICATION' })()}>Download pending lists</button>}
      </div>

      <div className="card mb-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {([['Date', fmtDate(m.meetingDate)], ['Time', `${m.startTime}${m.endTime ? ` – ${m.endTime}` : ''}`], ['Mode', m.mode], ['Venue', m.venue], ['Organizer', m.organizer], ['VC link', m.vcLink ?? '—'], ['Created by', m.creator?.name ?? '—'], ['Multiple lists per employee', m.allowResubmission ? 'Allowed' : 'Not allowed']] as [string, string][]).map(([k, v]) => <div key={k}><div className="text-xs uppercase text-slate-500">{k}</div><div className="break-words">{v}</div></div>)}
        {m.purpose && <div className="sm:col-span-2 lg:col-span-3"><div className="text-xs uppercase text-slate-500">Purpose</div><div className="whitespace-pre-wrap">{m.purpose}</div></div>}
        {m.agenda && <div className="sm:col-span-2 lg:col-span-3"><div className="text-xs uppercase text-slate-500">Agenda</div><div className="whitespace-pre-wrap">{m.agenda}</div></div>}
        {m.instructions && <div className="sm:col-span-2 lg:col-span-3"><div className="text-xs uppercase text-slate-500">Instructions</div><div className="whitespace-pre-wrap">{m.instructions}</div></div>}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {([['Submitted lists', s.total - s.draft], ['Approved lists', s.approved], ['Pending', s.pending], ['Correction required', s.correction], ['Rejected', s.rejected], ['Approved attendees', s.approvedParticipants]] as [string, number][]).map(([k, v]) => <div key={k} className="card"><div className="text-xs uppercase text-slate-500">{k}</div><div className="mt-1 text-2xl font-semibold text-brand-dark">{v}</div></div>)}
      </div>

      {data.byDepartment.length > 0 && (
        <div className="mb-4"><h2 className="mb-2 text-sm font-semibold">Department-wise approved attendees</h2>
          <Table head={['Department', 'Approved lists', 'Approved attendees']}>{data.byDepartment.map((x) => <tr key={x.department}><td className="td">{x.department}</td><td className="td">{x.submissions}</td><td className="td">{x.approvedParticipants}</td></tr>)}</Table></div>
      )}

      <h2 className="mb-2 text-sm font-semibold">Employee submissions</h2>
      <Table head={['Submission', 'Employee', 'Department', 'Attendees', 'Submitted', 'Status']} empty={data.submissions.length === 0}>
        {data.submissions.map((x) => (
          <tr key={x.id}><td className="td"><Link className="text-brand underline" to={`/submissions/${x.id}`}>{x.code}</Link></td><td className="td">{x.employee.name}<div className="text-xs text-slate-500">{x.employee.employeeCode}</div></td><td className="td">{x.department}</td><td className="td">{x.participantCount}</td><td className="td">{fmtDate(x.submittedAt)}</td><td className="td"><Badge value={x.status} /></td></tr>
        ))}
      </Table>
    </>
  );
}
