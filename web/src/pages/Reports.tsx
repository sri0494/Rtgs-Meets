import { useState } from 'react';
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
  }
  return (
    <>
      <PageTitle>Reports &amp; Excel downloads</PageTitle>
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
        ))}
      </div>
    </>
  );
}
