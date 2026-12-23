import { Link } from 'react-router-dom';
import { useFetch } from '../api';
import { useI18n } from '../i18n';
import { Badge, fmtDate, fmtDateTime, PageTitle } from '../ui';

interface Item { key: string; count: number }
interface Data {
<<<<<<< HEAD
  totals: { received: number; verified: number; pending: number; correctionRequired: number; rejected: number; duplicate: number; attendees: number; today: number; activeEmployees: number | null; authorizedToSubmit: number | null };
  byStatus: Item[]; byChannel: Item[]; byDepartment: Item[]; byEmployee: Item[]; monthly: Item[];
  recent: { id: string; code: string; status: string; createdAt: string; submittedBy: string; title: string | null }[];
  upcoming: { id: string; code: string; title: string | null; meetingDate: string | null; startTime: string | null; venue: string | null }[];
}

const Stat = ({ label, value }: { label: string; value: number | null }): JSX.Element | null =>
  value === null ? null : (
    <div className="card"><div className="text-xs uppercase text-slate-500">{label}</div><div className="mt-1 text-2xl font-semibold text-brand-dark">{value}</div></div>
  );
=======
  totals: { submissions: number; approved: number; pendingApproval: number; correctionRequired: number; rejected: number; drafts: number; approvedAttendees: number; today: number; openMeetings: number | null; activeEmployees: number | null; authorizedToSubmit: number | null };
  byStatus: Item[]; byDepartment: Item[]; byEmployee: Item[]; byMeetingStatus: Item[];
  recent: { id: string; code: string; status: string; createdAt: string; submittedBy: string; meeting: string | null }[];
  upcoming: { id: string; meetingCode: string; title: string | null; meetingDate: string | null; startTime: string | null; venue: string | null }[];
}

const Stat = ({ label, value }: { label: string; value: number | null }): JSX.Element | null =>
  value === null ? null : <div className="card"><div className="text-xs uppercase text-slate-500">{label}</div><div className="mt-1 text-2xl font-semibold text-brand-dark">{value}</div></div>;
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237

function Bars({ title, items }: { title: string; items: Item[] }): JSX.Element {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <div className="card">
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {items.length === 0 ? <p className="text-sm text-slate-500">No data yet.</p> : (
<<<<<<< HEAD
        <ul className="space-y-2">
          {items.map((i) => (
            <li key={i.key} className="text-xs">
              <div className="flex justify-between"><span className="truncate pr-2">{i.key.replace(/_/g, ' ')}</span><span className="font-semibold">{i.count}</span></div>
              <div className="h-2 rounded bg-slate-100"><div className="h-2 rounded bg-brand" style={{ width: `${(i.count / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
=======
        <ul className="space-y-2">{items.map((i) => (
          <li key={i.key} className="text-xs">
            <div className="flex justify-between gap-2"><span className="truncate">{i.key.replace(/_/g, ' ')}</span><span className="font-semibold">{i.count}</span></div>
            <div className="h-2 rounded bg-slate-100"><div className="h-2 rounded bg-brand" style={{ width: `${(i.count / max) * 100}%` }} /></div>
          </li>
        ))}</ul>
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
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
<<<<<<< HEAD
        <Stat label="Meetings received" value={x.received} /><Stat label={t('verified')} value={x.verified} />
        <Stat label={t('pendingVerification')} value={x.pending} /><Stat label="Correction required" value={x.correctionRequired} />
        <Stat label={t('rejected')} value={x.rejected} /><Stat label="Duplicates" value={x.duplicate} />
        <Stat label="Verified attendees" value={x.attendees} /><Stat label="Submissions today" value={x.today} />
        <Stat label="Active employees" value={x.activeEmployees} /><Stat label="Authorised to submit" value={x.authorizedToSubmit} />
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Bars title="Submission status" items={data.byStatus} /><Bars title="Invitation source" items={data.byChannel} />
        <Bars title="Meetings by month (verified)" items={data.monthly} />
=======
        <Stat label="Open meetings" value={x.openMeetings} /><Stat label="Submitted lists" value={x.submissions} /><Stat label="Approved lists" value={x.approved} />
        <Stat label="Pending approval" value={x.pendingApproval} /><Stat label="Correction required" value={x.correctionRequired} /><Stat label="Rejected" value={x.rejected} />
        <Stat label="My drafts" value={x.drafts} /><Stat label="Approved attendees" value={x.approvedAttendees} /><Stat label="Submissions today" value={x.today} />
        <Stat label="Active employees" value={x.activeEmployees} /><Stat label="Authorised to submit" value={x.authorizedToSubmit} />
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Bars title="Submission status" items={data.byStatus} />
        {data.byMeetingStatus.length > 0 && <Bars title="Meetings by status" items={data.byMeetingStatus} />}
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
        {data.byDepartment.length > 0 && <Bars title="Submissions by department" items={data.byDepartment} />}
        {data.byEmployee.length > 0 && <Bars title="Employee submission performance" items={data.byEmployee} />}
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="card">
          <h2 className="mb-2 text-sm font-semibold">Recent submissions</h2>
          <ul className="divide-y text-sm">
            {data.recent.map((r) => (
<<<<<<< HEAD
              <li key={r.id} className="flex items-center justify-between gap-2 py-2">
                <Link className="min-w-0 truncate text-brand underline" to={`/intakes/${r.id}`}>{r.code} · {r.title ?? 'Untitled'}</Link>
                <span className="flex shrink-0 items-center gap-2"><span className="hidden text-xs text-slate-500 md:inline">{r.submittedBy} · {fmtDateTime(r.createdAt)}</span><Badge value={r.status} /></span>
=======
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link className="min-w-0 truncate text-brand underline" to={`/submissions/${r.id}`}>{r.code} · {r.meeting ?? 'Untitled'}</Link>
                <span className="flex shrink-0 items-center gap-2"><span className="text-xs text-slate-500">{r.submittedBy} · {fmtDateTime(r.createdAt)}</span><Badge value={r.status} /></span>
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
              </li>
            ))}
            {data.recent.length === 0 && <li className="py-2 text-slate-500">Nothing yet.</li>}
          </ul>
        </div>
        <div className="card">
<<<<<<< HEAD
          <h2 className="mb-2 text-sm font-semibold">Upcoming meetings</h2>
          <ul className="divide-y text-sm">
            {data.upcoming.map((m) => (
              <li key={m.id} className="py-2"><Link className="text-brand underline" to={`/meetings/${m.id}`}>{m.title ?? m.code}</Link><div className="text-xs text-slate-500">{fmtDate(m.meetingDate)} {m.startTime ?? ''} · {m.venue ?? '—'}</div></li>
            ))}
            {data.upcoming.length === 0 && <li className="py-2 text-slate-500">No upcoming verified meetings.</li>}
=======
          <h2 className="mb-2 text-sm font-semibold">Upcoming meetings open for submissions</h2>
          <ul className="divide-y text-sm">
            {data.upcoming.map((m) => <li key={m.id} className="py-2"><Link className="text-brand underline" to={`/meetings/${m.id}`}>{m.meetingCode} · {m.title}</Link><div className="text-xs text-slate-500">{fmtDate(m.meetingDate)} {m.startTime ?? ''} · {m.venue ?? '—'}</div></li>)}
            {data.upcoming.length === 0 && <li className="py-2 text-slate-500">No upcoming open meetings.</li>}
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
          </ul>
        </div>
      </div>
    </>
  );
}
