import { describe, expect, it } from 'vitest';
import { fingerprintText, similarityScore, SIMILARITY_THRESHOLD, type MeetingSig } from '../src/modules/intake/duplicate.util';

const base: MeetingSig = {
  title: 'Review meeting on Real Time Governance dashboards',
  date: '2026-12-22', startTime: '10:30', venue: 'Secretariat Conference Hall, Amaravati', organizer: 'Secretary, RTGS',
  attendees: ['K. Ramesh', 'S. Lakshmi', 'రమేష్ కుమార్'],
};

describe('fingerprintText', () => {
  it('ignores case, punctuation and whitespace', () => {
    expect(fingerprintText('Meeting  on 22/12/2026, at 10:30!')).toBe(fingerprintText('meeting on 22 12 2026 at 10 30'));
  });
  it('keeps Telugu text distinct', () => {
    expect(fingerprintText('సమావేశం')).not.toBe(fingerprintText('సమావేశము'));
  });
});

describe('similarityScore', () => {
  it('flags a reworded copy of the same meeting', () => {
    const copy: MeetingSig = { ...base, title: 'Review meeting on RTGS governance dashboards', attendees: ['K Ramesh', 'S Lakshmi', 'రమేష్ కుమార్'] };
    expect(similarityScore(base, copy)).toBeGreaterThanOrEqual(SIMILARITY_THRESHOLD);
  });
  it('never matches meetings on different dates', () => {
    expect(similarityScore(base, { ...base, date: '2026-12-23' })).toBe(0);
  });
  it('does not flag unrelated meetings on the same day', () => {
    const other: MeetingSig = { title: 'Budget workshop for Panchayat Raj', date: '2026-12-22', startTime: '15:00', venue: 'Vijayawada Hall', organizer: 'Commissioner', attendees: ['A. Rao'] };
    expect(similarityScore(base, other)).toBeLessThan(SIMILARITY_THRESHOLD);
  });
  it('returns 0 when there is too little shared evidence', () => {
    expect(similarityScore({ title: null, date: null, startTime: null, venue: null, organizer: null, attendees: [] }, base)).toBe(0);
  });
});
