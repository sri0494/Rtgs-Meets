import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, ApiError, download, qs, useFetch } from '../api';
import { useAuth } from '../auth';
import { Alert, Badge, Field, fmtDateTime, PageTitle, Pager, Table } from '../ui';

<<<<<<< HEAD
interface Emp { id: string; employeeCode: string; name: string; designation: string; email: string; mobile: string | null; role: string; status: string; loginEnabled: boolean; lastLoginAt: string | null; department: { name: string }; _count: { submissions: number } }
interface Dept { id: string; name: string }
interface Perm { key: string; label: { en: string } }
interface ImportRow { rowNumber: number; values: Record<string, string>; errors: string[]; record: unknown }
interface ImportRes { batchId?: string; total: number; valid: number; invalid: number; imported: number; rows: ImportRow[] }
=======
interface Emp { section: string | null; username: string; departmentId: string; reportsToId: string | null; reportsTo: { id: string; name: string } | null; id: string; employeeCode: string; name: string; designation: string; email: string; mobile: string | null; role: string; status: string; loginEnabled: boolean; lastLoginAt: string | null; department: { name: string }; _count: { submissions: number } }
interface Dept { id: string; name: string }
interface Perm { key: string; label: { en: string } }
interface ImportRow { rowNumber: number; values: Record<string, string>; errors: string[]; record: unknown }
interface ImportRes { emailFailures?: number; batchId?: string; total: number; valid: number; invalid: number; imported: number; rows: ImportRow[] }
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237

function List(): JSX.Element {
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState('');
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState<string | null>(null);
<<<<<<< HEAD
=======
  const [editing, setEditing] = useState<Emp | null>(null);
  const { user } = useAuth();
  const canManage = (e: Emp): boolean => user?.role === 'SUPER_ADMIN' || e.role === 'EMPLOYEE' || e.role === 'MANAGER';
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  const { data, reload, error } = useFetch<{ items: Emp[]; total: number; pageSize: number }>(`/employees${qs({ q: applied, page })}`);

  async function act(label: string, fn: () => Promise<unknown>): Promise<void> {
    try { await fn(); setMsg(label); reload(); } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Failed'); }
  }
  return (
    <>
      <form className="mb-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied(q); }}>
        <input className="input max-w-sm" placeholder="Search name, ID or email" value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn-primary">Search</button>
      </form>
      {msg && <div className="mb-3"><Alert kind="info">{msg}</Alert></div>}{error && <Alert>{error}</Alert>}
<<<<<<< HEAD
=======
      {editing && <Edit key={editing.id} emp={editing} onClose={() => setEditing(null)} onSaved={(text) => { setEditing(null); setMsg(text); reload(); }} />}
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
      <Table head={['ID', 'Name', 'Department', 'Role', 'Status', 'Last login', 'Submissions', 'Actions']} empty={data?.items.length === 0}>
        {data?.items.map((e) => (
          <tr key={e.id}>
            <td className="td">{e.employeeCode}</td><td className="td">{e.name}<div className="text-xs text-slate-500">{e.designation} · {e.email}</div></td>
            <td className="td">{e.department.name}</td><td className="td">{e.role}</td>
            <td className="td"><Badge value={e.status} />{!e.loginEnabled && <div className="text-xs text-red-700">login disabled</div>}</td>
            <td className="td">{fmtDateTime(e.lastLoginAt)}</td><td className="td">{e._count.submissions}</td>
            <td className="td space-x-1 whitespace-nowrap">
<<<<<<< HEAD
=======
              {canManage(e) && <button className="btn-ghost" onClick={() => { setMsg(null); setEditing(e); window.scrollTo({ top: 0 }); }}>Edit</button>}
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
              {e.status === 'INACTIVE'
                ? <button className="btn-ghost" onClick={() => void act('Activated', () => api(`/employees/${e.id}/status`, { method: 'PATCH', json: { status: 'ACTIVE' } }))}>Activate</button>
                : <button className="btn-ghost" onClick={() => { if (window.confirm(`Deactivate ${e.name}? They will be signed out immediately.`)) void act('Deactivated', () => api(`/employees/${e.id}/status`, { method: 'PATCH', json: { status: 'INACTIVE' } })); }}>Deactivate</button>}
              {e.status === 'PENDING_ACTIVATION'
                ? <button className="btn-ghost" onClick={() => void act('Activation link sent', () => api(`/employees/${e.id}/resend-activation`, { method: 'POST' }))}>Resend link</button>
                : <button className="btn-ghost" onClick={() => void act('Reset link sent', () => api(`/employees/${e.id}/reset-password`, { method: 'POST' }))}>Reset password</button>}
<<<<<<< HEAD
=======
              {canManage(e) && e.role !== 'SUPER_ADMIN' && <button className="btn-ghost text-red-700" onClick={() => { if (window.confirm(`Permanently delete ${e.name} (${e.employeeCode})? This cannot be undone.`)) void act('Employee deleted', () => api(`/employees/${e.id}`, { method: 'DELETE' })); }}>Delete</button>}
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
            </td>
          </tr>
        ))}
      </Table>
      {data && <Pager page={page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
    </>
  );
}

<<<<<<< HEAD
=======
function Edit({ emp, onClose, onSaved }: { emp: Emp; onClose: () => void; onSaved: (text: string) => void }): JSX.Element {
  const { user } = useAuth();
  const depts = useFetch<{ items: Dept[] }>('/departments');
  const managers = useFetch<{ items: Emp[] }>('/employees?role=MANAGER&pageSize=100');
  const initial = { employeeCode: emp.employeeCode, name: emp.name, designation: emp.designation, departmentId: emp.departmentId, section: emp.section ?? '', email: emp.email, mobile: emp.mobile ?? '', username: emp.username, role: emp.role, reportsToId: emp.reportsToId ?? '' };
  const [f, setF] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }): void => setF({ ...f, [k]: e.target.value });
  const options = (managers.data?.items ?? []).filter((m) => m.id !== emp.id);
  if (emp.reportsTo && !options.some((m) => m.id === emp.reportsToId)) options.push(emp.reportsTo as Emp);

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    // Send only what changed, so an Admin is not refused for an untouched role.
    const patch: Record<string, string | null> = {};
    for (const k of Object.keys(f) as (keyof typeof f)[]) {
      if (f[k] === initial[k]) continue;
      patch[k] = f[k] === '' && (k === 'section' || k === 'mobile' || k === 'reportsToId') ? null : f[k];
    }
    if (Object.keys(patch).length === 0) { onClose(); return; }
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ email?: { sent: boolean; error?: string } }>(`/employees/${emp.id}`, { method: 'PUT', json: patch });
      onSaved(r.email && !r.email.sent ? `Saved, but the activation email was not sent: ${r.email.error ?? 'unknown error'}` : 'Employee updated');
    } catch (x) { setErr(x instanceof ApiError ? x.message : 'Failed'); setBusy(false); }
  }
  return (
    <form onSubmit={(e) => void submit(e)} className="card mb-4 max-w-3xl space-y-3">
      <h2 className="font-semibold">Edit {emp.name}</h2>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Employee ID"><input className="input" value={f.employeeCode} onChange={set('employeeCode')} required /></Field>
        <Field label="Employee name"><input className="input" value={f.name} onChange={set('name')} required /></Field>
        <Field label="Designation"><input className="input" value={f.designation} onChange={set('designation')} required /></Field>
        <Field label="Department"><select className="input" value={f.departmentId} onChange={set('departmentId')} required>{depts.data?.items.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
        <Field label="Section / division"><input className="input" value={f.section} onChange={set('section')} /></Field>
        <Field label="Official email"><input className="input" type="email" value={f.email} onChange={set('email')} required /></Field>
        <Field label="Mobile"><input className="input" value={f.mobile} onChange={set('mobile')} inputMode="tel" /></Field>
        <Field label="Username"><input className="input" value={f.username} onChange={set('username')} required /></Field>
        {user?.role === 'SUPER_ADMIN' && emp.role !== 'SUPER_ADMIN' && <Field label="Role"><select className="input" value={f.role} onChange={set('role')}><option value="EMPLOYEE">Employee</option><option value="MANAGER">Manager</option><option value="ADMIN">Admin</option></select></Field>}
        <Field label="Reporting manager"><select className="input" value={f.reportsToId} onChange={set('reportsToId')}><option value="">None</option>{options.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
      </div>
      {err && <Alert>{err}</Alert>}
      <div className="flex gap-2"><button className="btn-primary" disabled={busy}>Save changes</button><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button></div>
    </form>
  );
}

>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
function Add(): JSX.Element {
  const { user } = useAuth();
  const depts = useFetch<{ items: Dept[] }>('/departments');
  const perms = useFetch<{ permissions: Perm[] }>('/permissions');
<<<<<<< HEAD
  const admins = useFetch<{ items: Emp[] }>(user?.role === 'SUPER_ADMIN' ? '/employees?role=ADMIN&pageSize=100' : null);
=======
  const admins = useFetch<{ items: Emp[] }>('/employees?role=MANAGER&pageSize=100');
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  const [f, setF] = useState({ employeeCode: '', name: '', designation: '', departmentId: '', section: '', email: '', mobile: '', username: '', role: 'EMPLOYEE', reportsToId: '' });
  const [sel, setSel] = useState<string[]>([]);
  const [res, setRes] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    try {
      const json = { ...f, section: f.section || undefined, mobile: f.mobile || undefined, username: f.username || undefined, reportsToId: f.reportsToId || null, permissions: sel };
<<<<<<< HEAD
      await api('/employees', { json });
      setRes({ kind: 'ok', text: 'Employee created. An activation link has been emailed.' });
=======
      const r = await api<{ email?: { sent: boolean; error?: string } }>('/employees', { json });
      setRes(r.email?.sent ? { kind: 'ok', text: 'Employee created. An activation link has been emailed.' } : { kind: 'error', text: `Employee created, but the activation email was NOT sent: ${r.email?.error ?? 'unknown error'} Use "Resend link" once email is working.` });
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
      setF({ ...f, employeeCode: '', name: '', designation: '', section: '', email: '', mobile: '', username: '' });
      setSel([]);
    } catch (x) { setRes({ kind: 'error', text: x instanceof ApiError ? x.message : 'Failed' }); }
  }
  const set = (k: keyof typeof f) => (e: { target: { value: string } }): void => setF({ ...f, [k]: e.target.value });
  return (
    <form onSubmit={(e) => void submit(e)} className="card max-w-3xl space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Employee ID"><input className="input" value={f.employeeCode} onChange={set('employeeCode')} required /></Field>
        <Field label="Employee name"><input className="input" value={f.name} onChange={set('name')} required /></Field>
        <Field label="Designation"><input className="input" value={f.designation} onChange={set('designation')} required /></Field>
        <Field label="Department"><select className="input" value={f.departmentId} onChange={set('departmentId')} required><option value="">Select…</option>{depts.data?.items.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
        <Field label="Section / division"><input className="input" value={f.section} onChange={set('section')} /></Field>
        <Field label="Official email"><input className="input" type="email" value={f.email} onChange={set('email')} required /></Field>
        <Field label="Mobile"><input className="input" value={f.mobile} onChange={set('mobile')} inputMode="tel" /></Field>
        <Field label="Username" hint="Defaults to the email address."><input className="input" value={f.username} onChange={set('username')} /></Field>
<<<<<<< HEAD
        {user?.role === 'SUPER_ADMIN' && (
          <>
            <Field label="Role"><select className="input" value={f.role} onChange={set('role')}><option>EMPLOYEE</option><option>ADMIN</option></select></Field>
            <Field label="Reporting administrator"><select className="input" value={f.reportsToId} onChange={set('reportsToId')}><option value="">None</option>{admins.data?.items.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
          </>
        )}
=======
        <Field label="Role"><select className="input" value={f.role} onChange={set('role')}><option value="EMPLOYEE">Employee</option><option value="MANAGER">Manager</option>{user?.role === 'SUPER_ADMIN' && <option value="ADMIN">Admin</option>}</select></Field>
        <Field label="Reporting manager"><select className="input" value={f.reportsToId} onChange={set('reportsToId')}><option value="">None</option>{admins.data?.items.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
      </div>
      <fieldset><legend className="mb-1 text-sm font-medium">Initial permissions (optional)</legend>
        <div className="grid gap-1 sm:grid-cols-2">{perms.data?.permissions.map((p) => <label key={p.key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sel.includes(p.key)} onChange={(e) => setSel(e.target.checked ? [...sel, p.key] : sel.filter((x) => x !== p.key))} />{p.label.en}</label>)}</div>
      </fieldset>
      {res && <Alert kind={res.kind}>{res.text}</Alert>}
      <button className="btn-primary">Create employee &amp; send activation link</button>
    </form>
  );
}

function Import(): JSX.Element {
  const [file, setFile] = useState<File | null>(null);
  const [prev, setPrev] = useState<ImportRes | null>(null);
  const [done, setDone] = useState<ImportRes | null>(null);
  const [partial, setPartial] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function run(mode: 'preview' | 'commit'): Promise<void> {
    if (!file) return;
    setErr(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const r = await api<ImportRes>(`/employees/import${qs({ mode, allowPartial: partial ? 'true' : 'false' })}`, { form });
      if (mode === 'preview') { setPrev(r); setDone(null); } else { setDone(r); setPrev(null); }
    } catch (x) { setErr(x instanceof ApiError ? x.message : 'Failed'); }
  }
  const view = done ?? prev;
  return (
    <div className="space-y-3">
      <div className="card max-w-3xl space-y-3">
        <button className="btn-ghost" onClick={() => void download('/employees/import-template')}>Download template (.xlsx)</button>
        <input className="input" type="file" accept=".xlsx,.csv" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPrev(null); setDone(null); }} />
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-primary" disabled={!file} onClick={() => void run('preview')}>Preview &amp; validate</button>
          {prev && prev.valid > 0 && (
            <>
              {prev.invalid > 0 && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={partial} onChange={(e) => setPartial(e.target.checked)} />Import only the {prev.valid} valid rows</label>}
              <button className="btn-primary" disabled={prev.invalid > 0 && !partial} onClick={() => void run('commit')}>Import {prev.valid} employee(s)</button>
            </>
          )}
        </div>
        <p className="text-xs text-slate-500">No passwords are set: every imported employee receives an activation link by email.</p>
        {err && <Alert>{err}</Alert>}
      </div>
      {view && (
        <>
<<<<<<< HEAD
          <Alert kind={view.invalid ? 'info' : 'ok'}>{done ? `Imported ${done.imported} of ${done.total} rows. ` : ''}Total {view.total} · Valid {view.valid} · Invalid {view.invalid}
=======
          <Alert kind={view.invalid ? 'info' : 'ok'}>{done ? `Imported ${done.imported} of ${done.total} rows. ${done.emailFailures ? `${done.emailFailures} activation email(s) could not be sent; use Resend link. ` : ''}` : ''}Total {view.total} · Valid {view.valid} · Invalid {view.invalid}
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
            {done?.batchId && done.invalid > 0 && <button className="ml-3 underline" onClick={() => void download(`/employees/import-errors?batchId=${done.batchId}`)}>Download error file</button>}</Alert>
          <Table head={['Row', 'Employee ID', 'Name', 'Department', 'Email', 'Mobile', 'Result']}>
            {view.rows.map((r) => (
              <tr key={r.rowNumber} className={r.errors.length ? 'bg-red-50' : ''}>
                <td className="td">{r.rowNumber}</td><td className="td">{r.values['Employee ID']}</td><td className="td">{r.values['Employee Name']}</td><td className="td">{r.values['Department']}</td><td className="td">{r.values['Email']}</td><td className="td">{r.values['Mobile']}</td>
                <td className="td">{r.errors.length ? <span className="text-red-700">{r.errors.join('; ')}</span> : <span className="text-green-700">Valid</span>}</td>
              </tr>
            ))}
          </Table>
        </>
      )}
    </div>
  );
}

export default function Employees(): JSX.Element {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'list';
  return (
    <>
      <PageTitle>Employee management</PageTitle>
      <div className="mb-4 flex gap-2">
        {[['list', 'Employees'], ['add', 'Add employee'], ['import', 'Bulk upload']].map(([k, l]) => <button key={k} className={tab === k ? 'btn-primary' : 'btn-ghost'} onClick={() => setParams(k === 'list' ? {} : { tab: k })}>{l}</button>)}
      </div>
      {tab === 'add' ? <Add /> : tab === 'import' ? <Import /> : <List />}
    </>
  );
}
