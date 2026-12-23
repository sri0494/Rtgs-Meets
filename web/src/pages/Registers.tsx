import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { qs, useFetch } from '../api';
import { useAuth } from '../auth';
import { Badge, fmtDate, fmtDateTime, PageTitle, Pager, Table } from '../ui';

interface MRow { id: string; code: string; intakeId: string; title: string | null; issuingDepartment: string | null; meetingDate: string | null; startTime: string | null; endTime: string | null; venue: string | null; organizer: string | null; attendeeCount: number; submittedBy: { name: string }; submittedAt: string; status: string }

export function Meetings(): JSX.Element {
  const { isReviewer } = useAuth();
  const [f, setF] = useState({ q: '', from: '', to: '', status: '', employeeName: '', designation: '' });
  const [applied, setApplied] = useState(f);
  const [page, setPage] = useState(1);
  const { data, loading } = useFetch<{ items: MRow[]; total: number; pageSize: number }>(`/meetings${qs({ ...applied, page })}`);
  return (
    <>
      <PageTitle actions={<button className="btn-ghost" onClick={() => window.print()}>Print</button>}>Meeting register</PageTitle>
      <form className="no-print mb-3 grid gap-2 md:grid-cols-6" onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied(f); }}>
        <input className="input md:col-span-2" placeholder="Title, venue, organizer…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <input className="input" type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} aria-label="From date" />
        <input className="input" type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} aria-label="To date" />
        <input className="input" placeholder="Attendee name" value={f.employeeName} onChange={(e) => setF({ ...f, employeeName: e.target.value })} />
        <input className="input" placeholder="Designation" value={f.designation} onChange={(e) => setF({ ...f, designation: e.target.value })} />
        {isReviewer && (
          <select className="input" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            <option value="">Verified only</option>{['PENDING_VERIFICATION', 'CORRECTION_REQUIRED', 'REJECTED', 'DUPLICATE'].map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
          </select>
        )}
        <button className="btn-primary">Search</button>
      </form>
      <Table head={['Meeting ID', 'Title', 'Department', 'Date & time', 'Venue', 'Organizer', 'Attendees', 'Submitted by', 'Status']} empty={!loading && data?.items.length === 0}>
        {data?.items.map((r) => (
          <tr key={r.id} className="hover:bg-slate-50">
            <td className="td"><Link className="text-brand underline" to={`/meetings/${r.id}`}>{r.code}</Link></td>
            <td className="td">{r.title ?? '—'}</td><td className="td">{r.issuingDepartment ?? '—'}</td>
            <td className="td">{fmtDate(r.meetingDate)}<div className="text-xs text-slate-500">{r.startTime ?? ''}{r.endTime ? `–${r.endTime}` : ''}</div></td>
            <td className="td">{r.venue ?? '—'}</td><td className="td">{r.organizer ?? '—'}</td><td className="td">{r.attendeeCount}</td>
            <td className="td">{r.submittedBy.name}<div className="text-xs text-slate-500">{fmtDateTime(r.submittedAt)}</div></td><td className="td"><Badge value={r.status} /></td>
          </tr>
        ))}
      </Table>
      {data && <Pager page={page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
    </>
  );
}

interface Part { id: string; serialNo: number | null; name: string; designation: string | null; department: string | null; organization: string | null; mobile: string | null; email: string | null; attendanceCategory: string | null }
export function MeetingDetail(): JSX.Element {
  const { id = '' } = useParams();
  const { data: m, loading, error } = useFetch<Record<string, unknown> & { code: string; participants: Part[]; intake: { id: string; status: string; hasFile: boolean; submittedBy: { name: string } } }>(`/meetings/${id}`);
  if (loading) return <p>Loading…</p>;
  if (error || !m) return <p className="text-red-700">{error}</p>;
  const v = (k: string): string => (m[k] === null || m[k] === undefined || m[k] === '' ? '—' : String(m[k]));
  return (
    <>
      <PageTitle actions={<><Link className="btn-primary" to={`/intakes/${m.intake.id}`}>Original invitation</Link><button className="btn-ghost" onClick={() => window.print()}>Print</button></>}>{m.code} · {v('title')}</PageTitle>
      <div className="card mb-4 grid gap-2 text-sm md:grid-cols-3">
        {([['Date', fmtDate(m.meetingDate as string)], ['Time', `${v('startTime')} – ${v('endTime')}`], ['Mode', v('mode')], ['Venue', v('venue')], ['Location', v('location')], ['Organizer', v('organizer')], ['Issuing department', v('issuingDepartment')], ['Issuing officer', v('issuingOfficer')], ['Reference no.', v('referenceNumber')], ['VC link', v('vcLink')], ['Status', m.intake.status], ['Submitted by', m.intake.submittedBy.name]] as [string, string][]).map(([k, val]) => (
          <div key={k}><div className="text-xs uppercase text-slate-500">{k}</div><div>{val}</div></div>
        ))}
        <div className="md:col-span-3"><div className="text-xs uppercase text-slate-500">Agenda</div><div className="whitespace-pre-wrap">{v('agenda')}</div></div>
      </div>
      <Table head={['S.No', 'Name', 'Designation', 'Department', 'Organization', 'Mobile', 'Email', 'Category']}>
        {m.participants.map((p) => <tr key={p.id}><td className="td">{p.serialNo ?? ''}</td><td className="td">{p.name}</td><td className="td">{p.designation}</td><td className="td">{p.department}</td><td className="td">{p.organization}</td><td className="td">{p.mobile}</td><td className="td">{p.email}</td><td className="td">{p.attendanceCategory}</td></tr>)}
      </Table>
    </>
  );
}

interface ARow extends Part { meeting: { id: string; code: string; title: string | null; meetingDate: string | null } }
export function Attendees(): JSX.Element {
  const [f, setF] = useState({ name: '', department: '', designation: '', mobile: '', from: '', to: '' });
  const [applied, setApplied] = useState(f);
  const [page, setPage] = useState(1);
  const { data, loading } = useFetch<{ items: ARow[]; total: number; pageSize: number }>(`/participants${qs({ ...applied, page })}`);
  return (
    <>
      <PageTitle actions={<button className="btn-ghost" onClick={() => window.print()}>Print</button>}>Attendee register</PageTitle>
      <form className="no-print mb-3 grid gap-2 md:grid-cols-7" onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied(f); }}>
        {(['name', 'designation', 'department', 'mobile'] as const).map((k) => <input key={k} className="input" placeholder={k[0]?.toUpperCase() + k.slice(1)} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />)}
        <input className="input" type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} aria-label="From date" />
        <input className="input" type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} aria-label="To date" />
        <button className="btn-primary">Search</button>
      </form>
      <Table head={['Meeting', 'Date', 'Name', 'Designation', 'Department', 'Organization', 'Mobile', 'Email', 'Category']} empty={!loading && data?.items.length === 0}>
        {data?.items.map((p) => (
          <tr key={p.id}>
            <td className="td"><Link className="text-brand underline" to={`/meetings/${p.meeting.id}`}>{p.meeting.code}</Link><div className="text-xs text-slate-500">{p.meeting.title}</div></td>
            <td className="td">{fmtDate(p.meeting.meetingDate)}</td><td className="td">{p.name}</td><td className="td">{p.designation}</td><td className="td">{p.department}</td><td className="td">{p.organization}</td><td className="td">{p.mobile}</td><td className="td">{p.email}</td><td className="td">{p.attendanceCategory}</td>
          </tr>
        ))}
      </Table>
      {data && <Pager page={page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
    </>
  );
}
