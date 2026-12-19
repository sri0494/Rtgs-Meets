import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import emblem from '../assets/ap-emblem.png';
import logo from '../assets/rtgs-logo.png';
import { Alert, Field } from '../ui';

function Shell({ children }: { children: React.ReactNode }): JSX.Element {
  const { t, toggle } = useI18n();
  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-light p-4">
      <div className="w-full max-w-md space-y-4 rounded-xl bg-white p-6 shadow-lg">
        <div className="flex items-center justify-center gap-4">
          <img src={emblem} alt="Government of Andhra Pradesh" className="h-20 w-20" />
          <img src={logo} alt="RTGS" className="h-16 w-16" />
        </div>
        <div className="text-center">
          <h1 className="text-lg font-semibold text-brand-dark">{t('appName')}</h1>
          <p className="text-xs text-slate-500">{t('org')}</p>
        </div>
        {children}
        <button className="btn-ghost w-full" onClick={toggle}>{t('language')}</button>
      </div>
    </div>
  );
}

export default function Login(): JSX.Element {
  const { login } = useAuth();
  const { t } = useI18n();
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      if (forgot) {
        await api('/auth/forgot-password', { json: { email: id } });
        setMsg('If that email is registered, a reset link has been sent.');
      } else await login(id, pw);
    } catch (x) {
      setErr(x instanceof Error ? x.message : 'Failed');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Shell>
      <form onSubmit={(e) => void submit(e)} className="space-y-3">
        <Field label={forgot ? 'Registered email' : t('username')}><input className="input" value={id} onChange={(e) => setId(e.target.value)} autoComplete="username" required /></Field>
        {!forgot && <Field label={t('password')}><input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" required /></Field>}
        {err && <Alert>{err}</Alert>}
        {msg && <Alert kind="ok">{msg}</Alert>}
        <button className="btn-primary w-full" disabled={busy}>{forgot ? 'Send reset link' : t('signIn')}</button>
        <button type="button" className="w-full text-sm text-brand underline" onClick={() => { setForgot(!forgot); setErr(null); setMsg(null); }}>{forgot ? '← ' + t('signIn') : t('forgot')}</button>
      </form>
    </Shell>
  );
}

export function ResetPassword(): JSX.Element {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const activating = params.get('activate') === '1';
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (pw !== pw2) return setErr('Passwords do not match');
    try {
      await api('/auth/reset-password', { json: { token, newPassword: pw } });
      setDone(true);
    } catch (x) {
      setErr(x instanceof Error ? x.message : 'Failed');
    }
  }
  return (
    <Shell>
      {done ? (
        <div className="space-y-3"><Alert kind="ok">Password saved. You can now sign in.</Alert><a className="btn-primary w-full" href="/">Go to sign in</a></div>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="space-y-3">
          <h2 className="font-semibold">{activating ? 'Activate your account' : 'Set a new password'}</h2>
          <Field label="New password" hint="At least 12 characters, with a letter and a digit."><input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" required /></Field>
          <Field label="Confirm password"><input className="input" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" required /></Field>
          {err && <Alert>{err}</Alert>}
          <button className="btn-primary w-full">Save password</button>
        </form>
      )}
    </Shell>
  );
}
