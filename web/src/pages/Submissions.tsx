import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { qs, useFetch } from '../api';
import { useAuth } from '../auth';
import { Badge, fmtDateTime, PageTitle, Pager, Table } from '../ui';

interface Row { id: string; code: string; status: string; createdAt: string; submittedAt: string | null; extractionError: string | null; department: string; participantCount: number; submittedBy: { name: string; employeeCode: string }; meeting: { id: string; meetingCode: string; title: string | null } | null }
const STATUSES = ['', 'DRAFT', 'PROCESSING', 'PENDING_VERIFICATION', 'CORRECTION_REQUIRED', 'APPROVED', 'REJECTED'];
const LABEL: Record<string, string> = { PENDING_VERIFICATION: 'PENDING MANAGER APPROVAL' };

export default function Submissions(): JSX.Element {
  const { isReviewer } = useAuth();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const meetingId = params.get('meetingId') ?? '';
  const [page, setPage] = useState(1);
  const { data, loading, error } = useFetch<{ items: Row[]; total: number; pageSize: number }>(`/intake${qs({ status, meetingId, page })}`);
  const set = (k: string, v: string): void => { setPage(1); const n = new URLSearchParams(params); if (v) n.set(k, v); else n.delete(k); setParams(n); };
  return (
    <>
      <PageTitle actions={
        <select className="input" value={status} onChange={(e) => set('status', e.target.value)} aria-label="Filter by status">
          {STATUSES.map((s) => <option key={s} value={s}>{s ? (LABEL[s] ?? s).replace(/_/g, ' ') : 'All statuses'}</option>)}
        </select>
      }>{isReviewer ? 'Submissions' : 'My submissions'}</PageTitle>
      {error && <p className="text-red-700">{error}</p>}
      <Table head={['Submission', 'Meeting', ...(isReviewer ? ['Submitted by'] : []), 'Attendees', 'Date', 'Status']} empty={!loading && data?.items.length === 0}>
        {data?.items.map((r) => (
          <tr key={r.id} className="hover:bg-slate-50">
            <td className="td"><Link className="text-brand underline" to={`/submissions/${r.id}`}>{r.code}</Link></td>
            <td className="td">{r.meeting ? `${r.meeting.meetingCode} · ${r.meeting.title ?? ''}` : '—'}{r.extractionError && <div className="text-xs text-red-700">{r.extractionError}</div>}</td>
            {isReviewer && <td className="td">{r.submittedBy.name}<div className="text-xs text-slate-500">{r.department}</div></td>}
            <td className="td">{r.participantCount}</td>
            <td className="td">{fmtDateTime(r.submittedAt ?? r.createdAt)}</td>
            <td className="td"><Badge value={r.status} /></td>
          </tr>
        ))}
      </Table>
      {data && <Pager page={page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
    </>
  );
}
