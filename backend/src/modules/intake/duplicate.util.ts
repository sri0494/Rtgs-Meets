import { createHash } from 'node:crypto';

export const SIMILARITY_THRESHOLD = 0.75;

export const normalizeText = (s: string): string =>
  s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

export const fingerprintText = (s: string): string => createHash('sha256').update(normalizeText(s)).digest('hex');
export const hashBuffer = (b: Buffer): string => createHash('sha256').update(b).digest('hex');

const tokens = (s: string | null | undefined): Set<string> => new Set(s ? normalizeText(s).split(' ').filter(Boolean) : []);

export function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

export interface MeetingSig {
  title: string | null;
  /** yyyy-mm-dd */
  date: string | null;
  startTime: string | null;
  venue: string | null;
  organizer: string | null;
  attendees: readonly string[];
}

/**
 * Weighted similarity over the fields present in BOTH meetings (missing data neither helps nor hurts).
 * Two meetings on different dates are never similar. Too little shared evidence returns 0.
 */
export function similarityScore(a: MeetingSig, b: MeetingSig): number {
  if (a.date && b.date && a.date !== b.date) return 0;
  let sum = 0;
  let weight = 0;
  const add = (w: number, v: number | null): void => {
    if (v === null) return;
    sum += w * v;
    weight += w;
  };
  add(0.25, a.date && b.date ? 1 : null);
  add(0.35, a.title && b.title ? jaccard(tokens(a.title), tokens(b.title)) : null);
  add(0.1, a.startTime && b.startTime ? Number(a.startTime === b.startTime) : null);
  add(0.1, a.venue && b.venue ? jaccard(tokens(a.venue), tokens(b.venue)) : null);
  add(0.1, a.organizer && b.organizer ? jaccard(tokens(a.organizer), tokens(b.organizer)) : null);
  add(0.1, a.attendees.length && b.attendees.length ? jaccard(new Set(a.attendees.map(normalizeText)), new Set(b.attendees.map(normalizeText))) : null);
  return weight < 0.4 ? 0 : sum / weight;
}
