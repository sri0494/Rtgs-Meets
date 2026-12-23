import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { useI18n } from '../i18n';
import { Alert, Badge, PageTitle } from '../ui';

interface One { id: string; code: string; status: string }
interface Bulk { results: { fileName: string; ok: boolean; id?: string; code?: string; status?: string; error?: string }[] }

export default function Submit(): JSX.Element {
  const { perms } = useAuth();
  const { t } = useI18n();
  const canFile = perms.UPLOAD_PDF || perms.UPLOAD_IMAGE || perms.UPLOAD_WORD;
  const [tab, setTab] = useState<'file' | 'text'>(canFile ? 'file' : 'text');
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<One | Bulk | null>(null);

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setErr(null);
    setDone(null);
    setBusy(true);
    try {
      if (tab === 'text') setDone(await api<One>('/intake/text', { json: { text } }));
      else {
        const form = new FormData();
        if (files.length === 1) {
          form.append('file', files[0] as File);
          setDone(await api<One>('/intake/upload', { form }));
        } else {
          files.forEach((f) => form.append('files', f));
          setDone(await api<Bulk>('/intake/bulk-upload', { form }));
        }
      }
      setText('');
      setFiles([]);
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : 'Submission failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageTitle>{t('submit')}</PageTitle>
      <div className="card max-w-2xl space-y-3">
        <div className="flex gap-2">
          {canFile && <button className={tab === 'file' ? 'btn-primary' : 'btn-ghost'} onClick={() => setTab('file')}>Upload file(s)</button>}
          {perms.PASTE_TEXT && <button className={tab === 'text' ? 'btn-primary' : 'btn-ghost'} onClick={() => setTab('text')}>Paste text</button>}
        </div>
        <form onSubmit={(e) => void submit(e)} className="space-y-3">
          {tab === 'text' ? (
            <textarea className="input h-56" placeholder="Paste the invitation (Telugu or English)…" value={text} onChange={(e) => setText(e.target.value)} required minLength={20} />
          ) : (
            <>
              <input className="input" type="file" multiple={Boolean(perms.BULK_UPLOAD)} accept=".pdf,.jpg,.jpeg,.png,.docx" onChange={(e) => setFiles([...(e.target.files ?? [])])} required />
              <p className="text-xs text-slate-500">PDF, JPG, PNG or DOCX, up to 12 MB each{perms.BULK_UPLOAD ? ', up to 10 files at once' : ''}. Scans and screenshots are supported.</p>
            </>
          )}
          {err && <Alert>{err}</Alert>}
          <button className="btn-primary" disabled={busy}>{busy ? t('loading') : t('submit')}</button>
        </form>
        {done && 'results' in done && (
          <ul className="space-y-1 text-sm">
            {done.results.map((r) => <li key={r.fileName} className="flex items-center gap-2">{r.ok ? '✅' : '❌'} {r.fileName} {r.ok ? <Link className="text-brand underline" to={`/intakes/${r.id}`}>{r.code}</Link> : <span className="text-red-700">{r.error}</span>}{r.status && <Badge value={r.status} />}</li>)}
          </ul>
        )}
        {done && 'code' in done && (
          <Alert kind="ok">Submitted as <Link className="underline" to={`/intakes/${done.id}`}>{done.code}</Link>. {done.status === 'DUPLICATE' ? 'It matches an earlier submission and awaits review.' : 'AI extraction is running; it will appear for verification shortly.'}</Alert>
        )}
      </div>
    </>
  );
}
