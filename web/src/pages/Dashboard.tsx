import { Link } from 'react-router-dom';
import { useFetch } from '../api';
import { useI18n } from '../i18n';
import { Badge, fmtDate, fmtDateTime, PageTitle } from '../ui';

interface Item { key: string; count: number }
interface Data {
  totals: { received: number; verified: number; pending: number; correctionRequired: number; rejected: number; duplicate: number; attendees: number; today: number; activeEmployees: number | null; authorizedToSubmit: number | null };
  byStatus: Item[]; byChannel: Item[]; byDepartment: Item[]; byEmployee: Item[]; monthly: Item[];
  recent: { id: string; code: string; status: string; createdAt: string; submittedBy: string; title: string | null }[];
  upcoming: { id: string; code: string; title: string | null; meetingDate: string | null; startTime: string | null; venue: string | null }[];
}

const Stat = ({ label, value }: { label: string; value: number | null }): JSX.Element | null =>
  value === null ? null : (
    <div className="card"><div className="text-xs uppercase text-slate-500">{label}</div><div className="mt-1 text-2xl font-semibold text-brand-dark">{value}</div></div>
  );

function Bars({ title, items }: { title: string; items: Item[] }): JSX.Element {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <div className="card">
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {items.length === 0 ? <p className="text-sm text-slate-500">No data yet.</p> : (
        <ul className="space-y-2">
          {items.map((i) => (
            <li key={i.key} className="text-xs">
              <div className="flex justify-between"><span className="truncate pr-2">{i.key.replace(/_/g, ' ')}</span><span className="font-semibold">{i.count}</span></div>
              <div className="h-2 rounded bg-slate-100"><div className="h-2 rounded bg-brand" style={{ width: `${(i.count / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Dashboard(): JSX.Element {
  const { t } = useI18n();
  const { data, error, loading } = useFetch<Data>('/dashboard');
  if (loading) return <p>{t('loading')}</p>;
  if (error || !data) return <p className="text-red-700">{error}</p>;
  const x = data.totals;
  return (
    <>
      <PageTitle>{t('dashboard')}</PageTitle>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
        <Stat label="Meetings received" value={x.received} /><Stat label={t('verified')} value={x.verified} />
        <Stat label={t('pendingVerification')} value={x.pending} /><Stat label="Correction required" value={x.correctionRequired} />
        <Stat label={t('rejected')} value={x.rejected} /><Stat label="Duplicates" value={x.duplicate} />
        <Stat label="Verified attendees" value={x.attendees} /><Stat label="Submissions today" value={x.today} />
        <Stat label="Active employees" value={x.activeEmployees} /><Stat label="Authorised to submit" value={x.authorizedToSubmit} />
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Bars title="Submission status" items={data.byStatus} /><Bars title="Invitation source" items={data.byChannel} />
        <Bars title="Meetings by month (verified)" items={data.monthly} />
        {data.byDepartment.length > 0 && <Bars title="Submissions by department" items={data.byDepartment} />}
        {data.byEmployee.length > 0 && <Bars title="Employee submission performance" items={data.byEmployee} />}
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="card">
          <h2 className="mb-2 text-sm font-semibold">Recent submissions</h2>
          <ul className="divide-y text-sm">
            {data.recent.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 py-2">
                <Link className="min-w-0 truncate text-brand underline" to={`/intakes/${r.id}`}>{r.code} · {r.title ?? 'Untitled'}</Link>
                <span className="flex shrink-0 items-center gap-2"><span className="hidden text-xs text-slate-500 md:inline">{r.submittedBy} · {fmtDateTime(r.createdAt)}</span><Badge value={r.status} /></span>
              </li>
            ))}
            {data.recent.length === 0 && <li className="py-2 text-slate-500">Nothing yet.</li>}
          </ul>
        </div>
        <div className="card">
          <h2 className="mb-2 text-sm font-semibold">Upcoming meetings</h2>
          <ul className="divide-y text-sm">
            {data.upcoming.map((m) => (
              <li key={m.id} className="py-2"><Link className="text-brand underline" to={`/meetings/${m.id}`}>{m.title ?? m.code}</Link><div className="text-xs text-slate-500">{fmtDate(m.meetingDate)} {m.startTime ?? ''} · {m.venue ?? '—'}</div></li>
            ))}
            {data.upcoming.length === 0 && <li className="py-2 text-slate-500">No upcoming verified meetings.</li>}
          </ul>
        </div>
      </div>
    </>
  );
}
