import { useState } from 'react';
import { download, qs, useFetch } from '../api';
import { useAuth } from '../auth';
import { Alert, PageTitle } from '../ui';

const REPORTS = [
  { path: 'meetings.xlsx', title: 'Meeting-wise consolidated report', note: 'Totals per meeting' },
  { path: 'participants.xlsx', title: 'Detailed attendee report', note: 'Every attendee with meeting and approval status' },
  { path: 'submissions.xlsx', title: 'Employee-wise submission report', note: 'One row per submitted list' },
  { path: 'departments.xlsx', title: 'Department-wise report', note: 'Attendee totals per department', admin: true },
  { path: 'employees.xlsx', title: 'Employee master register', note: 'All accounts', admin: true },
] as const;

export default function Reports(): JSX.Element {
  const { user } = useAuth();
  const admin = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';
  const meetings = useFetch<{ items: { id: string; meetingCode: string; title: string | null }[] }>('/meetings?pageSize=100');
  const [f, setF] = useState({ from: '', to: '', meetingId: '', status: '', format: 'xlsx' });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }): void => setF({ ...f, [k]: e.target.value });

  async function get(r: (typeof REPORTS)[number]): Promise<void> {
    setErr(null);
    setBusy(r.path);
    try { await download(`/reports/${r.path}${qs(f)}`); } catch (e) { setErr(e instanceof Error ? e.message : 'Download failed'); } finally { setBusy(null); }
  }
  return (
    <>
      <PageTitle>Reports &amp; Excel downloads</PageTitle>
      <div className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-sm">Meeting from<input className="input" type="date" value={f.from} onChange={set('from')} /></label>
        <label className="text-sm">Meeting to<input className="input" type="date" value={f.to} onChange={set('to')} /></label>
        <label className="text-sm">Meeting<select className="input" value={f.meetingId} onChange={set('meetingId')}><option value="">All meetings</option>{meetings.data?.items.map((m) => <option key={m.id} value={m.id}>{m.meetingCode} · {m.title}</option>)}</select></label>
        {admin && <label className="text-sm">Records<select className="input" value={f.status} onChange={set('status')}><option value="">Approved only (official)</option><option value="PENDING_VERIFICATION">Pending approval</option><option value="CORRECTION_REQUIRED">Correction required</option><option value="REJECTED">Rejected</option><option value="all">All statuses</option></select></label>}
        <label className="text-sm">Format<select className="input" value={f.format} onChange={set('format')}><option value="xlsx">Excel (.xlsx)</option><option value="csv">CSV</option></select></label>
      </div>
      <p className="mb-3 text-sm text-slate-600">Official reports contain approved records only. Administrators can export pending and rejected records separately with the filter above.</p>
      {err && <div className="mb-3"><Alert>{err}</Alert></div>}
      <div className="grid gap-3 md:grid-cols-2">
        {REPORTS.filter((r) => !('admin' in r && r.admin) || admin).map((r) => (
          <div key={r.path} className="card flex flex-wrap items-center justify-between gap-2"><div><div className="text-sm font-medium">{r.title}</div><div className="text-xs text-slate-500">{r.note}</div></div><button className="btn-primary w-full sm:w-auto" disabled={busy !== null} onClick={() => void get(r)}>{busy === r.path ? '…' : 'Download'}</button></div>
        ))}
      </div>
    </>
  );
}
