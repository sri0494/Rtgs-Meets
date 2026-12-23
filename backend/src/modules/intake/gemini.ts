import mammoth from 'mammoth';
import { z } from 'zod';
import { env } from '../../config/env';
import { AppError } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { spreadsheetToText } from './file-text';

const text = z.string().nullish().catch(null).transform((v) => (v?.trim() ? v.trim() : null));
const attendeeSchema = z.object({
  serialNo: z.number().int().nullish().catch(null).transform((v) => v ?? null),
  name: text, designation: text, department: text, organization: text, mobile: text, email: text, attendanceCategory: text, roleInMeeting: text,
});
const resultSchema = z.object({ attendees: z.array(attendeeSchema).catch([]) });

export interface Attendee {
  serialNo: number | null; name: string; designation: string | null; department: string | null; organization: string | null;
  mobile: string | null; email: string | null; attendanceCategory: string | null; roleInMeeting: string | null;
}
export type Source = { kind: 'file'; data: Buffer; mime: string } | { kind: 'text'; text: string };

const S = { type: 'STRING', nullable: true } as const;
const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    attendees: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { serialNo: { type: 'INTEGER', nullable: true }, name: S, designation: S, department: S, organization: S, mobile: S, email: S, attendanceCategory: S, roleInMeeting: S },
      },
    },
  },
  required: ['attendees'],
};

const PROMPT = `You read attendee / participant lists from Government of Andhra Pradesh documents. The document may be in Telugu, English or both, and may be a scan, photo, screenshot, table, spreadsheet or plain text.

Rules:
- Extract every person who is listed as an attendee, invitee or participant. ONE object per person, in document order. Never merge several people into one object.
- Return only what is written. Never guess or invent. Use null for anything absent or unreadable.
- Keep names, designations, departments and organizations exactly as written, in their ORIGINAL script. Do NOT translate or transliterate.
- Copy phone numbers and e-mail addresses character for character.
- serialNo is the number printed beside the person, otherwise null.
- attendanceCategory and roleInMeeting only if the document states them (for example "Special invitee", "Chairperson").
- If the document names only a group or a designation and no individuals, return an empty attendees array.
- Ignore meeting titles, dates, venues and other non-attendee text.`;

async function toParts(src: Source): Promise<unknown[]> {
  const parts: unknown[] = [{ text: PROMPT }];
  if (src.kind === 'text') return [...parts, { text: `DOCUMENT TEXT:\n${src.text}` }];
  if (src.mime.includes('wordprocessingml')) {
    let value = '';
    try {
      value = (await mammoth.extractRawText({ buffer: src.data })).value;
    } catch {
      throw new AppError(422, 'UNREADABLE_FILE', 'The Word document could not be opened. It may be corrupt or password-protected.');
    }
    if (!value.trim()) throw new AppError(422, 'EMPTY_DOCUMENT', 'The Word document contains no readable text.');
    return [...parts, { text: `DOCUMENT TEXT:\n${value}` }];
  }
  if (src.mime.includes('spreadsheetml') || src.mime === 'text/csv') return [...parts, { text: `SPREADSHEET CONTENT:\n${await spreadsheetToText(src.data, src.mime)}` }];
  // PDF (text-based or scanned) and images are read natively by Gemini, including Telugu script.
  return [...parts, { inlineData: { mimeType: src.mime, data: src.data.toString('base64') } }];
}

<<<<<<< HEAD
/**
 * Models are tried in order. GEMINI_MODEL may hold a comma-separated list; current Flash models are appended as
 * fallbacks because Google retires old model names (gemini-2.5-flash is deprecated) and answers 404/5xx for them.
 */
const FALLBACK_MODELS = ['gemini-3.5-flash', 'gemini-3.6-flash'];
const models = (): string[] => [...new Set([...env.GEMINI_MODEL.split(',').map((m) => m.trim()).filter(Boolean), ...FALLBACK_MODELS])];

const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

interface Failure { status: number; message: string }
interface GeminiResponse { candidates?: { content?: { parts?: { text?: string }[] } }[]; promptFeedback?: { blockReason?: string } }

async function callModel(model: string, body: string): Promise<{ ok: true; json: GeminiResponse } | { ok: false; failure: Failure }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    let res: Response;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY as string },
        body,
        signal: AbortSignal.timeout(120_000),
      });
    } catch {
      if (attempt === 2) return { ok: false, failure: { status: 0, message: 'network error or timeout' } };
      await sleep(1500 * 2 ** attempt);
      continue;
    }
    if (res.ok) return { ok: true, json: (await res.json()) as GeminiResponse };
    const err = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    const failure = { status: res.status, message: (err?.error?.message ?? res.statusText).slice(0, 300) };
    if (!RETRYABLE.has(res.status) || attempt === 2) return { ok: false, failure };
    await sleep(1500 * 2 ** attempt);
  }
  return { ok: false, failure: { status: 0, message: 'unknown' } };
}

export async function extractAttendees(src: Source): Promise<Attendee[]> {
  if (!env.GEMINI_API_KEY) throw new AppError(503, 'AI_NOT_CONFIGURED', 'AI extraction is not configured on the server (GEMINI_API_KEY).');
  // No sampling parameters (temperature etc.): newer Gemini models removed them. The JSON schema keeps output stable.
  const body = JSON.stringify({ contents: [{ role: 'user', parts: await toParts(src) }], generationConfig: { responseMimeType: 'application/json', responseSchema: RESPONSE_SCHEMA } });

  const tried = models();
  let data: GeminiResponse | null = null;
  let last: Failure = { status: 0, message: 'no model tried' };
  for (const model of tried) {
    const r = await callModel(model, body);
    if (r.ok) {
      data = r.json;
      logger.info({ model }, 'Gemini extraction succeeded');
      break;
    }
    last = r.failure;
    logger.error({ model, status: last.status, message: last.message }, 'Gemini request failed');
    if (last.status === 400 || last.status === 401 || last.status === 403) break; // a different model will not fix these
  }

  if (!data) {
    const detail = `HTTP ${last.status || 'n/a'}: ${last.message}`;
    if (last.status === 401 || last.status === 403) throw new AppError(502, 'AI_AUTH', `The AI service rejected the API key (${detail}). Check GEMINI_API_KEY and that the Generative Language API is enabled for it.`);
    if (last.status === 400) throw new AppError(502, 'AI_REJECTED', `The AI service could not process this request (${detail}).`);
    if (last.status === 404) throw new AppError(502, 'AI_MODEL', `None of the AI models were found (${tried.join(', ')}). Set GEMINI_MODEL to a current model name. (${detail})`);
    if (last.status === 429) throw new AppError(502, 'AI_RATE_LIMIT', `The AI quota is exhausted or the service is busy (${detail}). Try again in a minute, or check billing/quota for the API key.`);
    throw new AppError(502, 'AI_UNAVAILABLE', `The AI service is not responding (${detail}). Try again shortly.`);
  }

=======
export async function extractAttendees(src: Source): Promise<Attendee[]> {
  if (!env.GEMINI_API_KEY) throw new AppError(503, 'AI_NOT_CONFIGURED', 'AI extraction is not configured on the server (GEMINI_API_KEY).');
  const parts = await toParts(src);

  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: RESPONSE_SCHEMA } }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new AppError(502, 'AI_UNREACHABLE', 'The AI service could not be reached or timed out. Try again.');
  }
  if (!res.ok) {
    logger.error({ status: res.status }, 'Gemini request failed');
    if (res.status === 400) throw new AppError(502, 'AI_REJECTED', 'The AI service could not read this document (it may be corrupt, password-protected or too large).');
    if (res.status === 401 || res.status === 403) throw new AppError(502, 'AI_AUTH', 'The AI service rejected the API key. Check GEMINI_API_KEY.');
    if (res.status === 429) throw new AppError(502, 'AI_RATE_LIMIT', 'The AI quota is exhausted or the service is busy. Try again in a minute.');
    throw new AppError(502, 'AI_UNAVAILABLE', 'The AI service is temporarily unavailable. Try again later.');
  }

  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[]; promptFeedback?: { blockReason?: string } };
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
  if (data.promptFeedback?.blockReason) throw new AppError(422, 'AI_BLOCKED', 'The AI service declined to process this document.');
  const raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('');
  if (!raw) throw new AppError(502, 'AI_EMPTY', 'The AI service returned no result. Try again.');
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new AppError(502, 'AI_BAD_JSON', 'The AI service returned an unreadable result. Try again.');
  }
  return resultSchema.parse(json).attendees.flatMap((a) => (a.name ? [{ ...a, name: a.name }] : []));
}
