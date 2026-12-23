import { describe, expect, it } from 'vitest';
import { validateRows, type ImportContext, type RawRow } from '../src/modules/employees/import.service';

const ctx: ImportContext = {
  departments: new Map([['rtgs', 'dept-1'], ['planning', 'dept-2']]),
  existingCodes: new Set(['rtgs099']),
  existingEmails: new Set(['taken@example.gov.in']),
  existingMobiles: new Set(['9876543210']),
  allowedRoles: ['EMPLOYEE'],
};
const row = (n: number, o: Partial<RawRow['values']> = {}): RawRow => ({
  rowNumber: n,
  values: { 'Employee ID': `RTGS${n}`, 'Employee Name': 'Employee One', Designation: 'Officer', Department: 'RTGS', Email: `e${n}@example.gov.in`, Mobile: `98000000${String(n).padStart(2, '0')}`, Role: 'Employee', Status: 'Active', ...o },
});

describe('validateRows', () => {
  it('accepts a clean row and normalises the mobile number', () => {
    const [r] = validateRows([row(1, { Mobile: '+91 98000 00001' })], ctx);
    expect(r?.errors).toEqual([]);
    expect(r?.record?.mobile).toBe('9800000001');
  });
  it('flags duplicates inside the file and against existing employees', () => {
    const rows = validateRows([row(1), row(2, { 'Employee ID': 'RTGS1', Email: 'e1@example.gov.in' }), row(3, { 'Employee ID': 'rtgs099', Email: 'taken@example.gov.in', Mobile: '9876543210' })], ctx);
    expect(rows[1]?.errors).toEqual(expect.arrayContaining(['Duplicate Employee ID in file', 'Duplicate Email in file']));
    expect(rows[2]?.errors).toEqual(expect.arrayContaining(['Employee ID already exists', 'Email already exists', 'Mobile already exists']));
  });
  it('rejects unknown department, bad mobile, bad email and disallowed role', () => {
    const [r] = validateRows([row(1, { Department: 'Nowhere', Mobile: '12345', Email: 'nope', Role: 'Admin' })], ctx);
    expect(r?.record).toBeNull();
<<<<<<< HEAD
    expect(r?.errors.join('|')).toMatch(/Unknown department.*valid 10-digit.*invalid.*not allowed/);
=======
    expect(r?.errors.join('|')).toMatch(/Unknown department.*Email is invalid.*valid 10-digit.*not allowed/);
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  });
});
