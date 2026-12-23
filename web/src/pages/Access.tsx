import { useEffect, useState } from 'react';
import { api, ApiError, qs, useFetch } from '../api';
import { useAuth } from '../auth';
import { Alert, Field, PageTitle } from '../ui';

interface Emp { id: string; name: string; employeeCode: string }
interface Perm { key: string; label: { en: string } }
interface Explicit { permission: string; allowed: boolean; startsAt: string | null; expiresAt: string | null }
interface Detail { employee: { id: string; name: string; loginEnabled: boolean }; explicit: Explicit[]; effective: Record<string, boolean> }
type Mode = 'inherit' | 'allow' | 'deny';
interface Row { mode: Mode; startsAt: string; expiresAt: string }

const local = (iso: string | null): string => (iso ? new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '');
const toIso = (v: string): string | null => (v ? new Date(v).toISOString() : null);

function History({ employeeId }: { employeeId: string }): JSX.Element {
  const { data } = useFetch<{ items: { id: string; actorName: string; createdAt: string; changes: unknown }[] }>(`/permissions/audit${qs({ employeeId, limit: 10 })}`);
  return (
    <div className="card"><h2 className="mb-2 text-sm font-semibold">Permission change history</h2>
      <ul className="space-y-1 text-xs text-slate-600">{data?.items.map((h) => <li key={h.id}>{new Date(h.createdAt).toLocaleString('en-IN')} · {h.actorName}</li>)}{data?.items.length === 0 && <li>No changes recorded.</li>}</ul>
    </div>
  );
}

export default function Access(): JSX.Element {
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const [empId, setEmpId] = useState('');
<<<<<<< HEAD
  const list = useFetch<{ items: Emp[] }>(`/employees${qs({ q, pageSize: 20, role: 'EMPLOYEE' })}`);
=======
  const list = useFetch<{ items: Emp[] }>(`/employees${qs({ q, pageSize: 20 })}`);
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  const perms = useFetch<{ permissions: Perm[] }>('/permissions');
  const detail = useFetch<Detail>(empId ? `/employees/${empId}/permissions` : null);
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [login, setLogin] = useState(true);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!detail.data) return;
    const next: Record<string, Row> = {};
    for (const p of perms.data?.permissions ?? []) {
      const e = detail.data.explicit.find((x) => x.permission === p.key);
      next[p.key] = { mode: e ? (e.allowed ? 'allow' : 'deny') : 'inherit', startsAt: local(e?.startsAt ?? null), expiresAt: local(e?.expiresAt ?? null) };
    }
    setRows(next);
    setLogin(detail.data.employee.loginEnabled);
  }, [detail.data, perms.data]);

  async function save(): Promise<void> {
    try {
      const grants = Object.entries(rows).filter(([, r]) => r.mode !== 'inherit').map(([permission, r]) => ({ permission, allowed: r.mode === 'allow', startsAt: toIso(r.startsAt), expiresAt: toIso(r.expiresAt) }));
      await api(`/employees/${empId}/permissions`, { method: 'PUT', json: { grants, loginEnabled: login } });
      setMsg({ kind: 'ok', text: 'Access updated. Changes take effect immediately.' });
      detail.reload();
    } catch (e) { setMsg({ kind: 'error', text: e instanceof ApiError ? e.message : 'Failed' }); }
  }

  const [dept, setDept] = useState('');
  const [deptPerms, setDeptPerms] = useState<string[]>([]);
  const depts = useFetch<{ items: { id: string; name: string }[] }>(user?.role === 'SUPER_ADMIN' ? '/departments' : null);
  async function applyDept(allowed: boolean): Promise<void> {
    try {
      await api('/permissions/bulk-assign', { json: { departmentId: dept, grants: deptPerms.map((permission) => ({ permission, allowed })) } });
      setMsg({ kind: 'ok', text: `Department access ${allowed ? 'enabled' : 'disabled'} for ${deptPerms.length} permission(s).` });
    } catch (e) { setMsg({ kind: 'error', text: e instanceof ApiError ? e.message : 'Failed' }); }
  }

  return (
    <>
      <PageTitle>Submission access control</PageTitle>
      {msg && <div className="mb-3"><Alert kind={msg.kind}>{msg.text}</Alert></div>}
      <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
        <div className="card space-y-2">
          <input className="input" placeholder="Find employee…" value={q} onChange={(e) => setQ(e.target.value)} />
          <ul className="max-h-96 overflow-auto text-sm">
            {list.data?.items.map((e) => <li key={e.id}><button className={`w-full rounded px-2 py-1 text-left ${e.id === empId ? 'bg-brand-light font-semibold' : 'hover:bg-slate-100'}`} onClick={() => { setEmpId(e.id); setMsg(null); }}>{e.name} <span className="text-xs text-slate-500">{e.employeeCode}</span></button></li>)}
          </ul>
        </div>
        <div className="space-y-4">
          {!empId ? <Alert kind="info">Select an employee. Access is denied unless explicitly granted here or at department level.</Alert> : (
            <>
              <div className="card space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{detail.data?.employee.name}</h2>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={login} onChange={(e) => setLogin(e.target.checked)} />Login access enabled</label></div>
                <div className="overflow-x-auto"><table className="min-w-full text-sm">
                  <thead><tr><th className="th">Permission</th><th className="th">Setting</th><th className="th">Starts</th><th className="th">Expires</th><th className="th">Effective now</th></tr></thead>
                  <tbody>{perms.data?.permissions.map((p) => {
                    const r = rows[p.key] ?? { mode: 'inherit', startsAt: '', expiresAt: '' };
                    const upd = (patch: Partial<Row>): void => setRows({ ...rows, [p.key]: { ...r, ...patch } });
                    return (
                      <tr key={p.key} className="border-t">
                        <td className="td">{p.label.en}</td>
                        <td className="td"><select className="input" value={r.mode} onChange={(e) => upd({ mode: e.target.value as Mode })}><option value="inherit">Inherit (department / deny)</option><option value="allow">Allow</option><option value="deny">Deny</option></select></td>
                        <td className="td"><input className="input" type="datetime-local" disabled={r.mode === 'inherit'} value={r.startsAt} onChange={(e) => upd({ startsAt: e.target.value })} /></td>
                        <td className="td"><input className="input" type="datetime-local" disabled={r.mode === 'inherit'} value={r.expiresAt} onChange={(e) => upd({ expiresAt: e.target.value })} /></td>
                        <td className="td">{detail.data?.effective[p.key] ? '✅ Allowed' : '⛔ Denied'}</td>
                      </tr>
                    );
                  })}</tbody></table></div>
                <button className="btn-primary" onClick={() => void save()}>Save access</button>
              </div>
              <History employeeId={empId} />
            </>
          )}
          {user?.role === 'SUPER_ADMIN' && (
            <div className="card space-y-3"><h2 className="font-semibold">Department-wide access</h2>
              <Field label="Department"><select className="input max-w-sm" value={dept} onChange={(e) => setDept(e.target.value)}><option value="">Select…</option>{depts.data?.items.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
              <div className="grid gap-1 sm:grid-cols-2">{perms.data?.permissions.map((p) => <label key={p.key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={deptPerms.includes(p.key)} onChange={(e) => setDeptPerms(e.target.checked ? [...deptPerms, p.key] : deptPerms.filter((x) => x !== p.key))} />{p.label.en}</label>)}</div>
              <div className="flex gap-2"><button className="btn-primary" disabled={!dept || deptPerms.length === 0} onClick={() => void applyDept(true)}>Enable for department</button><button className="btn-danger" disabled={!dept || deptPerms.length === 0} onClick={() => void applyDept(false)}>Disable for department</button></div>
              <p className="text-xs text-slate-500">An individual Allow/Deny always overrides the department setting.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
