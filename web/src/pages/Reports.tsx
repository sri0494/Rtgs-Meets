import { useState } from 'react';
<<<<<<< HEAD
import { download, qs } from '../api';
import { useAuth } from '../auth';
import { Alert, PageTitle } from '../ui';

const REPORTS: { path: string; title: string; admin?: boolean; extra?: Record<string, string> }[] = [
  { path: 'meetings.xlsx', title: '1 · Meeting summary' },
  { path: 'participants.xlsx', title: '2 · Detailed attendee register' },
  { path: 'submissions.xlsx', title: '3 · Employee submission report', admin: true },
  { path: 'departments.xlsx', title: '4 · Department-wise report', admin: true },
  { path: 'periodic.xlsx', title: '5a · Monthly meeting report', extra: { period: 'monthly' } },
  { path: 'periodic.xlsx', title: '5b · Daily meeting report', extra: { period: 'daily' } },
  { path: 'meetings.xlsx', title: '6 · Pending verification report', admin: true, extra: { status: 'PENDING_VERIFICATION' } },
  { path: 'employees.xlsx', title: '7 · Employee master register', admin: true },
];

export default function Reports(): JSX.Element {
  const { isReviewer } = useAuth();
  const [f, setF] = useState({ from: '', to: '', format: 'xlsx' });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function get(r: (typeof REPORTS)[number]): Promise<void> {
    setErr(null);
    setBusy(r.title);
    try { await download(`/reports/${r.path}${qs({ ...f, ...r.extra })}`); } catch (e) { setErr(e instanceof Error ? e.message : 'Download failed'); } finally { setBusy(null); }
=======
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
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  }
  return (
    <>
      <PageTitle>Reports &amp; Excel downloads</PageTitle>
<<<<<<< HEAD
      <div className="card mb-4 flex flex-wrap items-end gap-3">
        <label className="text-sm">From<input className="input" type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
        <label className="text-sm">To<input className="input" type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
        <label className="text-sm">Format<select className="input" value={f.format} onChange={(e) => setF({ ...f, format: e.target.value })}><option value="xlsx">Excel (.xlsx)</option><option value="csv">CSV</option></select></label>
      </div>
      <p className="mb-3 text-sm text-slate-600">Meeting and attendee reports include verified (approved) records only, unless you export the pending-verification report.</p>
      {err && <div className="mb-3"><Alert>{err}</Alert></div>}
      <div className="grid gap-3 md:grid-cols-2">
        {REPORTS.filter((r) => !r.admin || isReviewer).map((r) => (
          <div key={r.title} className="card flex items-center justify-between"><span className="text-sm font-medium">{r.title}</span><button className="btn-primary" disabled={busy !== null} onClick={() => void get(r)}>{busy === r.title ? '…' : 'Download'}</button></div>
=======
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
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
        ))}
      </div>
    </>
  );
}
