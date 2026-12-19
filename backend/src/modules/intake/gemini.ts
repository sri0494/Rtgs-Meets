import mammoth from 'mammoth';
import { z } from 'zod';
import { env } from '../../config/env';
import { AppError } from '../../lib/errors';

const text = z.string().nullish().catch(null).transform((v) => (v?.trim() ? v.trim() : null));
const isoDate = z
  .string()
  .nullish()
  .catch(null)
  .transform((v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null));
const hhmm = z
  .string()
  .nullish()
  .catch(null)
  .transform((v) => (v && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null));
const mode = z.enum(['PHYSICAL', 'VIRTUAL', 'HYBRID']).nullish().catch(null).transform((v) => v ?? null);

const resultSchema = z.object({
  meeting: z.object({
    title: text, agenda: text, meetingDate: isoDate, startTime: hhmm, endTime: hhmm, venue: text, location: text,
    organizer: text, issuingDepartment: text, issuingOfficer: text, referenceNumber: text, issueDate: isoDate,
    mode, vcLink: text, language: text, originalText: text,
  }),
  attendees: z
    .array(
      z.object({
        serialNo: z.number().int().nullish().catch(null).transform((v) => v ?? null),
        name: text, designation: text, department: text, organization: text, mobile: text, email: text,
        attendanceCategory: text, roleInMeeting: text,
      }),
    )
    .catch([]),
  fieldConfidence: z.array(z.object({ field: z.string(), confidence: z.number().min(0).max(1) })).catch([]),
  uncertainFields: z.array(z.string()).catch([]),
});

export type ExtractionResult = Omit<z.infer<typeof resultSchema>, 'attendees'> & {
  attendees: (Omit<z.infer<typeof resultSchema>['attendees'][number], 'name'> & { name: string })[];
};

const S = { type: 'STRING', nullable: true } as const;
const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    meeting: {
      type: 'OBJECT',
      properties: {
        title: S, agenda: S, meetingDate: S, startTime: S, endTime: S, venue: S, location: S, organizer: S,
        issuingDepartment: S, issuingOfficer: S, referenceNumber: S, issueDate: S,
        mode: { type: 'STRING', nullable: true, enum: ['PHYSICAL', 'VIRTUAL', 'HYBRID'] },
        vcLink: S, language: S, originalText: S,
      },
    },
    attendees: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          serialNo: { type: 'INTEGER', nullable: true }, name: S, designation: S, department: S, organization: S,
          mobile: S, email: S, attendanceCategory: S, roleInMeeting: S,
        },
      },
    },
    fieldConfidence: { type: 'ARRAY', items: { type: 'OBJECT', properties: { field: { type: 'STRING' }, confidence: { type: 'NUMBER' } } } },
    uncertainFields: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['meeting', 'attendees'],
};

const PROMPT = `You extract structured data from official meeting invitations of the Government of Andhra Pradesh. The invitation may be in Telugu, English or both, and may be a scan, photo or screenshot.

Rules:
- Return ONLY data present in the document. Never guess or invent. If a field is absent or unreadable, use null.
- Preserve names, designations, departments and the venue exactly as written, in their ORIGINAL script. Do NOT translate or transliterate them.
- Copy phone numbers, reference numbers and e-mail addresses character for character.
- meetingDate and issueDate: ISO yyyy-mm-dd. Indian dates are day-first (05/03/2026 = 5 March 2026). If the year is missing use null.
- startTime and endTime: 24-hour HH:MM. null if not stated.
- mode: PHYSICAL, VIRTUAL or HYBRID, only if stated or clearly implied by a VC link; otherwise null.
- attendees: ONE object per person, in document order, never combine several people in one object. serialNo is the number printed beside the person, else null. If the invitation names only a group or designation (e.g. "All District Collectors") and no individuals, return an empty attendees array.
- originalText: the full text of the invitation as read.
- fieldConfidence: for each meeting field you filled, a confidence from 0 to 1. uncertainFields: names of fields you are unsure about.`;

interface Input {
  text?: string;
  file?: { data: Buffer; mime: string };
}

export async function extractInvitation(input: Input): Promise<ExtractionResult> {
  if (!env.GEMINI_API_KEY) throw new AppError(503, 'AI_NOT_CONFIGURED', 'AI extraction is not configured (GEMINI_API_KEY).');

  const parts: unknown[] = [{ text: PROMPT }];
  if (input.file) {
    if (input.file.mime.includes('wordprocessingml')) {
      const { value } = await mammoth.extractRawText({ buffer: input.file.data });
      if (!value.trim()) throw new AppError(422, 'EMPTY_DOCUMENT', 'The Word document contains no readable text.');
      parts.push({ text: `INVITATION TEXT:\n${value}` });
    } else {
      parts.push({ inlineData: { mimeType: input.file.mime, data: input.file.data.toString('base64') } });
    }
  }
  if (input.text) parts.push({ text: `INVITATION TEXT:\n${input.text}` });

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: RESPONSE_SCHEMA },
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`Gemini API returned HTTP ${res.status}`);

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
    promptFeedback?: { blockReason?: string };
  };
  if (data.promptFeedback?.blockReason) throw new AppError(422, 'AI_BLOCKED', 'The AI service declined to process this document.');
  const raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('');
  if (!raw) throw new Error('Gemini returned no content');

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error('Gemini returned invalid JSON');
  }
  const parsed = resultSchema.parse(json);
  return {
    ...parsed,
    attendees: parsed.attendees.flatMap((a) => (a.name ? [{ ...a, name: a.name }] : [])),
  };
}
