import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { qs, useFetch } from '../api';
import { Badge, fmtDateTime, PageTitle, Pager, Table } from '../ui';

interface Row { id: string; code: string; status: string; channel: string; createdAt: string; fileName: string | null; extractionError: string | null; submittedBy: { name: string; employeeCode: string }; meeting: { title: string | null } | null }
const STATUSES = ['', 'SUBMITTED', 'PROCESSING', 'PENDING_VERIFICATION', 'CORRECTION_REQUIRED', 'APPROVED', 'REJECTED', 'DUPLICATE'];

export default function Intakes(): JSX.Element {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const [page, setPage] = useState(1);
  const { data, loading, error } = useFetch<{ items: Row[]; total: number; pageSize: number }>(`/intake${qs({ status, page })}`);
  return (
    <>
      <PageTitle actions={
        <select className="input" value={status} onChange={(e) => { setPage(1); setParams(e.target.value ? { status: e.target.value } : {}); }}>
          {STATUSES.map((s) => <option key={s} value={s}>{s ? s.replace(/_/g, ' ') : 'All statuses'}</option>)}
        </select>
      }>Submissions</PageTitle>
      {error && <p className="text-red-700">{error}</p>}
      <Table head={['ID', 'Meeting', 'Source', 'Submitted by', 'When', 'Status']} empty={!loading && data?.items.length === 0}>
        {data?.items.map((r) => (
          <tr key={r.id} className="hover:bg-slate-50">
            <td className="td"><Link className="text-brand underline" to={`/intakes/${r.id}`}>{r.code}</Link></td>
            <td className="td">{r.meeting?.title ?? r.fileName ?? '—'}{r.extractionError && <div className="text-xs text-red-700">{r.extractionError}</div>}</td>
            <td className="td">{r.channel.replace('_', ' ')}</td>
            <td className="td">{r.submittedBy.name}<div className="text-xs text-slate-500">{r.submittedBy.employeeCode}</div></td>
            <td className="td">{fmtDateTime(r.createdAt)}</td>
            <td className="td"><Badge value={r.status} /></td>
          </tr>
        ))}
      </Table>
      {data && <Pager page={page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
    </>
  );
}
