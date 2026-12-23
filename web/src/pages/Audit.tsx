import { useState } from 'react';
import { qs, useFetch } from '../api';
import { fmtDateTime, PageTitle, Table } from '../ui';

interface Row { id: string; actorName: string; action: string; entity: string; entityId: string | null; ip: string | null; createdAt: string; changes: unknown }

export default function Audit(): JSX.Element {
  const [action, setAction] = useState('');
  const [cursor, setCursor] = useState<string[]>([]);
  const cur = cursor[cursor.length - 1];
  const { data } = useFetch<{ items: Row[]; nextCursor: string | null }>(`/audit-logs${qs({ action, cursor: cur, limit: 50 })}`);
  return (
    <>
      <PageTitle>Audit logs</PageTitle>
      <input className="input mb-3 max-w-xs" placeholder="Filter by action, e.g. LOGIN" value={action} onChange={(e) => { setCursor([]); setAction(e.target.value.toUpperCase()); }} />
      <Table head={['When (IST)', 'User', 'Action', 'Record', 'IP', 'Details']} empty={data?.items.length === 0}>
        {data?.items.map((r) => (
          <tr key={r.id}><td className="td whitespace-nowrap">{fmtDateTime(r.createdAt)}</td><td className="td">{r.actorName}</td><td className="td">{r.action}</td><td className="td">{r.entity}<div className="text-xs text-slate-500">{r.entityId}</div></td><td className="td">{r.ip}</td>
            <td className="td max-w-md"><code className="block max-h-16 overflow-auto text-xs">{r.changes ? JSON.stringify(r.changes) : ''}</code></td></tr>
        ))}
      </Table>
      <div className="flex gap-2 py-3"><button className="btn-ghost" disabled={cursor.length === 0} onClick={() => setCursor(cursor.slice(0, -1))}>‹ Newer</button><button className="btn-ghost" disabled={!data?.nextCursor} onClick={() => data?.nextCursor && setCursor([...cursor, data.nextCursor])}>Older ›</button></div>
    </>
  );
}
