<<<<<<< HEAD
import type { ReactNode } from 'react';
=======
import { useEffect, useRef, type ReactNode } from 'react';
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237

export const fmtDate = (v: string | null | undefined): string =>
  v ? new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—';
export const fmtDateTime = (v: string | null | undefined): string =>
  v ? new Date(v).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '—';

const COLORS: Record<string, string> = {
  APPROVED: 'bg-green-100 text-green-800', PENDING_VERIFICATION: 'bg-amber-100 text-amber-800', SUBMITTED: 'bg-slate-200 text-slate-700',
  PROCESSING: 'bg-blue-100 text-blue-800', CORRECTION_REQUIRED: 'bg-orange-100 text-orange-800', REJECTED: 'bg-red-100 text-red-800',
  DUPLICATE: 'bg-purple-100 text-purple-800', ACTIVE: 'bg-green-100 text-green-800', INACTIVE: 'bg-slate-200 text-slate-600',
  PENDING_ACTIVATION: 'bg-amber-100 text-amber-800',
};
export const Badge = ({ value }: { value: string }): JSX.Element => (
  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${COLORS[value] ?? 'bg-slate-100 text-slate-700'}`}>{value.replace(/_/g, ' ')}</span>
);

export const Alert = ({ kind = 'error', children }: { kind?: 'error' | 'ok' | 'info'; children: ReactNode }): JSX.Element => (
  <div role="alert" className={`rounded-md border px-3 py-2 text-sm ${kind === 'error' ? 'border-red-200 bg-red-50 text-red-800' : kind === 'ok' ? 'border-green-200 bg-green-50 text-green-800' : 'border-blue-200 bg-blue-50 text-blue-800'}`}>{children}</div>
);

export const Field = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }): JSX.Element => (
  <label className="block text-sm">
    <span className="mb-1 block font-medium text-slate-700">{label}</span>
    {children}
    {hint && <span className="mt-0.5 block text-xs text-slate-500">{hint}</span>}
  </label>
);

<<<<<<< HEAD
export const Table = ({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }): JSX.Element => (
  <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
    <table className="min-w-full divide-y divide-slate-200">
      <thead className="bg-slate-50"><tr>{head.map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-slate-100">{children}</tbody>
    </table>
    {empty && <p className="p-6 text-center text-sm text-slate-500">No records found.</p>}
  </div>
);
=======
export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }): JSX.Element {
  const ref = useRef<HTMLTableElement>(null);
  // Label every cell with its column name so the mobile card layout (CSS .stack) stays readable.
  useEffect(() => {
    ref.current?.querySelectorAll('tbody tr').forEach((tr) => tr.querySelectorAll('td').forEach((td, i) => td.setAttribute('data-label', head[i] ?? '')));
  });
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table ref={ref} className="stack min-w-full divide-y divide-slate-200">
        <thead className="bg-slate-50"><tr>{head.map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
      {empty && <p className="p-6 text-center text-sm text-slate-500">No records found.</p>}
    </div>
  );
}
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237

export const Pager = ({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (p: number) => void }): JSX.Element => {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="no-print flex items-center justify-between py-2 text-sm text-slate-600">
      <span>{total} record(s)</span>
      <div className="flex items-center gap-2">
        <button className="btn-ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>‹</button>
        <span>{page} / {pages}</span>
        <button className="btn-ghost" disabled={page >= pages} onClick={() => onChange(page + 1)}>›</button>
      </div>
    </div>
  );
};

export const PageTitle = ({ children, actions }: { children: ReactNode; actions?: ReactNode }): JSX.Element => (
  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
    <h1 className="text-xl font-semibold text-brand-dark">{children}</h1>
<<<<<<< HEAD
    <div className="no-print flex gap-2">{actions}</div>
=======
    <div className="no-print flex flex-wrap gap-2">{actions}</div>
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  </div>
);
