import { describe, expect, it } from 'vitest';
import { resolvePermissions, type Grant } from '../src/modules/permissions/permission.service';

const now = new Date('2026-12-19T10:00:00Z');
const g = (permission: Grant['permission'], allowed: boolean, startsAt: string | null = null, expiresAt: string | null = null): Grant => ({
  permission,
  allowed,
  startsAt: startsAt ? new Date(startsAt) : null,
  expiresAt: expiresAt ? new Date(expiresAt) : null,
});

describe('resolvePermissions', () => {
  it('denies everything by default for employees', () => {
    const p = resolvePermissions('EMPLOYEE', [], [], now);
    expect(Object.values(p).every((v) => v === false)).toBe(true);
  });

  it('allows everything for SUPER_ADMIN', () => {
    expect(Object.values(resolvePermissions('SUPER_ADMIN', [], [], now)).every(Boolean)).toBe(true);
  });

  it('applies department grants and lets an employee deny override them', () => {
    const dep = [g('UPLOAD_PDF', true), g('PASTE_TEXT', true)];
    const emp = [g('PASTE_TEXT', false)];
    const p = resolvePermissions('EMPLOYEE', emp, dep, now);
    expect(p.UPLOAD_PDF).toBe(true);
    expect(p.PASTE_TEXT).toBe(false);
  });

  it('honours start/expiry windows', () => {
    const emp = [
      g('SUBMIT_EMAIL', true, null, '2026-12-19T09:59:59Z'), // expired
      g('SUBMIT_WHATSAPP', true, '2026-12-20T00:00:00Z'), // not started
      g('UPLOAD_IMAGE', true, '2026-12-01T00:00:00Z', '2026-12-31T00:00:00Z'), // active
    ];
    const p = resolvePermissions('EMPLOYEE', emp, [], now);
    expect(p.SUBMIT_EMAIL).toBe(false);
    expect(p.SUBMIT_WHATSAPP).toBe(false);
    expect(p.UPLOAD_IMAGE).toBe(true);
  });

  it('falls through to the department when the employee grant has expired', () => {
    const p = resolvePermissions('EMPLOYEE', [g('BULK_UPLOAD', false, null, '2026-12-01T00:00:00Z')], [g('BULK_UPLOAD', true)], now);
    expect(p.BULK_UPLOAD).toBe(true);
  });
});
