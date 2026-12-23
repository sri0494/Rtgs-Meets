export interface Part {
  serialNo: number | null; name: string; designation: string | null; department: string | null; organization: string | null;
  mobile: string | null; email: string | null; attendanceCategory: string | null; remarks: string | null;
}
export const blankPart = (n = 1): Part => ({ serialNo: n, name: '', designation: null, department: null, organization: null, mobile: null, email: null, attendanceCategory: null, remarks: null });

const FIELDS: { key: Exclude<keyof Part, 'serialNo'>; label: string; type?: string }[] = [
  { key: 'name', label: 'Name' }, { key: 'designation', label: 'Designation' }, { key: 'department', label: 'Department' }, { key: 'organization', label: 'Organization' },
  { key: 'mobile', label: 'Mobile', type: 'tel' }, { key: 'email', label: 'Email', type: 'email' }, { key: 'attendanceCategory', label: 'Attendance category' }, { key: 'remarks', label: 'Remarks' },
];

/** Responsive attendee cards: 1 column on phones, up to 4 on desktop. */
export default function ParticipantsEditor({ value, onChange, disabled }: { value: Part[]; onChange: (p: Part[]) => void; disabled?: boolean }): JSX.Element {
  const set = (i: number, patch: Partial<Part>): void => onChange(value.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  return (
    <div className="space-y-3">
      {value.length === 0 && <p className="rounded border border-dashed p-4 text-center text-sm text-slate-500">No attendees yet.</p>}
      {value.map((p, i) => (
        <fieldset key={i} className="rounded-lg border border-slate-200 bg-white p-3" disabled={disabled}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-sm font-semibold">S.No
              <input className="input w-20" type="number" min={0} value={p.serialNo ?? ''} onChange={(e) => set(i, { serialNo: e.target.value === '' ? null : Number(e.target.value) })} />
            </label>
            {!disabled && <button type="button" className="btn-ghost text-red-700" onClick={() => onChange(value.filter((_, j) => j !== i))}>Remove</button>}
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {FIELDS.map((f) => (
              <label key={f.key} className="block text-xs font-medium text-slate-600">{f.label}{f.key === 'name' && ' *'}
                <input className="input mt-0.5" type={f.type ?? 'text'} value={p[f.key] ?? ''} required={f.key === 'name'} onChange={(e) => set(i, { [f.key]: e.target.value } as Partial<Part>)} />
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      {!disabled && <button type="button" className="btn-ghost w-full sm:w-auto" onClick={() => onChange([...value, blankPart(value.length + 1)])}>+ Add participant</button>}
    </div>
  );
}

/** Converts editor rows to the API payload (empty strings become null, blank names are dropped). */
export const toPayload = (parts: Part[]): Record<string, unknown>[] =>
  parts.filter((p) => p.name.trim()).map((p) => ({
    serialNo: p.serialNo, name: p.name.trim(), designation: p.designation?.trim() || null, department: p.department?.trim() || null, organization: p.organization?.trim() || null,
    mobile: p.mobile?.trim() || null, email: p.email?.trim() || null, attendanceCategory: p.attendanceCategory?.trim() || null, remarks: p.remarks?.trim() || null,
  }));
