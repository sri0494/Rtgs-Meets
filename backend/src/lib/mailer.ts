<<<<<<< HEAD
import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env';
import { logger } from './logger';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

let transport: Transporter | undefined;

export async function sendMail(mail: Mail): Promise<void> {
  if (!env.SMTP_HOST) {
    // Only reachable outside production (env.ts enforces SMTP in production).
    logger.info({ to: mail.to, subject: mail.subject, text: mail.text }, 'SMTP not configured; mail logged instead');
    return;
  }
  transport ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
  await transport.sendMail({ from: env.SMTP_FROM, ...mail });
=======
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
  mode: 'brevo' | 'dev-log';
}

const FRIENDLY: Record<MailErrorKind, string> = {
  AUTH: 'The email service rejected the API key. Ask the administrator to check BREVO_API_KEY.',
  SENDER: 'The sender address is not verified in Brevo. Ask the administrator to verify BREVO_SENDER_EMAIL.',
  RECIPIENT: 'The recipient email address was rejected as invalid.',
  RATE_LIMIT: 'Too many emails were sent recently. Please try again in a few minutes.',
  NETWORK: 'The email service could not be reached. Please try again.',
  CONFIG: 'Email is not configured on the server (BREVO_API_KEY and BREVO_SENDER_EMAIL).',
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

/**
 * Sends through Brevo's transactional API (server-side only). Never reports success unless Brevo accepted the message.
 * Without BREVO_API_KEY outside production it only logs the message and returns delivered:false.
 */
export async function sendMail(mail: Mail): Promise<SendResult> {
  if (!env.BREVO_API_KEY) {
    if (env.isProduction) throw new MailError('CONFIG', 'BREVO_API_KEY is not set');
    logger.warn({ to: mail.to, subject: mail.subject, body: mail.text }, 'DEV MODE: BREVO_API_KEY not set, email NOT sent (logged only)');
    return { delivered: false, mode: 'dev-log' };
  }
  if (!env.BREVO_SENDER_EMAIL) throw new MailError('CONFIG', 'BREVO_SENDER_EMAIL is not set');

  let res: Response;
  try {
    res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: env.BREVO_SENDER_EMAIL, name: env.BREVO_SENDER_NAME },
        to: [{ email: mail.to, name: mail.toName }],
        subject: mail.subject,
        htmlContent: mail.html,
        textContent: mail.text,
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    logger.error('Brevo request failed: network error or timeout');
    throw new MailError('NETWORK', 'network');
  }
  if (res.ok) return { delivered: true, mode: 'brevo' };

  const body = (await res.json().catch(() => null)) as { code?: string; message?: string } | null;
  const text = `${body?.code ?? ''} ${body?.message ?? ''}`.toLowerCase();
  logger.error({ status: res.status, brevoCode: body?.code, brevoMessage: body?.message }, 'Brevo rejected the email');
  if (res.status === 401) throw new MailError('AUTH', 'invalid key');
  if (res.status === 429) throw new MailError('RATE_LIMIT', 'rate limit');
  if (text.includes('sender')) throw new MailError('SENDER', 'sender');
  if (res.status === 403) throw new MailError('AUTH', 'forbidden');
  if (text.includes('recipient') || text.includes('"to"') || text.includes('email address')) throw new MailError('RECIPIENT', 'recipient');
  throw new MailError('UNKNOWN', `http ${res.status}`);
}

/** For flows where the caller wants to report the result instead of throwing. */
export async function mailOutcome(fn: () => Promise<SendResult>): Promise<{ sent: boolean; mode?: SendResult['mode']; error?: string }> {
  try {
    const r = await fn();
    return r.delivered ? { sent: true, mode: r.mode } : { sent: false, mode: r.mode, error: 'Email is not configured (development mode): the message was logged on the server, not sent.' };
  } catch (e) {
    return { sent: false, error: describeMailError(e) };
  }
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
}
