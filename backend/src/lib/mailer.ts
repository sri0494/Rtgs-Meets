import { env } from '../config/env';
import { logger } from './logger';

export type MailErrorKind = 'AUTH' | 'SENDER' | 'RECIPIENT' | 'RATE_LIMIT' | 'NETWORK' | 'CONFIG' | 'UNKNOWN';
export class MailError extends Error {
  constructor(public readonly kind: MailErrorKind, message: string) {
    super(message);
    this.name = 'MailError';
  }
}

export interface Mail {
  to: string;
  toName?: string;
  subject: string;
  text: string;
  html: string;
}
export interface SendResult {
  delivered: boolean;
  mode: 'resend' | 'dev-log';
  id?: string;
}

const FRIENDLY: Record<MailErrorKind, string> = {
  AUTH: 'The email service rejected the API key. Ask the administrator to check RESEND_API_KEY.',
  SENDER: 'The sender domain is not verified in Resend (or the account is still in test mode). Verify the domain and use an address on it in MAIL_FROM.',
  RECIPIENT: 'The recipient email address was rejected as invalid.',
  RATE_LIMIT: 'Too many emails were sent recently (or the daily limit was reached). Please try again in a few minutes.',
  NETWORK: 'The email service could not be reached. Please try again.',
  CONFIG: 'Email is not configured on the server (RESEND_API_KEY and MAIL_FROM).',
  UNKNOWN: 'The email could not be sent.',
};
export const describeMailError = (e: unknown): string => (e instanceof MailError ? FRIENDLY[e.kind] : FRIENDLY.UNKNOWN);

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** Builds matching plain-text and HTML bodies. */
export function renderMail(o: { heading: string; lines: string[]; action?: { label: string; url: string } }): { text: string; html: string } {
  const text = [o.heading, '', ...o.lines, ...(o.action ? ['', `${o.action.label}: ${o.action.url}`] : []), '', 'Real Time Governance Society, Government of Andhra Pradesh'].join('\n');
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1e293b"><h2 style="color:#084636">${esc(o.heading)}</h2>${o.lines.map((l) => `<p>${esc(l)}</p>`).join('')}${
    o.action ? `<p><a href="${esc(o.action.url)}" style="background:#0b5f4a;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block">${esc(o.action.label)}</a></p><p style="font-size:12px;color:#64748b">If the button does not work, copy this link:<br>${esc(o.action.url)}</p>` : ''
  }<hr style="border:none;border-top:1px solid #e2e8f0"><p style="font-size:12px;color:#64748b">Real Time Governance Society, Government of Andhra Pradesh</p></div>`;
  return { text, html };
}

// Resend's default limit is 2 requests/second per team. Keep every send at least 600 ms apart so bulk imports do not trip it.
const MIN_GAP_MS = 600;
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
let chain: Promise<unknown> = Promise.resolve();
let lastSentAt = 0;
function throttled<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(async () => {
    const wait = lastSentAt + MIN_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastSentAt = Date.now();
    return fn();
  });
  chain = run.catch(() => undefined);
  return run;
}

interface ResendError { statusCode?: number; name?: string; message?: string }

async function post(mail: Mail): Promise<Response> {
  return fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to: [mail.toName ? `${mail.toName.replace(/[<>",]/g, '')} <${mail.to}>` : mail.to],
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    }),
    signal: AbortSignal.timeout(15_000),
  });
}

/**
 * Sends through Resend (server-side only). Reports success only when Resend returns a message id.
 * Without RESEND_API_KEY outside production it only logs the message and returns delivered:false.
 */
export async function sendMail(mail: Mail): Promise<SendResult> {
  if (!env.RESEND_API_KEY) {
    if (env.isProduction) throw new MailError('CONFIG', 'RESEND_API_KEY is not set');
    logger.warn({ to: mail.to, subject: mail.subject, body: mail.text }, 'DEV MODE: RESEND_API_KEY not set, email NOT sent (logged only)');
    return { delivered: false, mode: 'dev-log' };
  }
  if (!env.MAIL_FROM) throw new MailError('CONFIG', 'MAIL_FROM is not set');

  return throttled(async () => {
    let res: Response;
    try {
      res = await post(mail);
      if (res.status === 429) {
        // One polite retry, honouring Retry-After when present.
        const wait = Math.min(Number(res.headers.get('retry-after')) || 2, 10) * 1000;
        await sleep(wait);
        lastSentAt = Date.now();
        res = await post(mail);
      }
    } catch {
      logger.error('Resend request failed: network error or timeout');
      throw new MailError('NETWORK', 'network');
    }

    const body = (await res.json().catch(() => null)) as (ResendError & { id?: string }) | null;
    if (res.ok && body?.id) return { delivered: true, mode: 'resend' as const, id: body.id };

    const name = (body?.name ?? '').toLowerCase();
    const message = (body?.message ?? '').toLowerCase();
    logger.error({ status: res.status, resendName: body?.name, resendMessage: body?.message }, 'Resend rejected the email');
    if (res.status === 401 || name.includes('api_key')) throw new MailError('AUTH', 'api key');
    if (res.status === 429 || name.includes('rate_limit') || name.includes('quota')) throw new MailError('RATE_LIMIT', 'rate limit');
    if (message.includes('not verified') || message.includes('testing emails') || name === 'invalid_from_address') throw new MailError('SENDER', 'sender domain');
    if (res.status === 422 || name === 'validation_error') throw new MailError('RECIPIENT', 'validation');
    throw new MailError('UNKNOWN', `http ${res.status}`);
  });
}

/** For flows where the caller wants to report the result instead of throwing. */
export async function mailOutcome(fn: () => Promise<SendResult>): Promise<{ sent: boolean; mode?: SendResult['mode']; error?: string }> {
  try {
    const r = await fn();
    return r.delivered ? { sent: true, mode: r.mode } : { sent: false, mode: r.mode, error: 'Email is not configured (development mode): the message was logged on the server, not sent.' };
  } catch (e) {
    return { sent: false, error: describeMailError(e) };
  }
}
