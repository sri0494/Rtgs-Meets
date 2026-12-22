import { IntakeStatus } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { editorFor } from '../src/modules/intake/review.service';

const actor = (id: string, role: 'EMPLOYEE' | 'MANAGER' | 'ADMIN' | 'SUPER_ADMIN') => ({ id, name: id, role, departmentId: 'd1' });
const sub = (status: IntakeStatus, by = 'emp') => ({ id: 's1', status, submittedById: by, meetingId: 'm1' });

describe('editorFor (who may edit a submission right now)', () => {
  it('lets the author edit drafts and returned lists, but not a list awaiting approval', () => {
    expect(editorFor(actor('emp', 'EMPLOYEE'), sub('DRAFT'), false)).toBe('owner');
    expect(editorFor(actor('emp', 'EMPLOYEE'), sub('CORRECTION_REQUIRED'), false)).toBe('owner');
    expect(editorFor(actor('emp', 'EMPLOYEE'), sub('PENDING_VERIFICATION'), false)).toBeNull();
    expect(editorFor(actor('emp', 'EMPLOYEE'), sub('APPROVED'), false)).toBeNull();
  });
  it('lets a reviewer edit only submitted lists, never someone else\'s draft', () => {
    expect(editorFor(actor('mgr', 'MANAGER'), sub('PENDING_VERIFICATION'), true)).toBe('reviewer');
    expect(editorFor(actor('mgr', 'MANAGER'), sub('DRAFT'), true)).toBeNull();
    expect(editorFor(actor('mgr', 'MANAGER'), sub('APPROVED'), true)).toBeNull();
  });
  it('does not let a non-reviewer edit another person\'s submission', () => {
    expect(editorFor(actor('other', 'EMPLOYEE'), sub('PENDING_VERIFICATION'), false)).toBeNull();
  });
  it('stops a manager reviewing their own list (only a Super Admin may)', () => {
    expect(editorFor(actor('mgr', 'MANAGER'), sub('PENDING_VERIFICATION', 'mgr'), true)).toBeNull();
    expect(editorFor(actor('sa', 'SUPER_ADMIN'), sub('PENDING_VERIFICATION', 'sa'), true)).toBe('reviewer');
  });
});
