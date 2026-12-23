import { useState, type FormEvent } from 'react';
import { api, ApiError, setAccessToken } from '../api';
import { useAuth } from '../auth';
import { Alert, Field, PageTitle } from '../ui';

export default function Account(): JSX.Element {
  const { user, perms } = useAuth();
  const [cur, setCur] = useState('');
  const [pw, setPw] = useState('');
<<<<<<< HEAD
=======
  const [pw2, setPw2] = useState('');
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
<<<<<<< HEAD
=======
    if (pw !== pw2) return setMsg({ kind: 'error', text: 'The new passwords do not match.' });
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
    try {
      await api('/auth/change-password', { json: { currentPassword: cur, newPassword: pw } });
      setAccessToken(null);
      window.location.assign('/');
    } catch (x) { setMsg({ kind: 'error', text: x instanceof ApiError ? x.message : 'Failed' }); }
  }
  return (
    <>
      <PageTitle>My account</PageTitle>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="card space-y-1 text-sm">
          <div><b>{user?.name}</b> ({user?.employeeCode})</div><div>{user?.designation}</div><div>{user?.email}</div><div>Role: {user?.role}</div>
          <div className="pt-2 text-xs text-slate-500">Allowed: {Object.entries(perms).filter(([, v]) => v).map(([k]) => k.replace(/_/g, ' ').toLowerCase()).join(', ') || 'none'}</div>
        </div>
        <form className="card space-y-3" onSubmit={(e) => void submit(e)}>
          <h2 className="font-semibold">Change password</h2>
          <Field label="Current password"><input className="input" type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" required /></Field>
          <Field label="New password" hint="At least 12 characters, with a letter and a digit."><input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" required /></Field>
<<<<<<< HEAD
=======
          <Field label="Confirm new password"><input className="input" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" required /></Field>
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
          <button className="btn-primary">Change password</button>
        </form>
      </div>
    </>
  );
}
