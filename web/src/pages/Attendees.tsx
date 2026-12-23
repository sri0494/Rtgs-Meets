import { useState } from 'react';
import { Link } from 'react-router-dom';
import { qs, useFetch } from '../api';
import { useAuth } from '../auth';
import { Badge, fmtDate, PageTitle, Pager, Table } from '../ui';

interface Row { id: string; serialNo: number | null; name: string; designation: string | null; department: string | null; organization: string | null; mobile: string | null; email: string | null; attendanceCategory: string | null; meeting: { id: string; meetingCode: string; title: string | null; meetingDate: string | null }; submission: { id: string; code: string; status: string; submittedBy: string } | null }

export default function Attendees(): JSX.Element {
  const { isReviewer } = useAuth();
  const [f, setF] = useState({ name: '', department: '', designation: '', mobile: '', from: '', to: '', status: '' });
  const [applied, setApplied] = useState(f);
  const [page, setPage] = useState(1);
  const { data, loading } = useFetch<{ items: Row[]; total: number; pageSize: number }>(`/participants${qs({ ...applied, page })}`);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }): void => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <PageTitle actions={<button className="btn-ghost" onClick={() => window.print()}>Print</button>}>Attendee register</PageTitle>
      <form className="no-print mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied(f); }}>
        <input className="input" placeholder="Name" value={f.name} onChange={set('name')} />
        <input className="input" placeholder="Designation" value={f.designation} onChange={set('designation')} />
        <input className="input" placeholder="Department" value={f.department} onChange={set('department')} />
        <input className="input" placeholder="Mobile" value={f.mobile} onChange={set('mobile')} inputMode="tel" />
        <input className="input" type="date" value={f.from} onChange={set('from')} aria-label="Meeting date from" />
        <input className="input" type="date" value={f.to} onChange={set('to')} aria-label="Meeting date to" />
        {isReviewer && <select className="input" value={f.status} onChange={set('status')}><option value="">Approved only</option><option value="PENDING_VERIFICATION">Pending approval</option><option value="CORRECTION_REQUIRED">Correction required</option><option value="REJECTED">Rejected</option></select>}
        <button className="btn-primary w-full sm:w-auto">Search</button>
      </form>
      <Table head={['Meeting', 'Date', 'Name', 'Designation', 'Department', 'Organization', 'Mobile', 'Email', 'Category', 'Submission']} empty={!loading && data?.items.length === 0}>
        {data?.items.map((p) => (
          <tr key={p.id}>
            <td className="td"><Link className="text-brand underline" to={`/meetings/${p.meeting.id}`}>{p.meeting.meetingCode}</Link><div className="text-xs text-slate-500">{p.meeting.title}</div></td>
            <td className="td">{fmtDate(p.meeting.meetingDate)}</td><td className="td">{p.name}</td><td className="td">{p.designation}</td><td className="td">{p.department}</td><td className="td">{p.organization}</td>
            <td className="td">{p.mobile}</td><td className="td break-all">{p.email}</td><td className="td">{p.attendanceCategory}</td>
            <td className="td">{p.submission && <><Link className="text-brand underline" to={`/submissions/${p.submission.id}`}>{p.submission.code}</Link><div><Badge value={p.submission.status} /></div></>}</td>
          </tr>
        ))}
      </Table>
      {data && <Pager page={page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
    </>
  );
}
